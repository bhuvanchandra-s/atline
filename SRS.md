# Software Requirements Specification (SRS)
## Atline — Real-Time `@handle` Messaging Platform

| Field | Value |
| :--- | :--- |
| **Document ID** | `ATLINE-SRS-002` |
| **Version** | `2.0.0` (Official Complete Specification) |
| **Status** | Approved — Matches Production Build |
| **Standard Compliance** | IEEE Std 830-1998 & ISO/IEC/IEEE 29148:2018 |
| **Last Updated** | December 29, 2026 |
| **Author / Owner** | Bhuvan Chandra (`bhuvanchandra-s`) |
| **Live Frontend** | `https://atline.vercel.app` |
| **Live Backend API** | `https://atline.onrender.com` |
| **Repository** | `https://github.com/bhuvanchandra-s/Atline` |

### Revision History

| Version | Date | Summary of Changes |
| :--- | :--- | :--- |
| `1.0.0` | Dec 2026 | Initial SRS covering core messaging, privacy-first read receipts, and workspace UI. |
| `2.0.0` | Dec 29, 2026 | Complete rewrite verified against codebase. Consolidated auth to **Google, GitHub (OAuth 2.0 + PKCE S256), email, and phone number** (removed LinkedIn/Instagram). Added Sticker Studio (`user_stickers`), Instagram-style public profile viewer, live `@handle` uniqueness checker with suggestions, Message Requests workflow, permanent account deletion (`DELETE /api/me/account`), split-origin OAuth `returnOrigin` validation, complete 39-endpoint REST inventory, 17-table schema dictionary, acceptance test matrix, and traceability matrix. |

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Overall Description](#2-overall-description)
3. [External Interface Requirements](#3-external-interface-requirements)
4. [Functional Requirements](#4-functional-requirements)
5. [Non-Functional Requirements](#5-non-functional-requirements)
6. [Data Model & Database Specification](#6-data-model--database-specification)
7. [Security, Authentication & Privacy Flows](#7-security-authentication--privacy-flows)
8. [Deployment & Environment Configuration](#8-deployment--environment-configuration)
9. [Acceptance Criteria & Verification Matrix](#9-acceptance-criteria--verification-matrix)
10. [Requirements Traceability Matrix](#10-requirements-traceability-matrix)
11. [Known Limitations & Future Roadmap](#11-known-limitations--future-roadmap)

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) provides a complete, unambiguous specification of **Atline**, a real-time `@handle`-based messaging web application. It defines every functional capability, non-functional constraint, API contract, WebSocket event, database entity, security control, and verification criterion so developers, reviewers, and recruiters can evaluate the system architecture end-to-end.

### 1.2 Scope
**Atline** enables personal and business users to register, authenticate, claim a globally unique `@handle`, discover other users without exposing private contact details, and exchange real-time messages, reactions, polls, media attachments, voice notes, and WhatsApp-style custom stickers.

**In Scope:**
- Real-time direct messages, group chats, and channels via Socket.IO + REST persistence.
- Four authentication methods: **Email + Passcode / OTP**, **Phone Number + Passcode / OTP**, **Google Sign-In (Firebase Auth)**, and **GitHub OAuth 2.0 (PKCE S256)**.
- Unique `@handle` validation with live availability checking and smart fallback suggestions.
- Privacy-bundled read receipts and typing indicators (server-enforced mutual suppression).
- Message Requests management for incoming unaccepted direct messages.
- Instagram-style read-only public Profile View modal with PII masking.
- Sticker & Emoji Studio (5 emoji categories, 4 built-in die-cut packs, saved shelf, custom photo/text sticker creator persisted in PostgreSQL).
- Permanent account deletion with cascading data cleanup and live multi-tab disconnect broadcast.
- Isolated Demo Workspace allowing frictionless exploration without affecting real user records.

**Out of Scope (v2.0.0):**
- End-to-end encryption (E2EE) key exchange (transport uses TLS/HTTPS; server computes privacy masking).
- Live WebRTC audio/video media streaming (Calls view persists call logs; live media signaling is roadmap).
- SMS/email delivery via paid third-party gateways (OTP codes support server-side verification workflow).
- Native iOS/Android binaries (responsive web application only).

### 1.3 Definitions, Acronyms, and Abbreviations

| Term | Definition |
| :--- | :--- |
| **`@handle`** | Globally unique, lowercase public identifier (e.g., `@bhuvan`) used for discovery and messaging instead of a phone number. |
| **API** | Application Programming Interface — HTTP/JSON endpoints exposed by Express. |
| **CORS** | Cross-Origin Resource Sharing — browser security rule controlling which frontend domains may call the backend API. |
| **CSRF** | Cross-Site Request Forgery — attack prevented by origin checks and browser-bound OAuth state cookies. |
| **DDL / DML** | Data Definition Language (creating/altering tables) / Data Manipulation Language (reading/writing rows). |
| **DTO** | Data Transfer Object — sanitized JSON shape sent between backend and frontend. |
| **ORM** | Object-Relational Mapper (**Drizzle ORM**) that turns typed TypeScript code into parameterized SQL queries. |
| **OTP** | One-Time Passcode — 6-digit temporary sign-in verification code. |
| **PII** | Personally Identifiable Information (email address, raw phone number). |
| **PKCE** | Proof Key for Code Exchange (`S256`) — cryptographic protection for OAuth 2.0 authorization codes. |
| **RBAC** | Role-Based Access Control (`owner`, `admin`, `member` inside conversations; `personal` vs `business` accounts). |
| **SPA** | Single-Page Application (React 19 bundled by Vite 8). |
| **WebSocket** | Persistent two-way TCP connection (managed via Socket.IO 4) enabling instant message/typing/presence delivery. |

### 1.4 References
- IEEE Std 830-1998 — *Recommended Practice for Software Requirements Specifications*
- RFC 6749 — *The OAuth 2.0 Authorization Framework*
- RFC 7636 — *Proof Key for Code Exchange (PKCE)*
- RFC 7914 — *The scrypt Password-Based Key Derivation Function*
- OWASP Top 10 & Session Management Cheat Sheet
- Companion learning document: [`STUDY_GUIDE.md`](./STUDY_GUIDE.md)

---

## 2. Overall Description

### 2.1 Product Perspective
Atline is a decoupled, three-tier full-stack web application deployed across modern serverless/cloud infrastructure:

```mermaid
flowchart LR
  subgraph Client["Tier 1: Presentation (Vercel)"]
    UI["React 19 + TypeScript SPA<br/>Tailwind CSS v4 · Zustand 5"]
  end

  subgraph Server["Tier 2: Application Server (Render)"]
    API["Express 4 REST API<br/>(39 Endpoints)"]
    WS["Socket.IO 4 Server<br/>(Real-time Events)"]
    AUTH["Auth & Privacy Engine<br/>(scrypt · SHA-256 · PKCE)"]
    API --- AUTH
    WS --- AUTH
  end

  subgraph Data["Tier 3: Data & External Identity"]
    DB[("Neon PostgreSQL<br/>Drizzle ORM · 17 Tables")]
    GH["GitHub OAuth 2.0"]
    FB["Firebase Auth (Google)"]
  end

  UI -- "HTTPS REST (JSON)" --> API
  UI <-- "WSS WebSocket" --> WS
  API -- "Parameterized SQL (SSL)" --> DB
  WS -- "Presence / Privacy Checks" --> DB
  AUTH -- "Token Exchange" --> GH
  AUTH -- "Verify ID Token" --> FB
```

### 2.2 Product Functions Summary
1. **Identity & Authentication:** Register, sign in, verify OTP, link Google or GitHub, maintain opaque persistent sessions across devices, log out, or permanently delete account.
2. **Handle & Profile Management:** Enforce unique `@handle`, display live availability hints & suggestions, edit bio/photo/gender/website/account type, view public profiles of other users.
3. **Discovery & Message Requests:** Search real users by `@handle`, display name, email, or phone digits (with PII masked in results); accept, hide, bulk-accept, or clear incoming requests.
4. **Real-Time Messaging:** Direct chats, group chats, channels; text, image, file, voice note, sticker, and poll messages; reply threading, editing, deletion, bookmarking, and emoji reactions.
5. **Privacy-Bundled Receipts & Typing:** Global default + per-chat override (`INHERIT`, `ON_FOR_ALL`, `OFF_FOR_ALL`, `MUTUAL_OFF`); if either participant disables receipts, **both** read receipts and typing indicators are suppressed server-side.
6. **Sticker & Emoji Studio:** Browse 5 emoji categories and 4 die-cut SVG sticker packs, create custom text/photo stickers via HTML5 Canvas, save/delete stickers in PostgreSQL.
7. **Workspace Organization:** Custom collapsible folders, pin/mute/archive conversations, theme color & quick emoji customization, global search, call logs view.

### 2.3 User Classes and Characteristics

| User Class | Description | Access Scope |
| :--- | :--- | :--- |
| **Unauthenticated Visitor** | Lands on `LoginPage`. Can sign up, log in, check `@handle` availability, or enter Demo Workspace. | Public auth endpoints & handle availability check only. |
| **Personal Account User** | Standard registered user with unique `@handle`. | Own profile, stickers, conversations, messages, search, requests, deletion. |
| **Business Account User** | Registered user with `accountType = 'business'`. Listed in the Businesses directory. | Same as Personal plus discoverable Business badge & website field. |
| **Conversation Owner / Admin** | Creator or promoted member of a group/channel. | Conversation settings, theme/appearance, participant management. |
| **Demo Workspace Explorer** | Uses isolated seeded profiles (`user-elena`, `user-marcus`, `user-priya`, `user-daniel`, `user-sofia`). | Restricted strictly to seeded demo IDs (`SEED_DEMO_IDS`); cannot impersonate or read real users. |

### 2.4 Operating Environment
- **Client Browsers:** Modern evergreen Chromium (Chrome, Edge, Brave), Firefox, Safari (desktop & mobile responsive viewports).
- **Frontend Host:** Vercel Edge/CDN serving Vite 8 static production build (`dist/`).
- **Backend Runtime:** Node.js LTS running Express 4 + Socket.IO 4 via `tsx server.ts` on Render.
- **Database:** Neon serverless PostgreSQL (pooled TLS connection over port `5432`).

### 2.5 Design & Implementation Constraints
- TypeScript strict type checking (`tsc --noEmit`).
- Cross-origin split deployment (`atline.vercel.app` ↔ `atline.onrender.com`) requires explicit `ALLOWED_ORIGINS` CORS configuration and validated `returnOrigin` in OAuth callbacks.
- Third-party cookies between `vercel.app` and `onrender.com` require `HttpOnly; Secure; SameSite=None` in HTTPS environments, plus opaque Bearer token fallback held in client memory (`memorySessionToken`).
- Backend proxies trust one hop (`app.set('trust proxy', 1)`) so Render TLS termination is detected correctly.
- All user-supplied HTML/text is rendered safely via React bindings; OAuth callback HTML escapes JSON payloads against `</script>` injection.
- Single `metadata.json` app identifier maintained as `NexusChat` internally while user-facing brand is **Atline**.

### 2.6 Assumptions & Dependencies
- **Runtime Dependencies (`package.json`):** React `19.0.1`, Vite `8.3.0`, Tailwind CSS `4.3.3`, Zustand `5.1.1`, Express `4.21.2`, Socket.IO `4.8.4`, Drizzle ORM `0.45.4`, `pg` `8.23.1`, Zod `4.6.7`, Firebase `13.5.1` / Firebase Admin `14.7.0`, `lucide-react` `0.546.0`, `dotenv` `17.2.3`.
- Neon database connection must remain accessible via `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER` / `SQL_ADMIN_USER`, and `SQL_PASSWORD` / `SQL_ADMIN_PASSWORD`.
- Schema self-healing (`ensureAuthSchema()`) runs idempotently on server startup/first request to ensure new columns and tables (`auth_sessions`, `user_stickers`) exist even on pre-existing Neon databases.

---

## 3. External Interface Requirements

### 3.1 User Interface Requirements
- **Monochrome 3-Column Workspace:** Left navigation rail (`Dashboard`, `Messenger`, `Discover @`, `Favorites`, `Businesses`, `Requests`, `Calls`, `Settings`, `Profile`, `Sign out`), middle conversation/list pane, right active chat pane with optional profile/info drawer.
- **Authentication Screen:** Split-screen layout with live profile preview card on desktop; clean tab toggle (`Log in` / `Create account`), sub-tabs (`Passcode` / `Login code`), side-by-side **Google** and **GitHub** buttons, and link to Demo Workspace.
- **Profile View Modal:** Instagram-style clickable header modal opened from chat title bar or Message Requests, showing avatar, display name, `@handle`, account badge, bio, website, online status, and privacy-masked info (never exposes another user's private email or phone number).
- **Sticker & Emoji Studio:** Popover panel anchored to chat composer with tabs for **Emoji** (5 categories), **Stickers** (4 built-in packs + user's Saved shelf), and **Create** (HTML5 Canvas photo/text sticker designer).

### 3.2 Software & Third-Party Interfaces
- **PostgreSQL (Neon):** Accessed solely through `pg` connection pool wrapped by Drizzle ORM (`src/db/index.ts`).
- **GitHub OAuth 2.0:**
  - Authorize URL: `https://github.com/login/oauth/authorize`
  - Token URL: `https://github.com/login/oauth/access_token`
  - Profile API: `https://api.github.com/user` & `https://api.github.com/user/emails`
  - Scopes: `read:user user:email`
- **Firebase Auth (Google Sign-In):** Client obtains ID token via Google popup; server verifies token signature using `firebase-admin` (`adminAuth.verifyIdToken`).

### 3.3 REST API Interface Inventory (All 39 Endpoints)

All endpoints return JSON (except `/auth/callback/:provider`, which returns escaped HTML). Authenticated endpoints accept:
1. `Authorization: Bearer <opaque-session-token-or-firebase-jwt>`
2. `HttpOnly` cookie `atline_session` (with Origin check on mutations)
3. `x-nexus-user-id` **strictly** for seeded demo IDs (`SEED_DEMO_IDS`).

#### A. System & Public Discovery
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/health` | Public | Liveness probe returning `{ ok: true }`. |
| `GET` | `/api/profiles` | Public | Returns seeded demo profiles only (never leaks real users). |
| `GET` | `/api/handles/check?handle=` | Optional | Checks `@handle` availability in Postgres and returns up to 3–5 verified-free suggestions. |

#### B. Authentication & OAuth 2.0
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/auth/register` | Public | Creates a new PostgreSQL user with `scrypt` passcode hash & issues opaque session token + cookie. |
| `POST` | `/api/auth/login` | Public | Authenticates via `@handle`, email, or phone + passcode; issues session. |
| `POST` | `/api/auth/code/request` | Public | Generates a 6-digit one-time login code for email or phone. |
| `POST` | `/api/auth/code/verify` | Public | Verifies the 6-digit code and issues an authenticated session. |
| `GET` | `/api/auth/me` | Required | Validates active session cookie/token and returns `{ token, profile }`. |
| `POST` | `/api/auth/logout` | Optional | Deletes session row from `auth_sessions` and clears `atline_session` cookie. |
| `POST` | `/api/auth/sync` | Required | Syncs Firebase/Google authenticated profile into PostgreSQL. |
| `GET` | `/api/auth/oauth/providers` | Public | Lists configured social OAuth providers (currently `github`) without exposing secrets. |
| `GET` | `/api/auth/oauth/:provider/url` | Public | Creates single-use PKCE/CSRF state + cookie, stores validated `returnOrigin`, returns GitHub authorize URL. |
| `GET` | `/auth/callback/:provider` (and trailing `/`) | Cookie State | Exchanges authorization code + `code_verifier`, fetches GitHub profile/email, creates session, renders HTML posting `OAUTH_AUTH_SUCCESS` (zero tokens) to `returnOrigin`. |

#### C. Users, Profile & Account Lifecycle
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/bootstrap` | Required | Returns current user profile, workspace, folders, conversations, online user IDs, and unread totals. |
| `GET` | `/api/users/search?q=` | Required | Live cross-device search by `@handle`, display name, email, or phone digits. Masks PII in results. |
| `GET` | `/api/users/:userId/profile` | Required | Public profile DTO for Profile View Modal (zero private email/phone leak). |
| `PATCH` | `/api/me/profile` | Required | Updates display name, unique `@handle`, bio, avatar URL, gender, phone, website, account type. |
| `PATCH` | `/api/me/read-receipt-default` | Required | Toggles global `defaultReadReceiptMode` (`ON` / `OFF`) and refreshes affected chats via Socket.IO. |
| `DELETE` | `/api/me/account` | Required | Permanently deletes user account (`ON DELETE CASCADE`), clears cookie, emits `account:deleted`. |

#### D. Sticker Studio
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/stickers` | Required | Lists all saved/custom stickers belonging to the authenticated user. |
| `POST` | `/api/stickers` | Required | Saves a sticker (`label`, `packId`, `imageUrl`) to `user_stickers`. |
| `DELETE` | `/api/stickers/:id` | Required | Deletes a saved sticker owned by the authenticated user. |

#### E. Conversations, Folders & Settings
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/conversations` | Required | Lists user's conversations with summaries, unread counts, and effective privacy mode. |
| `POST` | `/api/conversations` | Required | Creates (or reuses existing 1-on-1) direct, group, or channel conversation. |
| `PATCH` | `/api/conversations/:id/settings` | Required | Updates participant settings (`readReceiptMode`, `muted`, `pinned`, `archived`, `folderId`). |
| `PATCH` | `/api/conversations/:id/appearance` | Required | Updates chat `themeColor` and `quickEmoji`. |
| `GET` | `/api/conversations/:id/media` | Required | Lists image/file/voice attachments shared inside the conversation. |
| `PATCH` | `/api/folders/:folderId` | Required | Updates folder name, sort order, or collapsed state. |

#### F. Messages, Receipts, Reactions, Bookmarks & Polls
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/conversations/:id/messages` | Required | Cursor-paginated message history hydrated with viewer-specific privacy masking. |
| `POST` | `/api/conversations/:id/messages` | Required | Persists text/image/file/voice/sticker message (idempotent via `clientMessageId`), broadcasts `message:created`. |
| `PATCH` | `/api/messages/:id` | Required | Edits sender's own message, sets `editedAt`, broadcasts `message:updated`. |
| `DELETE` | `/api/messages/:id` | Required | Soft-deletes sender's own message (`deletedAt`), broadcasts `message:updated`. |
| `POST` | `/api/messages/:id/reactions` | Required | Toggles emoji reaction for viewer on message, broadcasts `message:updated`. |
| `POST` | `/api/messages/:id/bookmark` | Required | Toggles message ID in `bookmarkedBy` array for viewer. |
| `POST` | `/api/conversations/:id/read` | Required | Records read receipt timestamp and emits privacy-masked receipt refresh. |
| `POST` | `/api/conversations/:id/polls` | Required | Creates poll message, question, and ordered options. |
| `POST` | `/api/polls/:pollId/vote` | Required | Records/toggles poll vote (unique constraint prevents double voting), broadcasts `message:updated`. |
| `GET` | `/api/bookmarks` | Required | Lists all messages bookmarked by the authenticated user. |

#### G. Call Logs
| Method | Endpoint | Auth | Purpose |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/calls` | Required | Lists call logs for conversations the user belongs to. |
| `POST` | `/api/conversations/:id/calls` | Required | Logs a voice/video call record (`completed`, `missed`, `ongoing`). |

### 3.4 Real-Time Socket.IO Event Contract

#### Client → Server
| Event | Payload | Behavior |
| :--- | :--- | :--- |
| `room:join` | `conversationId: string` | Joins socket to `conv:<conversationId>` room (validated length `< 80`). |
| `room:leave` | `conversationId: string` | Leaves `conv:<conversationId>` room. |
| `typing:update` | `{ conversationId, isTyping }` | Server checks effective read-receipt mode for sender and each peer; **drops event completely** if either party disables receipts. |

#### Server → Client
| Event | Payload | Behavior |
| :--- | :--- | :--- |
| `message:created` | Viewer-hydrated `MessageDTO` | Delivered per-socket so each recipient receives accurate privacy-masked receipt data. |
| `message:updated` | Viewer-hydrated `MessageDTO` | Fired on edits, deletes, reactions, and poll votes. |
| `conversation:updated` | `ConversationSummaryDTO` | Fired on new message, read status, or privacy/appearance change. |
| `receipts:bulk_updated` | `{ conversationId, updates[] }` | Live re-masking of recent 30 messages when privacy mode changes. |
| `typing:updated` | `{ conversationId, userId, displayName, isTyping }` | Sent only when mutual privacy allows activity signals. |
| `presence:updated` | `{ userId, status, lastSeen }` | Broadcast when a user's first socket connects (`online`) or last socket disconnects (`offline`). |
| `account:deleted` | `{ userId }` | Forces active sessions of a deleted account to sign out across all tabs/devices. |

---

## 4. Functional Requirements

Priority key: **M** = Must Have (implemented & live), **S** = Should Have (implemented).

### 4.1 Authentication & Identity (`FR-AUTH`)
- **FR-AUTH-01 (M):** Users shall register with unique email, unique `@handle`, display name, passcode, optional phone number, gender, bio, and `accountType` (`personal` | `business`).
- **FR-AUTH-02 (M):** Passcodes shall be hashed with Node `crypto.scrypt` using a unique random salt before storage; plaintext passcodes shall never be stored or logged.
- **FR-AUTH-03 (M):** Users shall log in using any of `@handle`, email, or phone number + passcode, or via a 6-digit login code.
- **FR-AUTH-04 (M):** Users shall sign in with Google via Firebase Authentication ID tokens verified server-side.
- **FR-AUTH-05 (M):** Users shall sign in with GitHub OAuth 2.0 using PKCE (`S256`), single-use `state`, and browser-bound `HttpOnly` nonce cookie (`atline_oauth_state_nonce`).
- **FR-AUTH-06 (M):** LinkedIn and Instagram OAuth flows are intentionally excluded from v2.0.0 to minimize third-party configuration overhead.
- **FR-AUTH-07 (M):** Session tokens shall be opaque random tokens; only their SHA-256 hash (`tokenHash`) is stored in `auth_sessions` with an expiration timestamp.
- **FR-AUTH-08 (M):** Users shall log out cleanly, revoking their session row in PostgreSQL and clearing the `atline_session` cookie.
- **FR-AUTH-09 (M):** Users shall permanently delete their own account from Settings → Danger Zone after typing `DELETE` to confirm. Deletion cascades to sessions, stickers, memberships, messages, reactions, receipts, votes, and presence, then broadcasts `account:deleted`.

### 4.2 Profile & `@handle` Uniqueness (`FR-PROF`)
- **FR-PROF-01 (M):** Every account shall own a globally unique, lowercase, URL-safe `@handle` enforced at both application layer and PostgreSQL unique index (`profiles.handle`).
- **FR-PROF-02 (M):** While typing a handle in Sign-Up, Onboarding, or Settings, the system shall query `GET /api/handles/check` and show immediate availability status plus clickable verified-free suggestions if taken or invalid.
- **FR-PROF-03 (M):** Clicking a user's name/avatar in the chat header or Message Requests shall open an Instagram-style public Profile View Modal (`ProfileViewModal`).
- **FR-PROF-04 (M):** Public profile views shall never expose another user's private email address or raw phone number.

### 4.3 Discovery & Message Requests (`FR-DISC`)
- **FR-DISC-01 (M):** Authenticated users shall search real registered users in PostgreSQL by partial or exact `@handle`, display name, email, or phone digits.
- **FR-DISC-02 (M):** Search results shall display masked PII only (never return raw email/phone of strangers).
- **FR-DISC-03 (M):** Incoming unaccepted direct messages from non-contacts shall appear in the **Requests** view.
- **FR-DISC-04 (M):** Users shall be able to **Accept**, **Hide/Decline**, **Accept all**, or **Clear all** requests from the Requests view.

### 4.4 Real-Time Messaging (`FR-CHAT`)
- **FR-CHAT-01 (M):** Users shall send and receive text, image, file, voice note, sticker, and poll messages in real time over Socket.IO without refreshing.
- **FR-CHAT-02 (M):** Message creation shall be idempotent via `(senderId, clientMessageId)` unique index to prevent duplicates on flaky mobile networks.
- **FR-CHAT-03 (M):** Users shall reply to specific messages, edit their own messages (`editedAt`), soft-delete their own messages (`deletedAt`), bookmark messages, and toggle emoji reactions.
- **FR-CHAT-04 (M):** Message history shall use cursor pagination indexed on `(conversationId, createdAt, id)` for consistent O(log n) scrollback.
- **FR-CHAT-05 (S):** Users shall pin, mute, archive, and organize conversations into custom collapsible folders.

### 4.5 Privacy-First Read Receipts & Typing (`FR-PRIV`)
- **FR-PRIV-01 (M):** Each user has a global `defaultReadReceiptMode` (`ON` or `OFF`).
- **FR-PRIV-02 (M):** Each conversation participant may override receipt mode to `INHERIT`, `ON_FOR_ALL`, `OFF_FOR_ALL`, or `MUTUAL_OFF`.
- **FR-PRIV-03 (M):** If **either** the sender or the recipient resolves to receipts disabled, read receipt ticks **and** typing indicators are mutually suppressed on the **server** (not merely hidden in CSS).
- **FR-PRIV-04 (M):** Changing receipt mode shall immediately emit `receipts:bulk_updated` to re-mask recent messages for connected clients.

### 4.6 Sticker & Emoji Studio (`FR-STKR`)
- **FR-STKR-01 (M):** The chat composer shall provide a tabbed picker containing 5 emoji categories, 4 built-in die-cut SVG sticker packs, a personal Saved shelf, and a custom sticker creator.
- **FR-STKR-02 (M):** Users shall create custom stickers by uploading a photo or entering text/caption styling rendered via HTML5 Canvas.
- **FR-STKR-03 (M):** Users shall save and delete custom stickers persisted per user in PostgreSQL (`user_stickers`).

### 4.7 Polls & Call Logs (`FR-POLL`, `FR-CALL`)
- **FR-POLL-01 (S):** Users shall create single-choice or multiple-choice polls inside any conversation.
- **FR-POLL-02 (S):** Unique index `(pollId, optionId, userId)` shall prevent duplicate votes on the same option.
- **FR-CALL-01 (S):** Users shall view and log voice/video call metadata (`completed`, `missed`, `ongoing`, duration) in the Calls view.

### 4.8 Isolated Demo Workspace (`FR-DEMO`)
- **FR-DEMO-01 (M):** Visitors may explore a pre-seeded workspace (`SEED_DEMO_IDS`) without registering.
- **FR-DEMO-02 (M):** The `x-nexus-user-id` demo header shall be rejected for any user ID not present in `SEED_DEMO_IDS`, preventing spoofing of real user accounts.

---

## 5. Non-Functional Requirements

| ID | Category | Requirement |
| :--- | :--- | :--- |
| **NFR-PERF-01** | Performance | Indexed cursor queries on `messages` (`conversation_id, created_at, id`) and `user_stickers` (`user_id, created_at`) keep typical reads under 150ms (warm Render + Neon). |
| **NFR-PERF-02** | Payload Limit | Express JSON body limit and Socket.IO `maxHttpBufferSize` capped at `10 MB` to support inline image/voice/sticker payloads without exhausting RAM. |
| **NFR-SEC-01** | Password Storage | Passcodes hashed exclusively with `scrypt` + per-user random salt and compared in constant time. |
| **NFR-SEC-02** | Session Security | Opaque random tokens hashed with SHA-256 in DB; cookies use `HttpOnly; Secure; SameSite=None` over HTTPS. |
| **NFR-SEC-03** | OAuth Hardening | GitHub OAuth enforces PKCE `S256`, 256-bit single-use `state` with 10-minute TTL, browser-bound nonce cookie with `timingSafeEqual`, and zero tokens inside `postMessage` or URLs. |
| **NFR-SEC-04** | CORS & CSRF | Express and Socket.IO restrict origins strictly to `ALLOWED_ORIGINS` + `APP_URL` origin; cookie-authenticated mutations check `Origin` header. |
| **NFR-SEC-05** | Injection Safety | Drizzle ORM parameterizes all SQL queries. Zod validates request bodies. React escapes rendered text; OAuth callback escapes `<` as `\u003c`. |
| **NFR-PRIV-01** | Data Minimization | `/api/profiles` exposes demo accounts only; `/api/users/search` and `/api/users/:id/profile` mask other users' private emails and phone numbers. |
| **NFR-REL-01** | Schema Resilience | `ensureAuthSchema()` creates missing columns/tables idempotently on boot so cold Render deploys never crash on older schemas. |
| **NFR-REL-02** | Idempotency | Client-generated `clientMessageId` prevents duplicate messages during reconnect retries. |
| **NFR-USA-01** | Accessibility & UX | Keyboard-friendly inputs, clear inline validation hints, toast feedback for errors/success, responsive layout across desktop & mobile widths. |
| **NFR-MAIN-01** | Maintainability | Strict separation between UI (`src/components`), state (`src/store`), shared types (`src/shared`), DB schema (`src/db`), and backend services (`src/server`). |

---

## 6. Data Model & Database Specification

### 6.1 Entity-Relationship Diagram

```mermaid
erDiagram
  PROFILES ||--o{ AUTH_SESSIONS : "owns"
  PROFILES ||--o{ USER_STICKERS : "saves"
  PROFILES ||--o{ FOLDERS : "organizes"
  PROFILES ||--|| USER_PRESENCE : "tracks"
  PROFILES ||--o{ CONVERSATION_PARTICIPANTS : "joins"
  PROFILES ||--o{ MESSAGES : "sends"
  PROFILES ||--o{ MESSAGE_READ_RECEIPTS : "marks"
  PROFILES ||--o{ MESSAGE_REACTIONS : "reacts"
  PROFILES ||--o{ POLL_VOTES : "votes"
  PROFILES ||--o{ CALL_LOGS : "initiates"

  WORKSPACES ||--o{ CHANNELS : "contains"
  WORKSPACES ||--o{ CONVERSATIONS : "scopes"
  CHANNELS ||--o{ CONVERSATIONS : "links"
  FOLDERS ||--o{ CONVERSATION_PARTICIPANTS : "groups"

  CONVERSATIONS ||--o{ CONVERSATION_PARTICIPANTS : "has"
  CONVERSATIONS ||--o{ MESSAGES : "stores"
  CONVERSATIONS ||--o{ CALL_LOGS : "logs"

  MESSAGES ||--o{ ATTACHMENTS : "includes"
  MESSAGES ||--o{ MESSAGE_READ_RECEIPTS : "tracks"
  MESSAGES ||--o{ MESSAGE_REACTIONS : "has"
  MESSAGES ||--o| POLLS : "embeds"

  POLLS ||--o{ POLL_OPTIONS : "offers"
  POLL_OPTIONS ||--o{ POLL_VOTES : "receives"
```

### 6.2 PostgreSQL Table Dictionary (All 17 Tables — `src/db/schema.ts`)

| # | Table | Primary Key | Key Columns & Constraints | Cascade / Indexes |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `profiles` | `id` (text) | `firebase_uid` (unique), `email` (unique, not null), `handle` (unique), `display_name`, `role_title`, `phone_number`, `gender`, `account_type` (`personal`/`business`), `website`, `passcode_hash`, `is_seeded_demo`, `avatar_url`, `avatar_color`, `bio`, `default_read_receipt_mode` (`ON`/`OFF`), `created_at` | `profiles_email_idx`, `profiles_handle_idx` |
| 2 | `auth_sessions` | `token_hash` (text) | `user_id` FK → `profiles.id`, `expires_at`, `created_at` | `ON DELETE CASCADE` |
| 3 | `user_stickers` | `id` (text) | `user_id` FK → `profiles.id`, `label`, `pack_id`, `image_url`, `created_at` | `ON DELETE CASCADE`, `user_stickers_user_idx` |
| 4 | `workspaces` | `id` (text) | `name`, `slug` (unique), `created_at` | — |
| 5 | `channels` | `id` (text) | `workspace_id` FK → `workspaces.id`, `name`, `description`, `is_private`, `created_at` | `ON DELETE CASCADE` |
| 6 | `folders` | `id` (text) | `user_id` FK → `profiles.id`, `name`, `icon`, `sort_order`, `is_collapsed`, `created_at` | `ON DELETE CASCADE`, `folders_user_order_idx` |
| 7 | `conversations` | `id` (text) | `workspace_id` FK, `channel_id` FK (nullable), `type` (`direct`/`group`/`channel`), `name`, `description`, `avatar_url`, `avatar_color`, `theme_color`, `quick_emoji`, `invite_code` (unique), `folder_key`, `created_at`, `updated_at` | `conversations_workspace_idx` |
| 8 | `conversation_participants` | `id` (serial) | `conversation_id` FK, `user_id` FK, `folder_id` FK (set null), `role` (`owner`/`admin`/`member`), `read_receipt_mode` (`INHERIT`/`ON_FOR_ALL`/`OFF_FOR_ALL`/`MUTUAL_OFF`), `muted`, `pinned`, `archived`, `last_read_at`, `joined_at` | Unique `(conversation_id, user_id)`, `conv_participants_user_idx` |
| 9 | `messages` | `id` (text) | `conversation_id` FK, `sender_id` FK, `client_message_id`, `content`, `type` (`text`/`image`/`file`/`voice`/`poll`), `reply_to_id`, `poll_id`, `bookmarked_by` (text[]), `edited_at`, `deleted_at`, `created_at` | `messages_conv_cursor_idx`, Unique `(sender_id, client_message_id)` |
| 10 | `message_read_receipts` | `id` (serial) | `message_id` FK, `user_id` FK, `read_at` | Unique `(message_id, user_id)`, `msg_read_receipts_msg_idx` |
| 11 | `message_reactions` | `id` (serial) | `message_id` FK, `user_id` FK, `emoji`, `created_at` | Unique `(message_id, user_id, emoji)`, `msg_reactions_msg_idx` |
| 12 | `polls` | `id` (text) | `message_id` FK (unique), `question`, `allow_multiple`, `created_at` | `ON DELETE CASCADE` |
| 13 | `poll_options` | `id` (text) | `poll_id` FK, `text`, `sort_order` | `poll_options_poll_idx` |
| 14 | `poll_votes` | `id` (serial) | `poll_id` FK, `option_id` FK, `user_id` FK, `created_at` | Unique `(poll_id, option_id, user_id)`, `poll_votes_poll_idx` |
| 15 | `attachments` | `id` (text) | `message_id` FK, `url`, `file_name`, `mime_type`, `size`, `thumbnail_url`, `duration_ms`, `date_label`, `created_at` | `attachments_msg_idx` |
| 16 | `user_presence` | `user_id` (text) | `user_id` FK → `profiles.id`, `status` (`online`/`away`/`offline`), `last_seen` | `ON DELETE CASCADE` |
| 17 | `call_logs` | `id` (text) | `conversation_id` FK, `initiator_id` FK, `mode` (`voice`/`video`), `status` (`completed`/`missed`/`ongoing`), `duration_sec`, `created_at` | `ON DELETE CASCADE` |

---

## 7. Security, Authentication & Privacy Flows

### 7.1 GitHub OAuth 2.0 + PKCE (`S256`) Sequence

```mermaid
sequenceDiagram
  actor User
  participant FE as React SPA (atline.vercel.app)
  participant BE as Express API (atline.onrender.com)
  participant GH as GitHub OAuth
  participant DB as Neon PostgreSQL

  User->>FE: Click "Continue with GitHub"
  FE->>BE: GET /api/auth/oauth/github/url (Origin: vercel.app)
  BE->>BE: Validate Origin in ALLOWED_ORIGINS<br/>Generate state, nonce, PKCE verifier/challenge<br/>Save pendingState (10m TTL, returnOrigin)
  BE-->>FE: Set HttpOnly cookie atline_oauth_state_nonce<br/>Return { url: github authorize URL }
  FE->>GH: Open popup window to authorize URL
  User->>GH: Approve Atline access
  GH->>BE: Redirect /auth/callback/github?code=...&state=...
  BE->>BE: Verify state + timingSafeEqual(cookieNonce)<br/>Consume single-use state
  BE->>GH: POST /login/oauth/access_token (code + code_verifier + secret)
  GH-->>BE: access_token
  BE->>GH: GET /user & /user/emails
  GH-->>BE: GitHub profile + verified email
  BE->>DB: Find or create profile & insert SHA-256 session
  BE-->>User: Set HttpOnly atline_session cookie<br/>postMessage({ type: OAUTH_AUTH_SUCCESS }, returnOrigin)
  FE->>BE: GET /api/auth/me (credentials: include)
  BE-->>FE: { token, profile }
```

### 7.2 Privacy-Bundled Read Receipts & Typing Flow

```mermaid
flowchart TD
  A["Sender emits typing:update OR opens chat (read)"] --> B["Server computes effective mode for Sender & Peer"]
  B --> C{"Both parties resolve to<br/>ON_FOR_ALL?"}
  C -- "Yes" --> D["Deliver typing indicator & read tick timestamps"]
  C -- "No (either OFF / MUTUAL_OFF)" --> E["Suppress typing event completely<br/>Mask readReceipt field on hydrated message"]
```

### 7.3 Security Checklist
- Zero secrets committed to Git (`.env.example` contains empty placeholders only).
- Passcodes never leave the server; hashed with `scrypt`.
- `atline_session` tokens stored as SHA-256 hashes — even a read-only database dump cannot hijack active sessions.
- Account deletion removes the `profiles` row and relies on PostgreSQL `ON DELETE CASCADE` to guarantee zero orphaned personal records.
- `x-nexus-user-id` fallback strictly allowlisted to `SEED_DEMO_IDS`.

---

## 8. Deployment & Environment Configuration

### 8.1 Production Topology
- **Frontend (Vercel):** Auto-deploys from `main` branch (`npm run build` → serves `dist/`).
- **Backend (Render):** Auto-deploys from `main` branch (Build: `npm install --legacy-peer-deps && npm run build`, Start: `npm start` → runs `tsx server.ts`).
- **Database (Neon PostgreSQL):** Serverless pooled PostgreSQL accessed via SSL.

### 8.2 Environment Variable Matrix (Never Commit Values)

| Variable | Where Set | Required | Purpose |
| :--- | :--- | :---: | :--- |
| `VITE_API_BASE_URL` | Vercel | Yes | Points frontend REST calls to `https://atline.onrender.com`. |
| `VITE_SOCKET_URL` | Vercel | Yes | Points frontend Socket.IO client to `https://atline.onrender.com`. |
| `NODE_ENV` | Render | Yes | Set to `production` to enforce secure cookie flags & strict CORS. |
| `APP_URL` | Render | Yes | Canonical backend origin (`https://atline.onrender.com`) used to build OAuth `redirect_uri`. |
| `ALLOWED_ORIGINS` | Render | Yes | Comma-separated allowed frontend origins (e.g., `https://atline.vercel.app`). |
| `SQL_HOST` | Render | Yes | Neon pooler hostname. |
| `SQL_DB_NAME` | Render | Yes | Database name (`neondb`). |
| `SQL_ADMIN_USER` / `SQL_USER` | Render | Yes | PostgreSQL role username. |
| `SQL_ADMIN_PASSWORD` / `SQL_PASSWORD` | Render | Yes | PostgreSQL role password. |
| `GITHUB_CLIENT_ID` | Render / AI Studio | For GitHub | GitHub OAuth App Client ID. |
| `GITHUB_CLIENT_SECRET` | Render / AI Studio | For GitHub | GitHub OAuth App Client Secret. |
| `FIREBASE_*` | Render / Vercel | For Google | Optional Firebase Web/Admin credentials for Google Sign-In. |

---

## 9. Acceptance Criteria & Verification Matrix

| Test ID | Feature | Steps | Expected Result |
| :--- | :--- | :--- | :--- |
| `TC-01` | Register | Sign up with new email, unique `@handle`, and passcode. | Account persisted in `profiles`; user signed in; reload keeps session. |
| `TC-02` | Duplicate Handle | Attempt to register or rename to an already-taken `@handle`. | Hint shows "taken" with clickable free suggestions; API rejects duplicate with `409`. |
| `TC-03` | Login Multi-Key | Log in via `@handle`, then email, then phone + passcode. | All three resolve to the exact same account. |
| `TC-04` | GitHub OAuth | Click GitHub on `https://atline.vercel.app`, approve in popup. | Popup closes cleanly, `OAUTH_AUTH_SUCCESS` reaches Vercel, user enters workspace. |
| `TC-05` | Friend Search | Search another user by `@handle`, name, email, or phone digits. | User appears in results with **no** raw email or phone number exposed. |
| `TC-06` | Real-Time Messaging | Open two accounts in two browsers; send text message. | Message appears immediately on peer without refresh; survives reload. |
| `TC-07` | Message Idempotency | Resend same `clientMessageId`. | Database prevents duplicate message row. |
| `TC-08` | Privacy Off | User A disables read receipts; User B sends message and A reads it. | Neither A nor B sees read ticks or typing indicators. |
| `TC-09` | Profile Modal | Click friend's name in chat header. | Instagram-style modal displays bio, `@handle`, status, zero private email/phone. |
| `TC-10` | Message Requests | New user sends DM to User B; B opens Requests tab. | Request appears with working Accept, Hide, Accept all, and Clear all actions. |
| `TC-11` | Custom Sticker | Create photo/text sticker in Studio, save, reload, send, delete. | Sticker persists in `user_stickers`, sends in chat, removes cleanly on delete. |
| `TC-12` | Edit / Delete / React | Edit own message, add emoji reaction, then soft-delete. | Peer sees updates live via `message:updated`. |
| `TC-13` | Poll Voting | Create poll and vote from two accounts. | Counts update live; double-vote on same option rejected by unique index. |
| `TC-14` | CORS Enforcement | Call `/api/auth/oauth/github/url` from unlisted preview domain. | Request blocked by browser CORS policy. |
| `TC-15` | Demo Isolation | Send `x-nexus-user-id: <real-user-id>` without token. | Server ignores header and returns `401 Unauthorized`. |
| `TC-16` | Account Deletion | Settings → Danger Zone → type `DELETE` → confirm. | User row + cascaded records removed; all open tabs receive `account:deleted`. |

---

## 10. Requirements Traceability Matrix

| Requirement Group | Key API / Socket | Database Table(s) | Primary Source Files |
| :--- | :--- | :--- | :--- |
| `FR-AUTH-*` | `/api/auth/*`, `/auth/callback/github`, `account:deleted` | `profiles`, `auth_sessions` | `server.ts`, `src/server/authService.ts`, `src/server/oauthHelpers.ts`, `src/components/LoginPage.tsx` |
| `FR-PROF-*` | `/api/handles/check`, `/api/me/profile`, `/api/users/:id/profile` | `profiles` | `src/components/HandleAvailabilityHint.tsx`, `src/components/ProfileViewModal.tsx`, `src/components/SettingsModal.tsx` |
| `FR-DISC-*` | `/api/users/search`, `/api/conversations` | `profiles`, `conversations`, `conversation_participants` | `src/components/HomeWorkspace.tsx`, `src/server/authService.ts` |
| `FR-CHAT-*` | `/api/conversations/:id/messages`, `/api/messages/*`, `message:*` | `conversations`, `messages`, `attachments`, `message_reactions` | `src/components/ChatPane.tsx`, `src/server/chatService.ts`, `src/store/useChatStore.ts` |
| `FR-PRIV-*` | `/api/me/read-receipt-default`, `/api/conversations/:id/read`, `typing:update`, `receipts:bulk_updated` | `profiles`, `conversation_participants`, `message_read_receipts` | `src/shared/types.ts`, `src/server/chatService.ts`, `server.ts` |
| `FR-STKR-*` | `/api/stickers`, `/api/stickers/:id` | `user_stickers` | `src/lib/stickers.ts`, `src/components/StickerEmojiPicker.tsx` |
| `FR-POLL-*` | `/api/conversations/:id/polls`, `/api/polls/:pollId/vote` | `polls`, `poll_options`, `poll_votes` | `src/components/PollCard.tsx`, `src/server/chatService.ts` |
| `FR-CALL-*` | `/api/calls`, `/api/conversations/:id/calls` | `call_logs` | `src/components/SecondaryViews.tsx`, `src/server/chatService.ts` |
| `FR-DEMO-*` | `/api/profiles`, `SEED_DEMO_IDS` guard | `profiles` (`is_seeded_demo`) | `src/db/seed.ts`, `server.ts` |

---

## 11. Known Limitations & Future Roadmap

| Area | Current State (v2.0.0) | Future Enhancement |
| :--- | :--- | :--- |
| **Media Storage** | Images, stickers, and voice notes stored inline/data URLs (10 MB cap). | Move binary objects to S3 / Cloudflare R2 / Cloudinary with signed URLs. |
| **OTP Delivery** | 6-digit login code verified end-to-end inside backend/UI flow. | Integrate Resend/SendGrid (email) and Twilio (SMS) for real out-of-band delivery. |
| **OAuth Cookies** | Cross-domain `vercel.app` ↔ `onrender.com` uses `SameSite=None` + memory Bearer token. | Add a custom subdomain (`api.atline.app` + `atline.app`) so cookies become first-party across all browsers including Safari ITP. |
| **Calls** | Persists call history records (`call_logs`). | Add WebRTC peer-to-peer audio/video signaling over Socket.IO. |
| **Multi-Instance Socket.IO** | Presence socket map (`userSockets`) lives in server memory. | Add Redis Adapter (`@socket.io/redis-adapter`) to scale horizontally across multiple Render instances. |
| **Rate Limiting** | Relies on input validation and origin checks. | Add Redis/memory rate limiting on `/api/auth/*` and `/api/users/search`. |
