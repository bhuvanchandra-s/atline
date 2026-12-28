# NexusChat — Developer Learning Log (`🎓 Mentor Notes`)

This log captures the architecture rationale, trade-offs, subtle edge cases, and failure modes solved while building **NexusChat** from database schema to live real-time UI.

---

## Phase 1: Relational Schema & Persistence Architecture

### 🎓 Mentor Notes — Why Relational PostgreSQL + Drizzle ORM + Exported Supabase RLS
- **What we built and why**: Chat apps are deeply relational. A conversation links participants, folders, messages, read receipts, emoji reactions, attachments, polls, options, and votes. PostgreSQL gives us ACID transactions (critical for single-choice poll voting), composite unique indexes (critical for idempotent messages & double-vote guards), and foreign-key cascades.
- **Live runtime vs. portability export**: In AI Studio, the managed relational runtime is Cloud SQL for PostgreSQL paired with Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`). Alongside it, `supabase/migrations/0001_nexuschat_init.sql` captures the exact Supabase equivalent with PostgreSQL Row Level Security (RLS) policies and `supabase_realtime` publication statements so the schema drops directly into Supabase if you migrate later.
- **Trade-off — Cursor vs. Offset Pagination**:
  - *Offset pagination* (`LIMIT 25 OFFSET 50`) breaks in live chat: if 2 new messages arrive while you scroll up, row 49 and 50 appear twice! It also forces Postgres to scan and discard all skipped rows (`O(n)`).
  - *Keyset cursor pagination* (`WHERE (created_at, id) < ($ts, $id) ORDER BY created_at DESC, id DESC LIMIT 25`) uses our composite B-tree index `messages_conv_cursor_idx` for constant `O(log n)` lookups and never duplicates or skips rows during active message bursts.
- **RLS Enforcement Trade-off**: In Supabase, RLS policies execute inside Postgres on every query using `auth.uid()` and helper functions (`is_conversation_member`, `resolve_effective_read_receipt`). In our Node/Express server layer, we enforce the exact same authorization rules in `server.ts` (`isParticipant`) and `chatService.ts` before hydrating or broadcasting payloads. **Defense in depth** means never relying on the UI to hide unauthorized rows or private receipts.

---

## Phase 2: Local (Per-Chat) Read Receipts Engine

### 🎓 Mentor Notes — Sender-Side vs. Receiver-Side Suppression & Race Conditions
- **The Core Invariant**:
  `effective = chat_override !== 'INHERIT' ? chat_override : (global_default === 'ON' ? 'ON_FOR_ALL' : 'OFF_FOR_ALL')`
- **Why per-viewer hydration matters**: Most naive chat apps broadcast a single JSON object (`io.to(room).emit('message:created', msg)`) to every participant in a room. That leaks private read-receipt data on the wire even if the client hides the blue ticks in React! Instead, `server.ts` uses `broadcastHydratedMessage()` to tailor each member's payload using `buildReadReceiptSummary(sender, viewer, receipts, modeMap)`.
  - **Receiver-side suppression**: When a user opens a chat where their effective mode is `OFF_FOR_ALL` or `MUTUAL_OFF`, `markConversationRead()` still advances `conversation_participants.last_read_at` (so *their own* unread badge clears!) — **but does not insert or broadcast any row into `message_read_receipts`**.
  - **Sender-side suppression**: If the sender opts out (`OFF_FOR_ALL` / `MUTUAL_OFF`), the server still masks `readReceipt.tickState = 'hidden'` and strips `visibleReaders` so the sender cannot peek at others' read status while withholding their own (reciprocity guarantee).
- **Group Chat Edge Cases**:
  - Suppose Elena (`ON`), Marcus (`ON`), and Daniel (`global OFF`) are in *Marketing & Growth Team*.
  - Elena sees a double emerald tick and *"Read by Marcus, Priya"* — **Daniel's identity is never leaked**.
  - What if Marcus read a message while `ON`, and **later** switched that chat to `OFF_FOR_ALL`? Instead of retroactively deleting his `read_at` row (which would lose audit history), `buildReadReceiptSummary()` filters by his **current** effective mode: his name vanishes from `visibleReaders` and moves into `anonymousReadCount` (`+1 private`).
- **Mid-Read Race Condition**:
  - Suppose User A flips from `ON_FOR_ALL` to `OFF_FOR_ALL` at the exact millisecond their browser fires `POST /api/conversations/:id/read`.
  - We solve this by reading the authoritative effective mode **inside `markConversationRead()` on the server** rather than trusting a boolean flag sent by the client. The moment the settings PATCH commits, subsequent reads never emit receipts.
- **Privacy Leak Prevention (Typing & Last-Seen Bundling)**:
  - Blocking read receipts while still broadcasting `"Daniel is typing…"` or `"Last seen 1m ago"` destroys privacy.
  - Both our Socket.IO `typing:update` handler and `listConversationsForUser()` participant serializer gate activity signals behind `canShareActivitySignal(viewerEffective, targetEffective)`. If either side is not `ON_FOR_ALL`, typing events are dropped before leaving the server and `lastSeen` is returned as `null`.

---

## Phase 3: Real-Time Channels, Scaling & Listener Lifecycle

### 🎓 Mentor Notes — Preventing Duplicate Listeners & Reconnection Storms
- **Singleton Socket Outside React Component State**:
  - React 19 StrictMode mounts, unmounts, and remounts components during development. Attaching `socket.on('message:created', ...)` inside a naive `useEffect` causes duplicate listeners and doubled messages.
  - We solve this in `src/store/useChatStore.ts` by storing `socketInstance` outside Zustand/React reactivity, calling `removeAllListeners()` + `disconnect()` before binding a new user, and calling `disconnectSocket()` on `App` unmount.
- **Reconnection Storm Mitigation**:
  - If the server restarts with 10,000 connected clients, simultaneous instant reconnects overwhelm the database.
  - Our Socket.IO client uses exponential backoff (`reconnectionDelay: 600`, `reconnectionDelayMax: 8000`) **with randomized jitter (`randomizationFactor: 0.4`)** to spread reconnect traffic smoothly across time.
- **Reconnect Delta Sync**:
  - On every `connect` event after a drop, the client fetches the latest 30 messages for the active room and merges them idempotently using `mergeIncomingMessage()` so missed messages appear immediately without duplicating existing bubbles.
- **Real-Time Channel Scaling Trade-Off**:
  - At single-node scale, `userSockets: Map<string, Set<string>>` handles multi-tab users cleanly. When scaling horizontally beyond one Node instance, plug in the `@socket.io/redis-adapter` (or Supabase Realtime Broadcast backed by Elixir Phoenix Channels) so room broadcasts fan out across every server process.

---

## Phase 4: Optimistic UI Reconciliation & Interactive Polls

### 🎓 Mentor Notes — Zero-Flicker Sends & Race-Free Double-Vote Prevention
- **Optimistic UI with Client Nonce Reconciliation**:
  1. When you hit Send, `useChatStore.sendMessage()` generates a unique `clientMessageId` and renders the bubble immediately with `tickState: 'pending'` (clock icon).
  2. The server persists the message under a composite unique index `UNIQUE(sender_id, client_message_id)`. If a flaky mobile network retries the same POST twice, Postgres prevents a duplicate and the server returns the original row (`deduplicated: true`).
  3. Whether the HTTP response or the Socket.IO `message:created` event arrives **first**, `mergeIncomingMessage()` matches by `clientMessageId` OR server `id`, replacing the optimistic placeholder cleanly in place.
  4. On failure, the bubble stays visible with an inline **Retry** button rather than silently vanishing.
- **Preventing Double-Voting in Polls**:
  - UI disabling alone never stops double-voting (two rapid taps or two open browser tabs race straight past disabled buttons).
  - Our defense combines:
    1. A database unique constraint: `UNIQUE (poll_id, option_id, user_id)`.
    2. An atomic PostgreSQL transaction inside `castPollVote()` that validates conversation membership and option ownership, deletes the user's prior choice for single-select polls, and inserts the new vote via `onConflictDoNothing()`.
  - After commit, `broadcastHydratedMessage()` pushes updated percentages to every member's dark results card instantaneously.

---

## Phase 5: Security & Browser Memory Hygiene

### 🎓 Mentor Notes — Key Challenges Solved
- **XSS in Chat Messages & Links**:
  - Chat messages and poll labels are untrusted user input. Every message renders through standard React JSX text nodes (never `dangerouslySetInnerHTML`).
  - Even clickable URL extraction (`isSafeHttpUrl()` in `src/shared/types.ts`) strictly parses URLs with `new URL()` and allows **only** `http:` and `https:`, blocking `javascript:` and malicious `data:` payloads.
  - All external links include `rel="noopener noreferrer"`.
- **SQL Injection Prevention**:
  - All backend queries use Drizzle ORM parameterized builders (`eq`, `and`, `lt`, `inArray`, tagged `sql` templates). Never concatenate user strings into SQL.
- **Voice Note Memory Leaks**:
  - Recording audio via `MediaRecorder` creates temporary `Blob` URLs with `URL.createObjectURL()`. If left unrevoked, long sessions leak megabytes of RAM.
  - `ChatPane.tsx` tracks created Object URLs in a ref, revokes each temporary URL immediately after converting to data URL for transport, and sweeps any remaining URLs on unmount.
- **Debounced Search**:
  - Sidebar search debounces keystrokes by `220ms` before updating store filter state, preventing janky frame drops while typing quickly across long conversation lists.
