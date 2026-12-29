# Software Requirements Specification (SRS)

## **Atline — Real-Time `@handle` Messaging Platform**

| Document Metadata | Value |
| :--- | :--- |
| **Document ID** | `ATLINE-SRS-2.0` |
| **Version** | `2.0.0` (Production Release Baseline) |
| **Status** | Approved / Deployed to Production |
| **Date** | December 28, 2026 |
| **Standard Compliance** | IEEE Std 830-1998 & ISO/IEC/IEEE 29148:2018 |
| **System Name** | Atline (Web & Mobile-Responsive Real-Time Messaging App) |
| **Production URL** | `https://atline.vercel.app` |
| **Backend API URL** | `https://atline.onrender.com` |
| **Repository** | `https://github.com/bhuvanchandra-s/atline` |
| **Prepared For** | Product Owners, Engineering Team, QA Reviewers, Academic/Stakeholder Evaluation |

### Document Revision History

| Version | Date | Author | Summary of Changes |
| :---: | :---: | :--- | :--- |
| `1.0.0` | 2026-12-01 | Atline Core Team | Initial MVP specification (monochrome 3-column UI, demo workspace, real-time messaging). |
| `1.5.0` | 2026-12-20 | Atline Core Team | Added cloud deployment architecture (Vercel + Render + Neon PostgreSQL) and SSL pooling. |
| `2.0.0` | 2026-12-28 | Atline Core Team | Added real PostgreSQL user accounts, `scrypt` & OTP authentication, persistent `auth_sessions`, canonical `@handle` enforcement, privacy-masked live user directory search, and updated traceability matrix. |

### Approval & Sign-Off

