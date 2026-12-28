# Atline

Real-time messaging by **`@handle`** — **no phone number required to chat**. Connect directly by username (or optionally link your phone number to find friends, like Snapchat), with Message Requests and verified **Business Accounts** in a crisp monochrome 3-column workspace.

---

## Features

- **`@handle` Messaging (Phone Optional)** — Chat using email/Google auth and a public `@handle`, never needing a phone number like WhatsApp. You can also optionally add a phone number to connect with friends, like Snapchat.
- **Business Accounts** — Switch between Personal and Business profiles with verified badges, website links, contact email, and starter prompt quick replies.
- **Message Requests** — Incoming messages from strangers land in **Requests** first; read receipts and online status stay private until you accept.
- **Quick Access Pinned Chats** — Pin favorite conversations straight to your Dashboard for one-click access (plus a Recent Threads view).
- **Rich Personal Profiles** — Upload a profile photo (center-cropped & resized automatically), write a 140-character bio, and optionally select Male / Female / Other.
- **Real-Time Chat & Voice Notes** — Live Socket.IO delivery, reactions, replies, edits/deletes, interactive polls with atomic voting, voice waveform player (`1x` / `1.5x` / `2x`), file attachments, and cursor-based pagination.
- **Quiet Per-Chat Read Receipts** — Tucked cleanly inside each chat's `•••` menu and **Settings → Privacy & Security**, bundled server-side with typing and last-seen suppression.
- **Comprehensive Settings** — 8 searchable sections covering Profile & Account, Privacy & Security, Chats & Wallpaper, Notifications (with synthesized tone previews & quiet hours), Backup & Storage (live meter + JSON export/restore), Voice/Video & Devices, Keyboard Shortcuts (`Ctrl/⌘ + ,`, `Ctrl/⌘ + K`), and Language & Access.
- **Responsive Design** — Works smoothly across desktop 3-column view and mobile slide-over navigation.

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Zustand, Lucide Icons
- **Backend**: Express, Socket.IO, Zod
- **Database**: PostgreSQL 16 + Drizzle ORM (also includes a Supabase RLS migration export in `supabase/migrations/0001_nexuschat_init.sql`)
- **Auth (Optional)**: Firebase Authentication (Google Sign-In)

---

## Run Locally

### 1. Install dependencies
```bash
npm install --legacy-peer-deps
```
*(Uses `--legacy-peer-deps` to avoid an optional `esbuild` peer mismatch between `drizzle-kit` and `vite`.)*

### 2. Configure PostgreSQL & `.env`
Create an empty PostgreSQL database named `atline`:
```sql
CREATE DATABASE atline;
```

Copy `.env.example` to `.env` and fill in your Postgres details:
```env
SQL_HOST=127.0.0.1
SQL_USER=postgres
SQL_PASSWORD=your_password
SQL_DB_NAME=atline
SQL_ADMIN_USER=postgres
SQL_ADMIN_PASSWORD=your_password
```

> **Using Cloud Postgres (Supabase / Neon)?** Add `ssl: { rejectUnauthorized: false }` inside `new Pool({ ... })` in `src/db/index.ts`, and change `ssl: false` to `ssl: 'require'` in `src/db/drizzle.config.ts`.

### 3. Push the database schema
```bash
npx drizzle-kit push --config src/db/drizzle.config.ts
```

### 4. Start the app
```bash
npx tsx --env-file=.env server.ts
```
Sample accounts, conversations, polls, and call logs seed automatically on first startup.

Open **http://localhost:3000** in your browser.

---

## Project Structure

```text
├── public/                 # Static assets & Atline favicon
├── src/
│   ├── assets/images/      # Brand logo mark & media assets
│   ├── components/         # Sidebar, HomeWorkspace, ChatPane, SettingsModal, AuthHandleModal, Modals
│   ├── db/                 # Drizzle schema, DB pool, config, and auto-seed script
│   ├── lib/                # @handle directory helpers, Firebase client, formatting utils
│   ├── server/             # Authoritative chat service & privacy-aware read receipt engine
│   ├── shared/             # Shared TypeScript DTO types
│   └── store/              # Zustand stores (live chat state + persisted preferences)
├── supabase/migrations/    # Optional Supabase SQL schema + RLS policies
├── server.ts               # Express + Socket.IO + Vite middleware entry point
└── vercel.json             # Frontend deployment config
```

---

## Deploy

Vercel serves static frontends and short-lived serverless functions, so keep the persistent **Express + Socket.IO** backend on a container host (Railway, Render, Fly.io):

1. Deploy the backend (`npm start`) with your `SQL_*` env vars and `ALLOWED_ORIGINS=https://your-app.vercel.app`.
2. Import this GitHub repo into **Vercel** and set:
   - `VITE_API_BASE_URL=https://your-backend-url`
   - `VITE_SOCKET_URL=https://your-backend-url`

---

## Security Highlights

- Parameterized SQL queries via Drizzle ORM
- Zod input validation on API routes & safe React text rendering (no `dangerouslySetInnerHTML`)
- Strict `http:` / `https:` link validation and client-side image validation/resizing for avatars
- Server-enforced per-chat read receipt privacy & atomic poll vote uniqueness
- `.env*`, `node_modules/`, `dist/`, and `.aistudio/` excluded via `.gitignore`

---

## License

MIT
