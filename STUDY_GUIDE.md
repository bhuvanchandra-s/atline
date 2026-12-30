# Understand Atline From Scratch — Study Guide & Interview Handbook

> **Who this is for:** You built and deployed **Atline** quickly, and now you want to **actually understand how every piece works** so you can read the code, explain it clearly, and ace technical interviews with confidence.
>
> No jargon dumps. Every concept starts in plain English, then connects straight to the real files inside your repo.

---

## 1. Your 60-Second Elevator Pitch (Memorize This!)

> *"Atline is a real-time `@handle`-based messaging app — think Instagram DMs meets Slack, where you don't need to share your phone number to chat. I built the frontend in React, TypeScript, and Tailwind CSS (deployed on Vercel), the backend in Node.js/Express with Socket.IO for live messaging (deployed on Render), and the database in PostgreSQL with Drizzle ORM (hosted on Neon). It supports email/phone passcode login, OTP codes, Google Sign-In, and GitHub OAuth 2.0 with PKCE, plus unique `@handle` availability checking, privacy-first read receipts where turning receipts off suppresses both ticks and typing indicators server-side, Message Requests, a WhatsApp-style custom sticker studio, and permanent account deletion."*

---

## 2. The Restaurant Analogy (How All the Parts Fit Together)

If full-stack web apps ever feel confusing, picture a **restaurant**:

| Tech in Atline | Restaurant Role | Where It Lives | What It Actually Does |
| :--- | :--- | :--- | :--- |
| **React + Tailwind + Zustand** | The **Dining Room & Menu** | **Vercel** (`atline.vercel.app`) | What the user sees and clicks. Keeps track of UI state (current chat, messages on screen). |
| **Express REST API** (`server.ts`) | The **Waiter** | **Render** (`atline.onrender.com`) | Takes requests ("log me in", "send message", "search friend"), checks your ID, brings back JSON. |
| **Socket.IO (WebSocket)** | The **Open Walkie-Talkie** | **Render** (`atline.onrender.com`) | Unlike a waiter who walks back and forth only when called, a walkie-talkie pushes new messages, typing dots, and online status **instantly** the moment they happen. |
| **Drizzle ORM** | The **Head Chef's Ticket System** | Inside `src/server/` | Translates clean TypeScript code into safe, parameterized SQL queries (prevents SQL injection). |
| **PostgreSQL** | The **Pantry / Ledger** | **Neon** (cloud DB) | Permanently stores all 17 tables: users, sessions, chats, messages, stickers, polls, reactions. |
| **GitHub OAuth / Firebase** | The **Trusted Passport Office** | GitHub / Google | Proves who a user is without Atline ever seeing their GitHub or Google password. |

### The Visual Picture

```text
  [ Your Browser ]
   atline.vercel.app (React UI)
       |                ^
       | REST (fetch)   | WebSocket (Socket.IO)
       | "Send msg"     | "New msg arrived!"
       v                |
  [ Node.js Server on Render ]
   atline.onrender.com (Express + Socket.IO)
       |
       | Drizzle ORM (safe SQL over SSL)
       v
  [ PostgreSQL Database on Neon ]
   17 tables (profiles, messages, auth_sessions, user_stickers...)
```

**Why are Vercel and Render separate?**
- **Vercel** is great at serving static files (HTML, JS, CSS, images) super fast from edge servers around the world — **but it can't keep long-running WebSocket connections open.**
- **Render** runs a persistent Node.js server (`tsx server.ts`) that stays alive to handle both Express API routes **and** Socket.IO real-time connections.
- **Neon** stores the data safely outside the server so even if Render restarts or redeploys, **zero messages or users are lost.**

---

## 3. Complete File Map (What Every Important File Does)

### Root Files
| File | Plain-English Job |
| :--- | :--- |
| `server.ts` | **The brain of the backend.** Starts Express, sets up CORS & cookies, defines all 39 REST routes, runs Socket.IO real-time events, and verifies auth on every protected route. |
| `package.json` | Lists all installed libraries and scripts (`npm run dev`, `npm run build`, `npm start`, `npm run lint`). |
| `.env.example` | Safe template showing which environment variable names the app expects (never put real passwords here!). |
| `SRS.md` | The formal IEEE 830 engineering blueprint of the whole app. |
| `README.md` | The polished storefront page on GitHub. |

