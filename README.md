# Atline

Real-time messaging by **`@handle`** — **no phone number required to chat**. Connect directly by unique `@handle`, display name, email, or optional phone number across devices, with Message Requests, verified **Business Accounts**, and a crisp monochrome 3-column workspace.

**Live App:** [https://atline.vercel.app](https://atline.vercel.app)

---

## Features

- **Real Accounts & Unique `@handle`s** — Sign up with your real email, unique `@handle`, display name, optional phone number, bio, gender, and profile photo. Your canonical `@handle` stays consistent across the entire app (sidebar, profile editor, settings, search, chat headers, and composer).
- **Live Cross-Device Friend Search** — Find real registered users from **Discover** or **New Chat** by `@handle`, display name, email, or phone number (without ever exposing another user's private email or phone number).
- **Real-Time Messaging & Voice Notes** — Live Socket.IO delivery across devices, reactions, replies, edits/deletes, interactive polls with atomic voting, voice waveform player (`1x` / `1.5x` / `2x`), file attachments, and cursor-based pagination.
- **Business Accounts** — Switch between Personal and Business profiles with verified badges, website links, contact email, and starter prompt quick replies.
- **Message Requests** — Incoming messages from new people land in **Requests** first; read receipts and online status stay private until you accept.
- **Quick Access Pinned Chats** — Pin favorite conversations straight to your Dashboard for one-click access (plus a Recent Threads view).
- **Quiet Per-Chat Read Receipts** — Manage read receipts cleanly inside each chat's `•••` menu and **Settings → Privacy & Security**, bundled server-side with typing and last-seen suppression.
- **Comprehensive Settings** — 8 searchable sections covering Profile & Account, Privacy & Security, Chats & Wallpaper, Notifications (with synthesized tone previews & quiet hours), Backup & Storage (live meter + JSON export/restore), Voice/Video & Devices, Keyboard Shortcuts (`Ctrl/⌘ + ,`, `Ctrl/⌘ + K`), and Language & Access.
- **Responsive Design** — Works smoothly across desktop 3-column view and mobile slide-over navigation.

---

## Architecture & Live Deployment

Atline is split into three services that redeploy automatically on every `git push` to `main`:

| Layer | Host | URL / Role |
| :--- | :--- | :--- |
| **Frontend** | [Vercel](https://vercel.com) | `https://atline.vercel.app` (React + Vite static app) |
| **Backend API & WebSockets** | [Render](https://render.com) | `https://atline.onrender.com` (Express + Socket.IO) |
| **Database** | [Neon](https://neon.tech) | Serverless PostgreSQL (`neondb`) |

> **Note:** Render's free tier spins down after inactivity, so the very first request after a quiet period can take ~30–50 seconds to wake up. Database schema updates (including `auth_sessions` and canonical profile columns) apply automatically when the backend boots.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Zustand, Lucide Icons
- **Backend:** Express, Socket.IO, Zod
- **Database:** PostgreSQL + Drizzle ORM
- **Auth:** Server-verified sessions (`scrypt` hashed passcodes, 6-digit one-time codes, opaque session tokens, `HttpOnly` cross-origin cookies) + optional Firebase Google Sign-In

---

## Environment Variables

### Vercel (Frontend — set as `Config`)
```env
VITE_API_BASE_URL=https://atline.onrender.com
VITE_SOCKET_URL=https://atline.onrender.com
```

### Render (Backend)
```env
NODE_ENV=production
SQL_HOST=your-neon-pooler-host
SQL_USER=your-neon-user
SQL_PASSWORD=your-neon-password
SQL_DB_NAME=neondb
SQL_ADMIN_USER=your-neon-user
SQL_ADMIN_PASSWORD=your-neon-password
ALLOWED_ORIGINS=https://atline.vercel.app
```

---

## Updating the Live Site

You do **not** need to run `npm run build` locally—both Vercel and Render build automatically when you push to GitHub:

```bash
git add .
git commit -m "Describe your change"
git push
```

- **Vercel:** Check **Deployments** until the latest commit shows **Ready**.
- **Render:** Check **Deploys** until the latest commit shows **Live**.

---

## Optional: Run on Your Own Computer

If you want to test changes locally before pushing to GitHub, the app starts a local-only server at `http://localhost:3000` (only visible on your own machine—not the public website).

```bash
npm install --legacy-peer-deps
# Copy .env.example to .env and fill in your PostgreSQL credentials
npx drizzle-kit push --config src/db/drizzle.config.ts
npx tsx --env-file=.env server.ts
```

Then open `http://localhost:3000` on your computer.

---

## Project Structure

```text
├── public/                 # Static assets & Atline favicon
├── src/
│   ├── assets/images/      # Brand logo mark & media assets
│   ├── components/         # Sidebar, HomeWorkspace, ChatPane, LoginPage, SettingsModal, AuthHandleModal, Modals
│   ├── db/                 # Drizzle schema, SSL-ready DB pool, config, and auto-seed script
│   ├── lib/                # Canonical @handle helpers, Firebase client, formatting utils
│   ├── server/             # Auth & directory service (authService.ts) + chat engine (chatService.ts)
│   ├── shared/             # Shared TypeScript DTO types
│   └── store/              # Zustand stores (live auth/chat state + persisted preferences)
├── server.ts               # Express + Socket.IO + Vite middleware entry point
└── vercel.json             # Vercel frontend build & SPA routing config
```

---

## Security Highlights

- Passcodes are hashed server-side with salted `crypto.scryptSync` and checked with timing-safe comparison.
- Sessions use SHA-256-hashed opaque tokens stored in PostgreSQL (`auth_sessions`) with `HttpOnly; Secure; SameSite=None; Partitioned` cookies in production and in-memory Bearer tokens on the client (never saved to `localStorage`).
- Searching for friends never leaks another user's private email address or phone number—only a match hint.
- Parameterized SQL queries via Drizzle ORM, Zod validation on API routes, origin checks on cookie-authenticated mutations, and safe React rendering.
- `.env*`, `node_modules/`, `dist/`, and `.aistudio/` are excluded via `.gitignore`.

---

## License

MIT
