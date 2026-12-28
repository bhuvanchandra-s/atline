<div align="center">

<img src="./src/assets/images/atline_readme_banner_1798447340122.jpg" alt="Atline — Real-time @handle messaging" width="100%" />

# Atline

**Real-time messaging by `@handle` — no phone number required to chat.**

Connect directly by unique `@handle`, display name, email, or optional phone number across devices, with Message Requests, verified **Business Accounts**, privacy-first read receipts, and a monochrome 3-column workspace.

[![Live Demo](https://img.shields.io/badge/Live_App-atline.vercel.app-09090b?style=for-the-badge&logo=vercel&logoColor=white)](https://atline.vercel.app)
[![Backend](https://img.shields.io/badge/API-Render_Express_%2B_Socket.IO-46E3B7?style=for-the-badge&logo=render&logoColor=black)](https://atline.onrender.com/api/health)
[![Database](https://img.shields.io/badge/Database-Neon_PostgreSQL-00E599?style=for-the-badge&logo=postgresql&logoColor=black)](https://neon.tech)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![SRS](https://img.shields.io/badge/Docs-Official_SRS-111111?style=for-the-badge)](./SRS.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-zinc?style=for-the-badge)](./LICENSE)

**[Open Live App](https://atline.vercel.app)** · **[Official SRS Document](./SRS.md)** · **[Architecture](#-system-architecture)** · **[API Reference](#-rest-api-reference)** · **[Deployment](#-deployment--environment)**

</div>

---

## Table of Contents

- [Overview](#-overview)
- [Why Atline?](#-why-atline)
- [Key Features](#-key-features)
- [System Architecture](#-system-architecture)
- [Core Workflows](#-core-workflows)
- [Database Schema (ER Diagram)](#-database-schema-er-diagram)
- [Tech Stack](#-tech-stack)
- [REST API Reference](#-rest-api-reference)
- [Project Structure](#-project-structure)
- [Deployment & Environment](#-deployment--environment)
- [Optional: Run Locally](#-optional-run-locally)
- [Security Highlights](#-security-highlights)
- [Documentation](#-documentation)
- [License](#-license)

---

## Overview

**Atline** is a full-stack, cross-device real-time messaging platform designed around **identity portability and privacy**. Instead of forcing users to share their mobile number just to start a conversation, every account receives one **canonical `@handle`** stored in PostgreSQL and synced consistently across the sidebar, directory, chat headers, composer, profile editor, and settings.

Users can:
- Create an account with **email + passcode**, **one-time 6-digit code**, or optional **Google Sign-In**.
- Find friends live across devices by **`@handle`**, **display name**, **email**, or **optional phone number** (without ever leaking another user's private email or phone number in search results).
- Exchange real-time messages, reactions, replies, voice notes, files, and interactive polls over **Socket.IO**.
- Toggle between **Personal** and **Business** profiles with verified badges, website links, and contact info.

> **Official Specification:** Looking for the formal IEEE 830 / ISO/IEC/IEEE 29148 Software Requirements Specification? Read **[SRS.md](./SRS.md)**.

---

## Why Atline?

| Capability | Traditional Phone-First Chat | Atline |
| :--- | :---: | :---: |
| **Chat without sharing a phone number** | No | **Yes (`@handle` first)** |
| **Optional phone lookup for friends** | Required | **Optional (privacy-masked)** |
| **Canonical `@handle` synced across UI** | Often fragmented | **Single DB source of truth** |
| **Private search (no email/phone leaks)** | Partial | **Yes (match hints only)** |
| **Per-chat read receipt + typing suppression** | Global only | **Per-chat & global** |
| **Verified Business Accounts & Message Requests** | Separate app | **Built in** |
| **Real-time WebSockets + Cursor Pagination** | Varies | **Yes (Socket.IO + Postgres)** |

---

## Key Features

| Module | Capabilities |
| :--- | :--- |
| **Identity & Auth** | Unique email & canonical `@handle` registration, salted `scrypt` passcode login, single-use 6-digit OTP login, opaque PostgreSQL session tokens, `HttpOnly` cross-origin cookies, optional Firebase Google Sign-In |
| **Live User Discovery** | Debounced real-time PostgreSQL search by `@handle`, display name, email, or phone digits; masks peer email & phone numbers and returns a subtle match hint (`Found by handle`, `Found by phone`, etc.) |
| **Messaging Engine** | 1-on-1 direct chats (auto-deduplicated), groups & channels, replies, message edits/deletes, bookmarks, emoji reactions, cursor-based pagination, idempotent client nonces |
| **Rich Media & Polls** | Voice waveform playback (`1x` / `1.5x` / `2x`), file/image attachments, interactive single/multi-choice polls with atomic unique-vote enforcement |
| **Privacy Controls** | Per-chat read receipt modes (`INHERIT`, `ON_FOR_ALL`, `OFF_FOR_ALL`, `MUTUAL_OFF`) enforced server-side alongside typing & last-seen suppression; Message Requests inbox |
| **Personal & Business** | Upload/crop profile photos, 140-char bio, gender selector, Personal/Business mode toggle, website URL, verified badge |
| **Workspace & Settings** | Pinned Quick Access chats, Recent Threads, custom collapsible folders, Call logs view, 8-section searchable Settings (Privacy, Chats/Wallpaper, Notifications, Storage/JSON Backup, Devices, Shortcuts, Language) |

---

## System Architecture

Atline runs as a decoupled three-tier cloud architecture with automatic CI/CD redeploys on every push to `main`.

```mermaid
flowchart LR
    subgraph Client["User Browser / Mobile Web"]
        UI["React 19 + Vite 8 + Tailwind v4<br/>Zustand Store + Socket.IO Client"]
    end

    subgraph Edge["Frontend Host — Vercel"]
        V["https://atline.vercel.app<br/>Static SPA Bundle + SPA Routing"]
    end

    subgraph Backend["Backend Host — Render"]
        API["Express REST API<br/>Zod Validation + Origin Guard"]
        AUTH["Auth & Directory Service<br/>scrypt + SHA-256 Sessions + OTP"]
        WS["Socket.IO Server<br/>Rooms, Presence, Typing, Receipts"]
    end

    subgraph Data["Database — Neon Cloud"]
        DB[("PostgreSQL 16 (neondb)<br/>Drizzle ORM + Auto-Migrations")]
    end

    subgraph Optional["Optional Identity"]
        FB["Firebase Authentication<br/>(Google Sign-In)"]
    end

    UI -- "HTTPS Loads SPA" --> V
    UI -- "HTTPS REST<br/>Bearer + HttpOnly Cookie" --> API
    UI -- "WSS Real-Time<br/>Socket.IO" --> WS
    UI -. "Optional OAuth" .-> FB
    API --> AUTH
    API --> DB
    AUTH --> DB
    WS --> DB
    FB -. "ID Token Verification" .-> API
```

### Production Service Allocation

| Tier | Provider | Endpoint / Resource | Responsibility |
| :--- | :--- | :--- | :--- |
| **Frontend** | Vercel | `https://atline.vercel.app` | Serves optimized static SPA & assets |
| **Backend** | Render | `https://atline.onrender.com` | Express REST API, Socket.IO real-time hub, startup schema migration |
| **Database** | Neon | PostgreSQL (`neondb`, SSL pooler) | Persistent relational storage (16 normalized tables) |

> **Free-Tier Wake Note:** Render's free tier spins down after inactivity; the first request after an idle period may take ~30–50 seconds while the container wakes up. Missing columns and the `auth_sessions` table are migrated automatically on server startup.

---

## Core Workflows

### 1. Secure Sign-Up & Session Persistence

```mermaid
sequenceDiagram
    actor User
    participant App as Atline Client (Vercel)
    participant API as Express Server (Render)
    participant DB as Neon PostgreSQL

    User->>App: Submit display name, @handle, email, passcode
    App->>API: POST /api/auth/register
    API->>API: Validate with Zod + normalize @handle & email
    API->>API: Hash passcode (crypto.scryptSync + random salt)
    API->>DB: INSERT profiles, folders, user_presence
    API->>API: Generate random opaque session token
    API->>DB: INSERT auth_sessions (SHA-256 token_hash, 30-day TTL)
    API-->>App: 201 Created + Set-Cookie (HttpOnly; Secure; SameSite=None) + token
    App->>App: Store token in JS memory only (never localStorage)
    App-->>User: Open synced workspace with canonical @handle
```

### 2. Real-Time Direct Message & Privacy-Aware Read Receipt

```mermaid
sequenceDiagram
    actor Alice
    participant Server as Express + Socket.IO
    participant DB as Neon PostgreSQL
    actor Bob

    Alice->>Server: POST /api/conversations/:id/messages (clientMessageId)
    Server->>DB: INSERT messages (idempotent unique nonce)
    Server-->>Alice: 201 Created (persisted MessageDTO)
    Server-->>Bob: Socket event "message:new"
    Bob->>Server: POST /api/conversations/:id/read
    Server->>DB: Check effective readReceiptMode for both peers
    alt Mutual read receipts enabled
        Server->>DB: Upsert message_read_receipts
        Server-->>Alice: Socket event "read:update"
    else Suppressed by either user
        Server-->>Alice: Receipt suppressed (privacy enforced server-side)
    end
```

---

## Database Schema (ER Diagram)

All 16 relational tables defined in [`src/db/schema.ts`](./src/db/schema.ts):

```mermaid
erDiagram
    PROFILES ||--o{ AUTH_SESSIONS : has
    PROFILES ||--o{ FOLDERS : owns
    PROFILES ||--|| USER_PRESENCE : tracks
    PROFILES ||--o{ CONVERSATION_PARTICIPANTS : joins
    PROFILES ||--o{ MESSAGES : sends
    PROFILES ||--o{ MESSAGE_READ_RECEIPTS : records
    PROFILES ||--o{ MESSAGE_REACTIONS : adds
    PROFILES ||--o{ POLL_VOTES : casts
    PROFILES ||--o{ CALL_LOGS : initiates

    WORKSPACES ||--o{ CHANNELS : organizes
    WORKSPACES ||--o{ CONVERSATIONS : contains
    CHANNELS ||--o{ CONVERSATIONS : links

    CONVERSATIONS ||--o{ CONVERSATION_PARTICIPANTS : includes
    CONVERSATIONS ||--o{ MESSAGES : stores
    CONVERSATIONS ||--o{ CALL_LOGS : logs

    MESSAGES ||--o{ ATTACHMENTS : carries
    MESSAGES ||--o{ MESSAGE_READ_RECEIPTS : tracks
    MESSAGES ||--o{ MESSAGE_REACTIONS : receives
    MESSAGES ||--o| POLLS : embeds

    POLLS ||--o{ POLL_OPTIONS : defines
    POLLS ||--o{ POLL_VOTES : aggregates
    POLL_OPTIONS ||--o{ POLL_VOTES : receives

    PROFILES {
        text id PK
        text email UK
        text handle UK
        text display_name
        text phone_number
        text account_type
        text passcode_hash
        boolean is_seeded_demo
    }
    AUTH_SESSIONS {
        text token_hash PK
        text user_id FK
        timestamp expires_at
    }
    CONVERSATIONS {
        text id PK
        text type
        text name
        text invite_code UK
        text folder_key
    }
    MESSAGES {
        text id PK
        text conversation_id FK
        text sender_id FK
        text client_message_id
        text type
        text content
        timestamp created_at
    }
```

---

## Tech Stack

| Category | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Zustand 5, Lucide React |
| **Backend** | Node.js, Express 4, Socket.IO 4, Zod 4, `tsx` |
| **Database** | PostgreSQL (Neon), Drizzle ORM, `pg` (SSL pooler) |
| **Security & Auth** | `crypto.scryptSync`, `crypto.timingSafeEqual`, SHA-256 session hashing, `HttpOnly` SameSite=None cookies, Firebase Admin (optional Google SSO) |
| **Hosting** | Vercel (Frontend), Render (Backend), Neon (Database) |

---

## REST API Reference

| Group | Method | Endpoint | Purpose |
| :--- | :---: | :--- | :--- |
| **Health** | `GET` | `/api/health` | Liveness check for Render & monitoring |
| **Auth** | `POST` | `/api/auth/register` | Create real account with unique email & `@handle` |
| **Auth** | `POST` | `/api/auth/login` | Sign in with `@handle`, email, or phone + passcode |
| **Auth** | `POST` | `/api/auth/code/request` | Request single-use 6-digit login code |
| **Auth** | `POST` | `/api/auth/code/verify` | Verify 6-digit OTP and issue session |
| **Auth** | `POST` | `/api/auth/sync` | Sync optional Firebase Google Sign-In session |
| **Auth** | `GET` | `/api/auth/me` | Restore active authenticated session |
| **Auth** | `POST` | `/api/auth/logout` | Revoke session token & clear cookie |
| **Directory** | `GET` | `/api/users/search?q=` | Search real users safely (masks peer email/phone) |
| **Bootstrap** | `GET` | `/api/bootstrap` | Load profile, folders, conversations, presence & bookmarks |
| **Profile** | `PATCH` | `/api/me/profile` | Update canonical `@handle`, email, bio, phone, avatar, type |
| **Profile** | `PATCH` | `/api/me/read-receipt-default` | Set global default read receipt preference |
| **Folders** | `PATCH` | `/api/folders/:folderId` | Rename or collapse user-scoped folder |
| **Chats** | `GET` | `/api/conversations` | List user's active conversations |
| **Chats** | `POST` | `/api/conversations` | Create group/channel or reuse existing 1-on-1 DM |
| **Chats** | `PATCH` | `/api/conversations/:id/settings` | Pin, mute, archive, or set per-chat read receipt mode |
| **Chats** | `PATCH` | `/api/conversations/:id/appearance` | Update chat theme color & quick emoji |
| **Messages** | `GET` | `/api/conversations/:id/messages` | Fetch cursor-paginated message history |
| **Messages** | `POST` | `/api/conversations/:id/messages` | Send text, image, file, or voice message |
| **Messages** | `PATCH` | `/api/messages/:id` | Edit own message |
| **Messages** | `DELETE` | `/api/messages/:id` | Soft-delete own message |
| **Messages** | `POST` | `/api/messages/:id/reactions` | Toggle emoji reaction |
| **Messages** | `POST` | `/api/messages/:id/bookmark` | Bookmark/unbookmark message |
| **Messages** | `POST` | `/api/conversations/:id/read` | Mark conversation read (privacy-enforced) |
| **Polls** | `POST` | `/api/conversations/:id/polls` | Create interactive poll |
| **Polls** | `POST` | `/api/polls/:pollId/vote` | Cast/toggle poll vote (atomic unique constraint) |
| **Media & Logs** | `GET` | `/api/conversations/:id/media` | List shared attachments & voice notes |
| **Media & Logs** | `GET` | `/api/bookmarks` | List saved bookmarked messages |
| **Media & Logs** | `GET` / `POST` | `/api/calls`, `/api/conversations/:id/calls` | Read & record voice/video call logs |

**Key Socket.IO Events:** `room:join`, `room:leave`, `typing:start` / `typing:stop`, `message:new`, `message:updated`, `message:deleted`, `read:update`, `reaction:update`, `poll:update`, `presence:update`, `privacy:refresh`.

---

## Project Structure

```text
atline/
├── public/
│   └── atline-icon.jpg                # Favicon & app icon
├── src/
│   ├── assets/images/
│   │   ├── atline_logo_mark_*.jpg     # Brand logo mark
│   │   └── atline_readme_banner_*.jpg # README hero banner
│   ├── components/
│   │   ├── LoginPage.tsx              # Sign-up, passcode, OTP & Google SSO
│   │   ├── NotionSidebar.tsx          # 3-column navigation, folders, DMs
│   │   ├── HomeWorkspace.tsx          # Dashboard, Discover @handles, Quick Access
│   │   ├── ChatPane.tsx               # Real-time messages, voice player, polls, composer
│   │   ├── AuthHandleModal.tsx        # Profile editor (canonical @handle, email, photo, bio)
│   │   ├── SettingsModal.tsx          # 8-section searchable settings console
│   │   └── Modals.tsx                 # New Chat, Poll creator, Group info
│   ├── db/
│   │   ├── schema.ts                  # 16 Drizzle PostgreSQL tables & indexes
│   │   ├── index.ts                   # SSL-capable pg Pool
│   │   ├── drizzle.config.ts          # Drizzle Kit configuration
│   │   └── seed.ts                    # Optional demo data seed
│   ├── lib/
│   │   ├── handles.ts                 # Canonical @handle normalization & helper
│   │   └── firebase.ts                # Optional Firebase client auth
│   ├── server/
│   │   ├── authService.ts             # Registration, scrypt, OTP, sessions, user search
│   │   └── chatService.ts             # Conversations, messages, polls, read-receipt engine
│   ├── shared/
│   │   └── types.ts                   # Shared TypeScript DTO contracts
│   └── store/
│       └── useChatStore.ts            # Zustand store + Socket.IO client
├── server.ts                          # Express + Socket.IO + Vite dev entry point
├── vercel.json                        # Vercel build & SPA rewrite config
├── SRS.md                             # Official IEEE 830 / ISO 29148 SRS
└── README.md                          # Project overview (this file)
```

---

## Deployment & Environment

Both **Vercel** and **Render** automatically install dependencies, build, and redeploy on every push to `main`. You do **not** need to run `npm run build` on your local machine before pushing.

### Environment Variables

| Host | Key | Example / Notes |
| :--- | :--- | :--- |
| **Vercel** (`Config`) | `VITE_API_BASE_URL` | `https://atline.onrender.com` |
| **Vercel** (`Config`) | `VITE_SOCKET_URL` | `https://atline.onrender.com` |
| **Render** | `NODE_ENV` | `production` |
| **Render** | `SQL_HOST` | Your Neon pooler hostname |
| **Render** | `SQL_USER` | Your Neon database user |
| **Render** | `SQL_PASSWORD` | Your Neon database password *(keep secret)* |
| **Render** | `SQL_DB_NAME` | `neondb` |
| **Render** | `SQL_ADMIN_USER` | Your Neon database user |
| **Render** | `SQL_ADMIN_PASSWORD` | Your Neon database password *(keep secret)* |
| **Render** | `ALLOWED_ORIGINS` | `https://atline.vercel.app` |

### Pushing an Update

```bash
git add .
git commit -m "Describe your change"
git push
```

- Check **Vercel → Deployments** until status is **Ready**.
- Check **Render → Deploys** until status is **Live**.

---

## Optional: Run Locally

To test changes privately on your own machine (creates a local-only preview at `http://localhost:3000` — unrelated to the public live site):

```bash
npm install --legacy-peer-deps
cp .env.example .env            # Fill in local or cloud PostgreSQL credentials
npx drizzle-kit push --config src/db/drizzle.config.ts
npx tsx --env-file=.env server.ts
```

Open `http://localhost:3000` in your browser.

---

## Security Highlights

- **Password Storage:** Passcodes hashed server-side with salted `crypto.scryptSync` and verified via `crypto.timingSafeEqual`.
- **Session Hygiene:** Opaque random tokens stored **SHA-256-hashed** in PostgreSQL (`auth_sessions`, 30-day TTL); cookies use `HttpOnly; Secure; SameSite=None; Partitioned` in production, and client bearer tokens live strictly **in JS memory** (never in `localStorage`).
- **One-Time Codes:** 6-digit OTPs generated with `crypto.randomInt`, single-use, 5-minute TTL, max 5 attempts.
- **Directory Privacy:** `/api/users/search` and `/api/bootstrap` never expose another user's private email address or raw phone number.
- **Injection & CSRF Protection:** Parameterized Drizzle SQL queries, strict Zod request validation, allowed-origin checks on mutating cookie requests, and safe React rendering (no `dangerouslySetInnerHTML`).
- **Demo Isolation:** Header-based demo switching (`x-nexus-user-id`) is strictly restricted to seeded demo IDs and can never impersonate real user accounts.

---

## Documentation

- **[Official Software Requirements Specification (SRS.md)](./SRS.md)** — Full IEEE 830 / ISO/IEC/IEEE 29148:2018 specification including functional/non-functional requirements, data dictionary, security threat model, traceability matrix, and use-case diagrams.

---

## License

Released under the [MIT License](https://opensource.org/licenses/MIT).