### Backend & Database (`src/db/` and `src/server/`)
| File | Plain-English Job |
| :--- | :--- |
| `src/db/schema.ts` | Defines all **17 PostgreSQL tables**, enums, foreign keys, unique constraints, and indexes using Drizzle ORM. |
| `src/db/index.ts` | Creates the PostgreSQL connection pool to Neon using your env vars (`SQL_HOST`, `SQL_PASSWORD`, etc.). |
| `src/db/seed.ts` | Inserts the 5 demo users (`Elena`, `Marcus`, `Priya`, `Daniel`, `Sofia`) so visitors can try the Demo Workspace safely. |
| `src/server/authService.ts` | Everything about accounts: `scrypt` password hashing, SHA-256 opaque sessions, OTP codes, GitHub/Google user lookup, unique `@handle` checks + suggestions, friend search (hiding private emails/phones), sticker save/delete, and account deletion. Also auto-creates missing columns/tables (`ensureAuthSchema`) on startup! |
| `src/server/oauthHelpers.ts` | Security helper for GitHub OAuth: creates random `state` + `nonce` + PKCE `code_challenge`, enforces 10-minute expiration, validates `returnOrigin`, and renders the tiny popup HTML that signals the main window cleanly. |
| `src/server/chatService.ts` | Everything about chat: creating conversations, saving messages, cursor pagination, emoji reactions, bookmarks, polls, call logs, and **privacy-masked read receipt calculation**. |
| `src/lib/firebase-admin.ts` | Verifies Google/Firebase ID tokens on the server so nobody can fake being another Google user. |

### Frontend (`src/components/`, `src/store/`, `src/lib/`)
| File | Plain-English Job |
| :--- | :--- |
| `src/App.tsx` | Top-level router switch: checks if you're logged in (`restoreSession`), shows `LoginPage` if not, or `HomeWorkspace` if yes. |
| `src/store/useChatStore.ts` | **The frontend's memory (Zustand store).** Holds current user, conversations, messages, stickers, socket connection, and actions (`sendMessage`, `searchUsers`, `deleteAccount`, etc.). |
| `src/store/usePreferencesStore.ts` | Remembers lightweight UI preferences (theme, layout flags). |
| `src/components/LoginPage.tsx` | Login & Sign-Up UI (Passcode, Login code, Google button, GitHub popup button, Demo Workspace link). |
| `src/components/HomeWorkspace.tsx` | Main 3-column workspace (left rail, chat list, Discover `@`, Requests box, active chat). |
| `src/components/ChatPane.tsx` | The message feed, composer, typing indicator, reply bar, edit/delete actions, clickable header opening `ProfileViewModal`. |
| `src/components/ProfileViewModal.tsx` | Instagram-style public profile viewer showing bio, `@handle`, account badge, status — with **zero** private email/phone leak. |
| `src/components/HandleAvailabilityHint.tsx` | Live green/red availability badge under `@handle` inputs with clickable free suggestions. |
| `src/components/StickerEmojiPicker.tsx` | WhatsApp-style picker: Emojis, 4 built-in sticker packs, Saved shelf, and custom Canvas photo/text sticker creator. |
| `src/lib/stickers.ts` | Defines the 5 emoji categories and 4 built-in die-cut SVG sticker packs. |
| `src/lib/handles.ts` | Helper (`toHandle`) that normalizes handles to lowercase, strips invalid characters, and formats `@handle`. |
| `src/components/SettingsModal.tsx` | Edit profile, unique `@handle`, global read-receipt toggle, and **Danger Zone → Delete Account** (requires typing `DELETE`). |
| `src/components/AuthHandleModal.tsx` | Quick profile/handle setup modal with live handle check. |
| `src/components/PollCard.tsx` | Interactive poll UI inside chats with live vote bars. |
| `src/components/SecondaryViews.tsx` | Supporting views (Dashboard, Favorites, Businesses, Calls). |
| `src/components/AtlineLogo.tsx` | Brand icon mark component. |
| `src/shared/types.ts` | TypeScript types shared between frontend and backend (including `canShareActivitySignal` privacy rule!). |

---

## 4. Six Real Journeys Traced Step-by-Step