| Role | Name | Signature / Status | Date |
| :--- | :--- | :--- | :---: |
| Project Owner / Lead Engineer | Bhuvanachandra Sankavaram | Approved (`main`) | 2026-12-28 |
| QA & Security Review | Automated Build, TypeCheck & Audit | Passed (`tsc --noEmit`, `vite build`) | 2026-12-28 |

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [Overall Description](#2-overall-description)
3. [External Interface Requirements](#3-external-interface-requirements)
4. [System Features & Functional Requirements](#4-system-features--functional-requirements)
5. [Non-Functional Requirements](#5-non-functional-requirements)
6. [Data Requirements & Database Dictionary](#6-data-requirements--database-dictionary)
7. [Security, Privacy & Threat Mitigation](#7-security-privacy--threat-mitigation)
8. [Requirements Traceability Matrix](#8-requirements-traceability-matrix)
9. [Appendix A: REST API & WebSocket Specification](#appendix-a-rest-api--websocket-specification)
10. [Appendix B: System Use Case Diagram](#appendix-b-system-use-case-diagram)

---

## 1. Introduction

### 1.1 Purpose
This Software Requirements Specification (SRS) defines the complete functional, non-functional, interface, data, and security requirements for **Atline v2.0**, a real-time web messaging platform that enables communication via unique **`@handle`** identifiers without requiring a phone number. It serves as the single authoritative reference for engineering implementation, deployment verification, automated/manual testing, and stakeholder acceptance.

### 1.2 Document Conventions
Requirement obligation levels follow **RFC 2119**:
- **SHALL / MUST**: Mandatory requirement; failure to satisfy constitutes a defect.
- **SHOULD**: Recommended requirement; may be omitted only with documented justification.
- **MAY**: Optional enhancement or configurable feature.

Requirement identifiers follow the format `<CLASS>-<DOMAIN>-<NN>` (e.g., `FR-AUTH-01`, `NFR-SEC-03`).

### 1.3 Intended Audience
- **Developers & Architects**: Implementing API routes, real-time events, and schema migrations.
- **QA Engineers**: Designing functional, regression, privacy, and cross-device test cases.
- **Product Stakeholders & Academic Evaluators**: Reviewing scope, architecture, and compliance against stated goals.
- **Security Reviewers**: Auditing authentication, session handling, directory privacy, and input validation.

### 1.4 Product Scope
Atline delivers:
1. Phone-optional real-time direct, group, and channel messaging anchored by unique canonical `@handle` profiles.
2. Live cross-device user discovery by `@handle`, display name, email, or optional phone number with strict peer PII masking.
3. Server-enforced privacy controls including per-chat read receipt suppression, typing suppression, and Message Requests.
4. Personal and Business account types with avatar upload, bio, website, and verified presentation.
5. Rich messaging capabilities: emoji reactions, replies, edits/deletes, bookmarks, file/image attachments, voice note playback (`1x` / `1.5x` / `2x`), interactive atomic polls, and call logs.
6. Cloud-native production deployment across Vercel (SPA), Render (Express + Socket.IO), and Neon (PostgreSQL).

**Out of Scope (v2.0):** End-to-end encrypted (E2EE) Double Ratchet key exchange, live WebRTC SFU media relay servers (call logs are persisted; live peer media streaming is planned for v3.0), native iOS/Android App Store binaries, and paid billing subscriptions.

### 1.5 Definitions, Acronyms & Abbreviations

| Term | Definition |
| :--- | :--- |
| **Canonical `@handle`** | Lowercase normalized unique public identifier (e.g., `bhuvan`, `prahaladh.kumar`) persisted in `profiles.handle` and used identically across all UI views. |
| **DTO** | Data Transfer Object — strongly typed JSON payload shared between server and client (`src/shared/types.ts`). |
| **OTP** | One-Time Passcode — cryptographically random 6-digit single-use sign-in code with a 5-minute TTL. |
| **PII** | Personally Identifiable Information (e.g., email address, raw phone number). |
| **RBAC / Participant Role** | Conversation-level role (`owner`, `admin`, `member`). |
| **SPA** | Single-Page Application (React 19 + Vite 8). |
| **TTL** | Time To Live — expiration duration for sessions or OTPs. |
| **WebSocket / Socket.IO** | Bidirectional low-latency event transport for live messages, presence, typing, and receipts. |

### 1.6 References
1. IEEE Std 830-1998 — *IEEE Recommended Practice for Software Requirements Specifications*.
2. ISO/IEC/IEEE 29148:2018 — *Systems and Software Engineering — Life Cycle Processes — Requirements Engineering*.
3. RFC 2119 — *Key words for use in RFCs to Indicate Requirement Levels*.
4. OWASP ASVS v4.0 — *Application Security Verification Standard*.
5. Drizzle ORM & PostgreSQL 16 Documentation.
6. Socket.IO v4 Protocol Specification.

---

## 2. Overall Description

### 2.1 Product Perspective
Atline is an independent, cloud-hosted three-tier web application. It replaces phone-number-locked chat paradigms with a `@handle`-first architecture while retaining optional phone discoverability.

```mermaid
flowchart TB
    subgraph External["External Actors & Services"]
        U1["End User (Desktop Browser)"]
        U2["End User (Mobile Browser)"]
        FB["Firebase Auth (Optional Google SSO)"]
    end

    subgraph System["Atline System Boundary"]
        FE["Frontend SPA<br/>Vercel (atline.vercel.app)"]
        BE["API & Socket.IO Server<br/>Render (atline.onrender.com)"]
        DB[("Neon PostgreSQL<br/>(neondb)")]
    end

    U1 <-->|"HTTPS / WSS"| FE
    U1 <-->|"HTTPS API / WSS Events"| BE
    U2 <-->|"HTTPS / WSS"| FE
    U2 <-->|"HTTPS API / WSS Events"| BE
    FE -.->|"Optional OAuth"| FB
    BE -.->|"Verify ID Token"| FB
    BE <-->|"TLS SQL Pool (Drizzle)"| DB
```

### 2.2 Product Functions Summary
- Account Registration, Sign-In (Passcode / 6-digit OTP / Google SSO), Session Restoration, and Sign-Out.
- Profile Management (canonical `@handle`, display name, email, optional phone, bio, gender, photo, Personal/Business mode).
- Privacy-Safe Cross-Device User Directory Search.
- Direct (1-on-1), Group, and Channel Conversations with Folder Organization & Pinning.
- Real-Time Messaging, Replies, Edits, Soft Deletes, Reactions, Bookmarks, Attachments, Voice Notes, and Polls.
- Server-Authoritative Per-Chat Read Receipt & Typing Privacy Engine.
- Call Logging & 8-Section Application Settings (including local JSON Backup/Restore).

### 2.3 User Classes & Characteristics

| User Class | Description | Privileges | Technical Proficiency |
| :--- | :--- | :--- | :--- |
| **Guest / Unauthenticated** | Visitor landing on Login / Sign-Up screen. | Can register, sign in, or request OTP. Cannot read directory or chats. | Low (Consumer) |
| **Registered Personal User** | Standard authenticated user with unique email & `@handle`. | Full messaging, friend search, profile edits, privacy controls, polls, bookmarks. | Low–Medium |
| **Business Account User** | Authenticated user with `accountType = 'business'`. | All Personal privileges plus Business badge, website link, and public business discovery filter. | Low–Medium |
| **Conversation Owner / Admin** | Creator or promoted moderator of a group/channel. | Can manage conversation metadata, membership, and channel settings. | Medium |
| **Demo Explorer** | Optional visitor viewing seeded demo accounts (`isSeededDemo = true`). | Isolated strictly to seeded demo IDs (`user-elena`, etc.); cannot access real user accounts or data. | Low |

### 2.4 Operating Environment
- **Client Browsers**: Evergreen Chrome, Edge, Firefox, Safari (Desktop & Mobile iOS/Android, viewport widths `360px` to `2560px+`).
- **Frontend Runtime**: Vercel Edge Static Hosting (`https://atline.vercel.app`), Node build environment.
- **Backend Runtime**: Render Linux container running Node.js LTS + Express 4 + Socket.IO 4 via `tsx server.ts`.
- **Database Runtime**: Neon Serverless PostgreSQL (`neondb`), SSL required (`rejectUnauthorized: false` via pooler host).

### 2.5 Design & Implementation Constraints
- **CON-01 (Cross-Origin Hosting)**: Frontend (`vercel.app`) and backend (`onrender.com`) reside on separate origins; CORS must whitelist `ALLOWED_ORIGINS` and cookies must set `SameSite=None; Secure; Partitioned` in production.
- **CON-02 (No Persistent Browser Tokens)**: Session bearer tokens MUST remain strictly in JavaScript memory; `localStorage`/`sessionStorage` MUST NOT store session tokens or passcode hashes.
- **CON-03 (Peer Dependency Compatibility)**: Build pipelines MUST use `npm install --legacy-peer-deps` due to optional `esbuild` peer range differences between `drizzle-kit` and `vite@8`.
- **CON-04 (Automatic Runtime Migration)**: Server startup MUST idempotently apply schema additions (`ensureAuthSchema()`) so deployments succeed without manual SQL intervention.

### 2.6 Assumptions & Dependencies
- Users have active internet connectivity for real-time messaging and authentication.
- Render free-tier cold starts (~30–50 seconds after inactivity) are acceptable for initial deployment; upgrading to an always-on instance removes cold-start latency.
- Optional Google Sign-In depends on valid Firebase project configuration and authorized domains.

---

## 3. External Interface Requirements

### 3.1 User Interfaces
- **UI-01 (Aesthetic & Layout)**: Monochrome minimalist Swiss design system featuring a 3-column desktop layout (Navigation Rail → List/Dashboard → Active Chat Pane) that collapses cleanly into slide-over panels on mobile viewports.
- **UI-02 (Login & Onboarding)**: Dedicated unauthenticated view supporting Sign In (Passcode or OTP), Sign Up (with live `@handle` input), optional Google Sign-In, and inline server error display. Zero authenticated API calls (and zero error toasts) may fire before authentication completes.
- **UI-03 (Canonical Identity Display)**: Every avatar header, sidebar footer, search result, DM header, composer placeholder, profile editor, and settings header MUST render the user's persisted `profile.handle`.
- **UI-04 (Accessibility)**: Keyboard shortcuts (`Ctrl/⌘ + K` Quick Jump, `Ctrl/⌘ + ,` Settings), focus states, legible contrast ratios, and clear aria labels on icon controls.

### 3.2 Hardware Interfaces
- No specialized hardware is required.
- Standard microphone/camera APIs MAY be referenced by device preference settings in supported browsers.

### 3.3 Software Interfaces
- **Neon PostgreSQL**: Accessed solely by the backend server via `pg.Pool` + Drizzle ORM over TLS.
- **Firebase Auth (Optional)**: Client authenticates via popup/redirect; server verifies ID token and maps to `profiles.firebase_uid`.
- **Browser File API**: Used for client-side avatar photo resizing/compression and JSON backup export/restore.

### 3.4 Communications Interfaces
- **HTTPS REST (`JSON`)**: All API requests/responses use `application/json` over TLS 1.2+, carrying `Authorization: Bearer <token>` and/or `HttpOnly` cookie `atline_session`.
- **WebSockets (`Socket.IO v4`)**: Persistent WSS connection carrying structured real-time events (`message:new`, `message:updated`, `message:deleted`, `read:update`, `reaction:update`, `poll:update`, `typing:start`, `typing:stop`, `presence:update`, `privacy:refresh`).

---

## 4. System Features & Functional Requirements

### 4.1 Authentication & Canonical Identity (`FR-AUTH`)

| ID | Priority | Requirement | Acceptance Criteria |
| :--- | :---: | :--- | :--- |
| **FR-AUTH-01** | High | **Real Account Registration**: The system SHALL register a new user in PostgreSQL (`POST /api/auth/register`) with a unique `id` (`user-<uuid>`), normalized lowercase `email`, unique canonical `handle` (min 3 chars), `displayName`, optional `phoneNumber`, `bio`, `gender`, `accountType`, `website`, `avatarUrl`, and salted `scrypt` `passcodeHash`. | Duplicate email or handle returns `409 Conflict` with a human-readable error. New user receives default folders and presence row. |
| **FR-AUTH-02** | High | **Passcode Authentication**: The system SHALL authenticate real non-demo users (`POST /api/auth/login`) using `@handle`, `email`, or normalized `phoneNumber` digits plus passcode, verified via `crypto.timingSafeEqual`. | Invalid credentials return `401 Unauthorized` without revealing which field was incorrect. |
| **FR-AUTH-03** | Medium | **One-Time 6-Digit Code (OTP)**: The system SHALL generate a single-use 6-digit OTP via `crypto.randomInt` (`POST /api/auth/code/request`) with a 5-minute TTL and max 5 verification attempts (`POST /api/auth/code/verify`). | Expired, exhausted, or reused codes are rejected with `401`. |
| **FR-AUTH-04** | High | **Session Issuance & Restoration**: Upon login/signup/OTP verification/SSO sync, the server SHALL persist a SHA-256-hashed opaque token in `auth_sessions` (30-day TTL), return the raw token once for in-memory use, and set an `HttpOnly` cookie. `GET /api/auth/me` SHALL restore active sessions. | Page reload with valid cookie restores user state; missing session cleanly renders Login page with no error toast. |
| **FR-AUTH-05** | High | **Session Revocation**: `POST /api/auth/logout` SHALL delete the hashed token from `auth_sessions` and clear the `atline_session` cookie. | Subsequent requests with the revoked token return `401`. |
| **FR-AUTH-06** | High | **Demo Account Isolation**: Header-based identity (`x-nexus-user-id`) and Socket.IO `auth.userId` MUST ONLY accept seeded demo IDs and SHALL be rejected for all real user IDs. | Spoofing a real user ID via header fails authorization. |

### 4.2 Profile Management & Canonical `@handle` (`FR-PROF`)

| ID | Priority | Requirement | Acceptance Criteria |
| :--- | :---: | :--- | :--- |
| **FR-PROF-01** | High | **Real Profile Loading**: Profile Editor and Settings MUST load the authenticated user's real PostgreSQL record (`email`, `handle`, `displayName`, `phoneNumber`, `bio`, `gender`, `website`, `accountType`, `avatarUrl`). | No hardcoded placeholder emails (e.g., `elena@nexuschat.io`) appear for real users. |
| **FR-PROF-02** | High | **Canonical Profile Updates**: `PATCH /api/me/profile` SHALL validate and persist profile edits, enforce unique `handle` and `email` checks, and broadcast live updates (`privacy:refresh`) to peers. | Changing `@handle` or photo updates peer chat headers and sidebars without page reload. |
| **FR-PROF-03** | Medium | **Business Account Mode**: Users SHALL be able to switch between `personal` and `business` account types and attach a validated `http:`/`https:` website URL. | Business accounts display verified badge styling and appear under the `Businesses` filter in Discover. |

### 4.3 Live Cross-Device Directory Search (`FR-DIR`)

| ID | Priority | Requirement | Acceptance Criteria |
| :--- | :---: | :--- | :--- |
| **FR-DIR-01** | High | **Real User Search**: `GET /api/users/search?q=<query>` SHALL perform live partial/exact PostgreSQL queries across all real (`isSeededDemo = false`) users by `handle`, `displayName`, `email`, or normalized `phoneNumber` digits. | A newly registered friend on Device B is immediately searchable on Device A in Discover and New Chat. |
| **FR-DIR-02** | High | **Peer PII Masking**: Search results and `GET /api/bootstrap` peer entries MUST NOT include another user's private `email` or raw `phoneNumber`. Results MAY return a non-sensitive `matchedBy` indicator (`handle`, `name`, `email`, `phone`). | Network payload inspection confirms peer `email` and `phoneNumber` are omitted. |
| **FR-DIR-03** | Medium | **Debounced Client Search**: Discover and New Chat modals SHALL debounce live search queries by ~200 ms to avoid unnecessary database load. | Typing rapidly sends a single batched request after pause. |

### 4.4 Conversations & Real-Time Messaging (`FR-MSG`)

| ID | Priority | Requirement | Acceptance Criteria |
| :--- | :---: | :--- | :--- |
| **FR-MSG-01** | High | **1-on-1 Conversation Deduplication**: `POST /api/conversations` with `type: 'direct'` SHALL reuse an existing direct conversation between the same two participants rather than creating duplicates. | Starting a chat with an existing friend opens the same thread history. |
| **FR-MSG-02** | High | **Message Persistence & Idempotency**: Messages SHALL be stored with a unique `(senderId, clientMessageId)` constraint to prevent duplicate sends on retry. | Re-submitting identical `clientMessageId` does not insert a second row. |
| **FR-MSG-03** | High | **Real-Time Delivery**: New, edited, deleted, reacted, and polled messages SHALL broadcast instantaneously to authorized conversation room members via Socket.IO. | Message sent on Device A renders on Device B in < 500 ms (warm server). |
| **FR-MSG-04** | High | **Cursor Pagination**: `GET /api/conversations/:id/messages` SHALL use indexed `(conversationId, createdAt, id)` cursor pagination. | Scrolling up loads older messages smoothly without duplicates or skipped rows. |
| **FR-MSG-05** | Medium | **Rich Message Types**: System SHALL support `text`, `image`, `file`, `voice` (with `1x`/`1.5x`/`2x` playback), and `poll` message types. | Attachments and voice metadata persist in `attachments` table. |
| **FR-MSG-06** | Medium | **Atomic Polls**: `POST /api/polls/:pollId/vote` SHALL enforce a unique `(pollId, optionId, userId)` database constraint so double-voting is impossible. | Concurrent vote requests maintain accurate tallies. |
| **FR-MSG-07** | Medium | **Message Actions**: Users SHALL be able to reply, bookmark, toggle emoji reactions, edit own messages, and soft-delete own messages (`deletedAt` timestamp). | Deleted messages show tombstone state while retaining thread continuity. |
| **FR-MSG-08** | Medium | **No Demo Pollution for Real Users**: Newly registered real users MUST NOT be auto-enrolled into seeded demo channels or shown seeded demo coworkers in their directory. | Real user inbox starts clean with only real conversations. |

### 4.5 Privacy, Read Receipts & Workspace (`FR-PRV` & `FR-SET`)

| ID | Priority | Requirement | Acceptance Criteria |
| :--- | :---: | :--- | :--- |
| **FR-PRV-01** | High | **Global & Per-Chat Read Receipts**: Users SHALL configure a global default (`ON` / `OFF`) and per-chat override (`INHERIT`, `ON_FOR_ALL`, `OFF_FOR_ALL`, `MUTUAL_OFF`). | Effective mode is computed server-side; disabled receipts suppress both receipt updates and typing indicators. |
| **FR-PRV-02** | Medium | **Message Requests**: Unaccepted incoming conversations from new contacts surface in the **Requests** view until accepted. | Read receipts stay withheld until user engages. |
| **FR-SET-01** | Medium | **Settings & Preferences**: Client SHALL provide 8 searchable settings sections: Profile & Account, Privacy & Security, Chats & Wallpaper, Notifications (tone previews & quiet hours), Backup & Storage (live meter + JSON export/restore), Voice/Video & Devices, Keyboard Shortcuts, and Language & Access. | Changes persist immediately and reflect across views. |
| **FR-SET-02** | Low | **Call Logs**: System SHALL store and display voice/video call metadata (`completed`, `missed`, `ongoing`, duration) via `/api/calls`. | Call history persists across refreshes. |

---

## 5. Non-Functional Requirements

| ID | Category | Target Metric / Requirement | Verification Method |
| :--- | :--- | :--- | :--- |
| **NFR-PERF-01** | Performance | REST API p95 latency (warm container) **≤ 300 ms** for read/write endpoints. | Live API timing / APM |
| **NFR-PERF-02** | Performance | Socket.IO real-time message fan-out **≤ 500 ms** under warm network conditions. | Cross-device live test |
| **NFR-PERF-03** | Performance | Vite production client bundle builds in **< 5 s** with zero TypeScript errors. | `npm run build` + `tsc --noEmit` |
| **NFR-SEC-01** | Security | Passcodes MUST use salted `crypto.scryptSync` and constant-time verification. | Code review & unit check |
| **NFR-SEC-02** | Security | Session tokens MUST be stored **SHA-256-hashed** in DB and in JS memory on client (never `localStorage`). | DevTools storage audit |
| **NFR-SEC-03** | Security | Cookie-authenticated mutations MUST verify request `Origin` against `ALLOWED_ORIGINS`. | Negative CORS/CSRF test |
| **NFR-SEC-04** | Security | Zero raw SQL interpolation and zero `dangerouslySetInnerHTML` sinks. | Static audit |
| **NFR-SEC-05** | Privacy | Peer `email` and `phoneNumber` MUST be redacted from directory search and peer bootstrap payloads. | Payload inspection |
| **NFR-REL-01** | Reliability | Automatic idempotent DB schema verification runs on server boot (`ensureAuthSchema`). | Fresh DB boot test |
| **NFR-REL-02** | Reliability | Client message retries MUST remain duplicate-free via `(senderId, clientMessageId)` unique index. | Retry test |
| **NFR-USA-01** | Usability | Responsive UI across `360px` mobile to `2560px` ultrawide desktop with zero horizontal overflow. | Viewport resize check |
| **NFR-MNT-01** | Maintainability | Shared TypeScript DTOs (`src/shared/types.ts`) enforce compile-time client/server contract alignment. | `tsc --noEmit` |
| **NFR-PRT-01** | Portability | Clean separation between static frontend (Vercel), container server (Render), and Postgres DB (Neon) via env vars. | Multi-cloud deploy |

---

## 6. Data Requirements & Database Dictionary

Atline persists all durable state in **PostgreSQL (`neondb`)** across **16 normalized tables** defined in `src/db/schema.ts`:

```mermaid
erDiagram
    PROFILES ||--o{ AUTH_SESSIONS : authenticates
    PROFILES ||--o{ FOLDERS : owns
    PROFILES ||--|| USER_PRESENCE : reports
    PROFILES ||--o{ CONVERSATION_PARTICIPANTS : participates
    CONVERSATIONS ||--o{ CONVERSATION_PARTICIPANTS : includes
    CONVERSATIONS ||--o{ MESSAGES : contains
    MESSAGES ||--o{ ATTACHMENTS : attaches
    MESSAGES ||--o{ MESSAGE_READ_RECEIPTS : read_by
    MESSAGES ||--o{ MESSAGE_REACTIONS : reacted_with
    MESSAGES ||--o| POLLS : hosts
    POLLS ||--o{ POLL_OPTIONS : lists
    POLL_OPTIONS ||--o{ POLL_VOTES : counts
    WORKSPACES ||--o{ CHANNELS : groups
    WORKSPACES ||--o{ CONVERSATIONS : scopes
    CONVERSATIONS ||--o{ CALL_LOGS : records
```

| # | Table | Primary Key | Key Columns & Constraints | Purpose |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `profiles` | `id` | `email` (UQ), `handle` (UQ), `firebase_uid` (UQ), `display_name`, `phone_number`, `gender`, `account_type`, `website`, `passcode_hash`, `is_seeded_demo`, `avatar_url`, `default_read_receipt_mode` | Canonical user identity & profile data. |
| 2 | `auth_sessions` | `token_hash` | `user_id` (FK cascade), `expires_at`, `created_at` | Persistent opaque login sessions (SHA-256 hashed). |
| 3 | `workspaces` | `id` | `name`, `slug` (UQ) | Logical container for channels & chats. |
| 4 | `channels` | `id` | `workspace_id` (FK), `name`, `description`, `is_private` | Metadata for group channels. |
| 5 | `folders` | `id` | `user_id` (FK), `name`, `icon`, `sort_order`, `is_collapsed` | User-scoped sidebar folders. |
| 6 | `conversations` | `id` | `workspace_id` (FK), `type` (`direct`/`group`/`channel`), `name`, `invite_code` (UQ), `folder_key`, `theme_color` | Chat thread metadata. |
| 7 | `conversation_participants` | `id` (serial) | `(conversation_id, user_id)` (UQ), `role`, `read_receipt_mode`, `muted`, `pinned`, `archived`, `last_read_at` | Per-user membership & privacy settings. |
| 8 | `messages` | `id` | `(conversation_id, created_at, id)` IDX, `(sender_id, client_message_id)` UQ, `type`, `content`, `reply_to_id`, `bookmarked_by[]`, `edited_at`, `deleted_at` | Message history with cursor index & idempotency. |
| 9 | `message_read_receipts` | `id` (serial) | `(message_id, user_id)` (UQ), `read_at` | Per-message read tracking. |
| 10 | `message_reactions` | `id` (serial) | `(message_id, user_id, emoji)` (UQ) | Emoji reactions per message. |
| 11 | `polls` | `id` | `message_id` (UQ FK), `question`, `allow_multiple` | Poll header linked 1:1 to a message. |
| 12 | `poll_options` | `id` | `poll_id` (FK), `text`, `sort_order` | Selectable poll choices. |
| 13 | `poll_votes` | `id` (serial) | `(poll_id, option_id, user_id)` (UQ) | Atomic double-vote prevention. |
| 14 | `attachments` | `id` | `message_id` (FK), `url`, `file_name`, `mime_type`, `size`, `duration_ms` | Media, file, and voice note metadata. |
| 15 | `user_presence` | `user_id` | `status` (`online`/`away`/`offline`), `last_seen` | Real-time user availability. |
| 16 | `call_logs` | `id` | `conversation_id` (FK), `initiator_id` (FK), `mode`, `status`, `duration_sec` | Historical voice/video call records. |

---

## 7. Security, Privacy & Threat Mitigation

### 7.1 Authentication Session Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Unauthenticated
    Unauthenticated --> Authenticated : Register / Passcode / OTP / Google SSO
    Authenticated --> Authenticated : GET /api/auth/me (valid cookie/token)
    Authenticated --> Expired : TTL exceeded (30 days)
    Authenticated --> Revoked : POST /api/auth/logout
    Expired --> Unauthenticated : Clear cookie & memory token
    Revoked --> Unauthenticated : Clear cookie & memory token
```

### 7.2 Threat Mitigation Matrix (STRIDE-Aligned)

| Threat Category | Risk | Implemented Control |
| :--- | :--- | :--- |
| **Spoofing** | Impersonating another user via headers or weak tokens | `x-nexus-user-id` locked exclusively to seeded demo IDs; real sessions require cryptographically random opaque tokens stored hashed in PostgreSQL. |
| **Tampering** | SQL injection, malformed payloads, CSRF mutations | Parameterized Drizzle ORM queries, strict Zod request validation, and `Origin` header validation against `ALLOWED_ORIGINS` on cookie-auth writes. |
| **Information Disclosure** | Harvesting friends' emails or phone numbers via search | `/api/users/search` and `/api/bootstrap` strip peer `email` and `phoneNumber` fields; only safe match hints are returned. |
| **Credential Theft** | DB breach or XSS stealing tokens/passwords | Passcodes stored as salted `scrypt` hashes; session tokens stored SHA-256-hashed server-side and in volatile JS memory client-side (never `localStorage`). |
| **Brute Force** | Guessing 6-digit OTPs | Single-use random OTP (`crypto.randomInt`), 5-minute TTL, hard cap of 5 verification attempts. |
| **XSS / Injection** | Script execution inside messages or links | React auto-escaped rendering, zero `dangerouslySetInnerHTML`, strict `http:`/`https:` link validation. |

---

## 8. Requirements Traceability Matrix

| Requirement ID | Primary Implementation Files | DB Tables / APIs | Verification |
| :--- | :--- | :--- | :--- |
| `FR-AUTH-01`..`06` | `src/server/authService.ts`, `server.ts`, `src/components/LoginPage.tsx`, `src/store/useChatStore.ts` | `profiles`, `auth_sessions`, `/api/auth/*` | TypeCheck, Build, Live Test |
| `FR-PROF-01`..`03` | `src/components/AuthHandleModal.tsx`, `src/components/SettingsModal.tsx`, `src/lib/handles.ts` | `profiles`, `PATCH /api/me/profile` | TypeCheck, Build, Live Test |
| `FR-DIR-01`..`03` | `src/server/authService.ts`, `src/components/HomeWorkspace.tsx`, `src/components/Modals.tsx` | `profiles`, `GET /api/users/search` | Live Cross-Device Test |
| `FR-MSG-01`..`08` | `src/server/chatService.ts`, `src/components/ChatPane.tsx`, `src/components/NotionSidebar.tsx` | `conversations`, `messages`, `polls`, `attachments` | Build, Live Socket.IO Test |
| `FR-PRV-01`..`02` | `src/server/chatService.ts`, `server.ts` | `conversation_participants`, `message_read_receipts` | Server Logic Review |
| `FR-SET-01`..`02` | `src/components/SettingsModal.tsx`, `server.ts` | `call_logs`, local preferences | Build, Manual UI Check |
| `NFR-SEC-01`..`05` | `src/server/authService.ts`, `server.ts`, `src/store/useChatStore.ts` | `auth_sessions`, CORS/Cookie config | Security Audit |

---

## Appendix A: REST API & WebSocket Specification

### A.1 REST Endpoints

- **Health**: `GET /api/health`
- **Auth**: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/code/request`, `POST /api/auth/code/verify`, `POST /api/auth/sync`, `GET /api/auth/me`, `POST /api/auth/logout`
- **Directory & Demo**: `GET /api/users/search?q=`, `GET /api/profiles` *(demo profiles only)*
- **Session State**: `GET /api/bootstrap`, `PATCH /api/me/profile`, `PATCH /api/me/read-receipt-default`, `PATCH /api/folders/:folderId`
- **Conversations**: `GET /api/conversations`, `POST /api/conversations`, `PATCH /api/conversations/:id/settings`, `PATCH /api/conversations/:id/appearance`, `POST /api/conversations/:id/read`, `GET /api/conversations/:id/media`
- **Messages & Polls**: `GET /api/conversations/:id/messages`, `POST /api/conversations/:id/messages`, `PATCH /api/messages/:id`, `DELETE /api/messages/:id`, `POST /api/messages/:id/bookmark`, `POST /api/messages/:id/reactions`, `POST /api/conversations/:id/polls`, `POST /api/polls/:pollId/vote`
- **Bookmarks & Calls**: `GET /api/bookmarks`, `GET /api/calls`, `POST /api/conversations/:id/calls`

### A.2 WebSocket Events (Socket.IO)

- **Client → Server**: `room:join`, `room:leave`, `typing:start`, `typing:stop`
- **Server → Client**: `message:new`, `message:updated`, `message:deleted`, `read:update`, `reaction:update`, `poll:update`, `presence:update`, `privacy:refresh`

---

## Appendix B: System Use Case Diagram

```mermaid
flowchart LR
    Guest(["Guest User"])
    User(["Registered User"])
    Biz(["Business Account"])

    subgraph Atline["Atline Messaging Platform"]
        UC1(("Register / Sign In"))
        UC2(("Manage @handle & Profile"))
        UC3(("Search Friends by @handle / Phone"))
        UC4(("Send Real-Time Messages & Media"))
        UC5(("Create & Vote in Polls"))
        UC6(("Control Read Receipts & Requests"))
        UC7(("Publish Business Profile"))
        UC8(("Export / Restore Settings Backup"))
    end

    Guest --> UC1
    User --> UC2
    User --> UC3
    User --> UC4
    User --> UC5
    User --> UC6
    User --> UC8
    Biz --> UC2
    Biz --> UC7
    Biz --> UC4
```

---

*End of Document — Atline SRS v2.0.0 (`ATLINE-SRS-2.0`)*