### Journey 1: Signing Up With Email & `@handle`
1. You type `@bhuvan` in `LoginPage.tsx`.
2. `HandleAvailabilityHint.tsx` calls `GET /api/handles/check?handle=bhuvan`.
3. Server queries `profiles` in Neon. If taken, generates free variations (`bhuvan_1`, `bhuvan.dev`, etc.).
4. You submit the form → `POST /api/auth/register`.
5. Server validates fields with **Zod**, hashes your passcode with **`scrypt` + random salt**, inserts into `profiles`.
6. Server creates a random session token, hashes it with **SHA-256**, saves the **hash** in `auth_sessions`, sets an `HttpOnly` cookie, and returns `{ token, profile }`.
7. **Why this is great:** Even if someone stole the entire database, they couldn't read your password OR steal your active login token!

### Journey 2: Sending a Message in Real Time
1. You press Enter in `ChatPane.tsx`.
2. Frontend generates a unique `clientMessageId` (so a shaky network retry won't send it twice!) and calls `POST /api/conversations/:id/messages`.
3. Server saves the message in PostgreSQL (`messages` table).
4. Server looks up **every participant** in that conversation, finds their active Socket.IO connection IDs in `userSockets`, **customizes the receipt visibility for each viewer**, and emits `message:created`.
5. Your friend's browser receives `message:created` over WebSocket and instantly appends it to Zustand (`useChatStore.ts`) — zero page refresh!

### Journey 3: Privacy-Bundled Read Receipts (Your Standout Feature!)
Most apps just hide the blue ticks in CSS while still sending the secret "seen!" data to the browser (so a curious user can inspect network requests and catch it). **Atline does it on the server:**
1. Every user has a global default (`ON`/`OFF`) and a per-chat override (`INHERIT`, `ON_FOR_ALL`, `OFF_FOR_ALL`, `MUTUAL_OFF`).
2. Before sending a read receipt OR a `typing:updated` event, `server.ts` calls `canShareActivitySignal(peerMode, senderMode)`.
3. If **either** person turned receipts off, the server **literally refuses to emit `typing:updated`** and strips the `readReceipt` info before sending JSON to the browser.
4. When you flip the switch in Settings, the server emits `receipts:bulk_updated` so open chats re-mask immediately.

### Journey 4: Logging In With GitHub (OAuth 2.0 + PKCE)
1. You click **GitHub** on `https://atline.vercel.app`.
2. Frontend calls `GET /api/auth/oauth/github/url` on Render.
3. Render checks that the request's `Origin` is in `ALLOWED_ORIGINS`, saves a random `state` + `codeVerifier` + `returnOrigin` in memory (10-minute timer), sets an `HttpOnly` nonce cookie, and hands back GitHub's authorize URL (including the SHA-256 `code_challenge`).
4. Browser opens a popup to GitHub. You click **Authorize Atline**.
5. GitHub redirects the popup to `https://atline.onrender.com/auth/callback/github?code=...&state=...`.
6. Render verifies **three things**: (a) `state` exists & isn't expired, (b) cookie matches using `timingSafeEqual`, (c) deletes `state` immediately (single-use!).
7. Render sends `code` + `code_verifier` + `GITHUB_CLIENT_SECRET` **server-to-server** to GitHub → gets `access_token` → fetches your GitHub profile & verified email.
8. Render creates/finds your Atline account, creates a session cookie, and sends back a tiny HTML page that calls `window.opener.postMessage({ type: 'OAUTH_AUTH_SUCCESS' }, 'https://atline.vercel.app')` (zero tokens inside `postMessage`!) and closes the popup.
9. Your main tab hears the message, calls `GET /api/auth/me`, and logs you in!

### Journey 5: Creating & Saving a Custom Sticker
1. You open `StickerEmojiPicker.tsx` → **Create** tab.
2. You pick a photo or type text. **HTML5 Canvas** draws the rounded die-cut sticker right inside the browser.
3. Clicking **Save** calls `POST /api/stickers` → saved in `user_stickers` table tied to your `userId`.
4. Reloading on your phone pulls `GET /api/stickers` — your custom sticker pack follows your account across devices!

### Journey 6: Deleting Your Account Permanently
1. In `SettingsModal.tsx` → **Danger Zone**, you type `DELETE` and confirm.
2. Frontend calls `DELETE /api/me/account`.
3. Server deletes your single row in `profiles`.
4. Because every related table (`auth_sessions`, `user_stickers`, `messages`, `message_reactions`, `poll_votes`, `user_presence`, etc.) has `ON DELETE CASCADE`, **PostgreSQL automatically erases all your linked data in one atomic step.**
5. Server emits `account:deleted` to all your open tabs so you're signed out everywhere instantly.

---

## 5. Key Engineering Concepts Explained Simply

| Concept | What It Means | Why Atline Uses It |
| :--- | :--- | :--- |
| **`scrypt` hashing** | Scrambles a password using heavy math + a unique random salt. | One-way — attackers can't reverse it, and heavy math stops fast guessing attacks. |
| **Opaque Token + SHA-256** | Gives the browser a random secret key, but only stores its fingerprint in Postgres. | Allows instant server-side logout/revocation (unlike stateless JWTs) and protects against DB leaks. |
| **PKCE (`S256`)** | Sends a hashed puzzle before login and the real answer when trading the GitHub code. | Stops attackers who intercept the redirect `code` from exchanging it for your account. |
| **CSRF `state` + nonce cookie** | Matches a random value from GitHub with a secret cookie in your browser. | Stops an attacker from tricking you into logging into *their* GitHub account ("login CSRF"). |
| **CORS (`ALLOWED_ORIGINS`)** | Server whitelist of which frontend URLs browsers are allowed to call. | Prevents random malicious websites from making logged-in API requests to your backend. |
| **Cursor Pagination** | Fetches "20 messages older than message X" using `(created_at, id)` index. | Fast and never skips or duplicates messages even when new chats arrive while you scroll! |
| **Idempotency (`clientMessageId`)** | Browser tags every outgoing message with a unique ID; DB enforces uniqueness. | Double-tapping Send or reconnecting on bad Wi-Fi never creates duplicate bubbles. |
| **Parameterization (Drizzle)** | Keeps SQL commands separate from user input values. | Eliminates SQL Injection (`' OR 1=1 --`) attacks completely. |
| **`ON DELETE CASCADE`** | Database rule: "when a user is deleted, auto-delete all their child rows." | Clean, bug-free GDPR-style account deletion with zero leftover orphan rows. |
| **Trust Proxy (`trust proxy: 1`)** | Tells Express it sits behind Render's HTTPS reverse proxy. | Without it, Express thinks requests are HTTP and refuses to send `Secure` cookies! |

---

## 6. Real Production Bugs You Hit & Solved (Gold for Interviews!)

Interviewers **love** hearing real debugging stories — not textbook answers. You literally solved all of these:

1. **Bug: `"Could not start github sign-in."` on Vercel preview link**
   - *Cause:* Opening the random preview URL (`atline-nxbm5nom6-...vercel.app`) instead of `https://atline.vercel.app` triggered a CORS rejection from Render (`ALLOWED_ORIGINS` only trusted the main domain), so `fetch()` threw a network error.
   - *Lesson:* Never wildcard `*.vercel.app` in CORS (anyone can host on Vercel!). Always whitelist exact production origins.

2. **Bug: Split-origin `postMessage` silence between Render and Vercel**
   - *Cause:* In production, the OAuth callback runs on `onrender.com` while the app opener lives on `vercel.app`. Using `window.opener.postMessage(msg, window.location.origin)` aimed at `onrender.com`, so Chrome dropped the message!
   - *Fix:* Saved the validated `returnOrigin` in server-side pending OAuth state (checked against `ALLOWED_ORIGINS`), targeted that exact origin in `postMessage`, and validated `expectedOrigin` + `event.source` on the client.

3. **Bug: GitHub `"redirect_uri is not associated with this application"`**
   - *Cause:* Two mismatches: Render was missing `APP_URL` (so it fell back to `http://localhost:3000`), and GitHub only had the AI Studio preview URI saved instead of `https://atline.onrender.com/auth/callback/github`.
   - *Fix:* Added `APP_URL=https://atline.onrender.com` on Render and registered the Render callback URI in GitHub's Redirect URIs list.

4. **Bug: Duplicate / confusing `@handles` & unfindable friends**
   - *Cause:* Display names and handles weren't normalized identically, and search needed a canonical unique `@handle` backed by PostgreSQL.
   - *Fix:* Normalized handles via `toHandle()`, added unique DB index + live `/api/handles/check` availability checker with free suggestions, and ensured search queries real Postgres rows while masking PII.

5. **Bug: Schema drift on Render/Neon deploys**
   - *Cause:* Adding features like `user_stickers` and new `profiles` columns could fail if the cloud Neon DB hadn't run manual DDL yet.
   - *Fix:* Added idempotent `ensureAuthSchema()` startup checks that safely add missing columns/tables with `IF NOT EXISTS` without wiping live user data.

6. **Bug: Git `non-fast-forward` / `MERGE_HEAD exists`**
   - *Cause:* Editing `README.md` directly on GitHub created a commit missing in the local Windows folder, plus an unfinished merge blocked pulls.
   - *Fix:* `git merge --abort` → `git pull origin main --no-rebase --allow-unrelated-histories --no-edit -X ours` → `git push -u origin main`.

---

## 7. 15 Likely Interview Questions & Confident Answers

1. **Q: Walk me through the architecture of Atline.**
   - *A:* Three-tier decoupled web app: React 19 + TypeScript + Zustand SPA on Vercel, Express 4 + Socket.IO 4 backend on Render, and PostgreSQL on Neon accessed via Drizzle ORM. REST handles CRUD and persistence; Socket.IO handles real-time push (messages, typing, presence, edits, account deletion).

2. **Q: Why use both REST and Socket.IO instead of only one?**
   - *A:* REST gives simple HTTP status codes, Zod validation, cookies, caching, and easy retries for mutations like sending a message or uploading stickers. Socket.IO excels at low-latency server-to-client push without polling. So writes go through REST to Postgres first, then the server broadcasts the saved record over Socket.IO.

3. **Q: How do you prevent duplicate messages if a user's Wi-Fi drops mid-send?**
   - *A:* Every message includes a client-generated `clientMessageId`, and PostgreSQL has a unique composite index on `(sender_id, client_message_id)`. If the same send retries, the DB rejects duplicates automatically.

4. **Q: How are passwords and sessions secured?**
   - *A:* Passcodes are hashed with `scrypt` plus a per-user random salt. After login, we issue an opaque random token and store only its SHA-256 hash in `auth_sessions` with an expiry timestamp, paired with an `HttpOnly; Secure; SameSite=None` cookie.

5. **Q: Why did you choose opaque session tokens over JWTs?**
   - *A:* With JWTs you can't easily revoke a single stolen token immediately on logout or account deletion without a blacklist anyway. Opaque hashed tokens in Postgres let logout and `DELETE /api/me/account` invalidate access instantly.

6. **Q: Explain how your GitHub OAuth flow prevents CSRF and code interception.**
   - *A:* We generate a 256-bit single-use `state`, a browser-bound `HttpOnly` nonce cookie compared with `crypto.timingSafeEqual`, and PKCE `S256` (`code_challenge` sent upfront, `code_verifier` sent during server-to-server token exchange). We also never send tokens via `postMessage` or URL query strings.

7. **Q: How does your privacy-first read receipt system work?**
   - *A:* It's mutual and server-authoritative. Before emitting `typing:updated` or attaching `readReceipt` info to a message payload, the server checks both sender's and recipient's effective mode (`INHERIT`, `ON_FOR_ALL`, `OFF_FOR_ALL`, `MUTUAL_OFF`). If either disables receipts, both ticks and typing indicators are suppressed at the server level.

8. **Q: How do you make sure two users never get the same `@handle`?**
   - *A:* Defense in depth: first, live UX checking via `GET /api/handles/check` with auto-generated available suggestions; second, normalization via `toHandle()`; third, a PostgreSQL `UNIQUE` index on `profiles.handle` so race conditions still can't create duplicates.

9. **Q: What prevents one user from reading another user's private email or phone number?**
   - *A:* Explicit DTO projection on the server. `/api/profiles` returns demo accounts only; `/api/users/search` and `/api/users/:id/profile` omit/mask private fields before JSON leaves the backend.

10. **Q: How does account deletion work across multiple open browser tabs?**
    - *A:* `DELETE /api/me/account` deletes the `profiles` row; foreign keys with `ON DELETE CASCADE` purge sessions, stickers, memberships, messages, reactions, receipts, votes, and presence atomically. Then the server emits `account:deleted` over Socket.IO so every open tab signs out immediately.

11. **Q: How do you avoid SQL injection?**
    - *A:* All database queries use Drizzle ORM with parameterized bindings—never string concatenation—and incoming payloads are validated with Zod schemas.

12. **Q: Why is `app.set('trust proxy', 1)` needed on Render?**
    - *A:* Render terminates HTTPS at its load balancer and forwards plain HTTP to Node.js. Without `trust proxy`, Express wouldn't recognize secure connections and cookies marked `Secure` can fail.

13. **Q: What happens to WebSocket presence if a user opens 2 tabs and closes 1?**
    - *A:* `userSockets` stores a `Set` of socket IDs per `userId`. We only mark the user `offline` and emit `presence:updated` when the **last** socket disconnects (`set.size === 0`).

14. **Q: What is one real limitation right now and how would you scale it?**
    - *A:* Two things: (1) `userSockets` and OAuth pending states live in single-node RAM, so horizontally scaling to multiple Render instances would need Redis (`@socket.io/redis-adapter` + Redis TTL store). (2) Media/stickers currently stay inline up to 10 MB — moving them to S3/Cloudflare R2 would cut database size and speed up loads.

15. **Q: Be honest — how did you build this?**
    - *A:* *"I designed the product requirements, iterated rapidly with AI coding tools to scaffold features, then deployed and debugged the full production stack across Vercel, Render, Neon PostgreSQL, and GitHub OAuth myself — resolving real CORS, split-origin `postMessage`, redirect URI, handle uniqueness, and schema migration issues until it worked live with real users."* (Honest, confident, and shows genuine ownership!)

---

## 8. Plain-English Glossary (A–Z)

- **API Endpoint:** A specific URL on your backend (like `/api/users/search`) that returns or saves data.
- **Cascade Delete:** Deleting a parent row (user) automatically deletes every child row pointing to it.
- **CORS:** Browser rule blocking website A from secretly calling website B's API unless website B explicitly says it's okay.
- **Cookie (`HttpOnly`):** A small pass stored by the browser that JavaScript *cannot* read (protects against XSS theft).
- **Cursor Pagination:** Loading older items by saying "give me 20 rows before item X" instead of "page 5".
- **DTO (Data Transfer Object):** A trimmed-down JSON object designed specifically for safe frontend display.
- **Foreign Key (FK):** A column pointing to a row's ID in another table (links a message to its sender).
- **Index:** Like the index at the back of a textbook — lets Postgres find rows instantly instead of scanning the whole table.
- **ORM:** Library (Drizzle) that lets you write database queries in TypeScript instead of raw SQL strings.
- **PKCE:** Extra cryptographic lock on OAuth login so stolen redirect codes are useless.
- **Reverse Proxy:** Front-door server (Render's load balancer) that handles HTTPS and passes traffic to your Node app.
- **Salt:** Random bytes mixed into a password before hashing so identical passwords produce totally different hashes.
- **State (Frontend):** Data currently held in browser memory (e.g., messages displayed in the open chat).
- **TLS / HTTPS:** Encryption padlock protecting data while it travels across the internet.
- **Unique Index:** Database guarantee that no two rows can ever share the same value (e.g., `@handle`).
- **WebSocket:** Persistent two-way pipe between browser and server for instant updates.
- **Zod:** Runtime validator that checks incoming JSON shapes before your code trusts them.

---

## 9. Your Easy 3-Day Reading Plan (20 Minutes a Day)

- **Day 1 — Big Picture (20 min):** Read Sections 1–3 of this guide, then skim `src/db/schema.ts` and see how the 17 tables connect.
- **Day 2 — Real Flows (20 min):** Read Section 4 & 5, then open `server.ts` and press `Ctrl+F` to jump to `/api/auth/register`, `/api/auth/oauth/:provider/url`, and `typing:update`. Suddenly it won't look scary at all!
- **Day 3 — Interview Confidence (20 min):** Read Sections 6 & 7 out loud once, and practice saying your 60-second elevator pitch without reading. You'll know more about real production auth, privacy, CORS, and WebSockets than most fresh graduates.
