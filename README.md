# Debugra

[![Live](https://img.shields.io/badge/Live-debugra.tech-8b5cf6?style=flat-square&logo=vercel&logoColor=white)](https://debugra.tech)
[![GitHub](https://img.shields.io/badge/GitHub-omkhandare55%2FDebugra-181717?style=flat-square&logo=github)](https://github.com/omkhandare55/Debugra)
[![Backend](https://img.shields.io/badge/Backend-Cloud%20Run-4285F4?style=flat-square&logo=googlecloud&logoColor=white)](https://cloud.google.com/run)
[![Accessibility](https://img.shields.io/badge/Accessibility-100%2F100-success?style=flat-square&logo=lighthouse)](https://debugra.tech)

> **Live at → [https://debugra.tech](https://debugra.tech)**

A professional, real-time collaborative code editor for developers and CS students. Built with a VS Code-inspired UI, AI-powered debugging, multi-language code execution, and an industry-level component architecture.

---

## Features

- **VS Code-Like UI** — Professional dark-mode interface with status bar, tab bar, and keyboard shortcuts (`Ctrl+Enter` to run)
- **Multi-Language Execution** — Run 18+ languages (Python, Java, C++, JavaScript, Go, Rust, SQLite and more) powered by Judge0 CE with automatic Wandbox fallback
- **Monaco Editor** — Syntax highlighting, autocomplete, bracket matching, snippets, Vim/Emacs keymaps, and code formatting
- **AI Time-Travel Debugger** — Step-by-step execution visualization, error explanations, logic breakdown, Big-O complexity analysis, security audit, and test case generation
- **AI Fix with "Apply Solution"** — Click "Fix" to generate an AI solution, review it in the AI panel, and apply it to the editor with a single click
- **Encrypted Personal Groq Keys** — Optional user-provided Groq keys are encrypted locally with AES-GCM and unlocked only for the current browser session
- **Real-Time Collaboration** — Create rooms, share a Room ID, and code together with low-latency Socket.IO sync and Firestore room persistence
- **Persistent Rooms & Easy Exit** — Auto-rejoin rooms on page refresh, and easily leave a room with the "Exit Room" button
- **Access Control & Presence** — Role-based permissions (`host`, `editor`, `viewer`), voting for shared execution, and live user tracking
- **Team Chat & Voice/Video** — In-editor real-time messaging and WebRTC audio/video collaboration
- **Saved Code History** — Authenticated users can save code with custom file names to Firestore and reload it anytime
- **User Input (stdin)** — Auto-detects input functions and syncs stdin across all room members
- **Clean & Aesthetic UI** — Minimalist design system using geometric symbols (`✦`, `⟡`) and language icons
- **100/100 Accessibility** — Lighthouse A11y score with ARIA labels, semantic HTML, focus-visible rings, and high-contrast visuals
- **Smart Branding** — High-resolution SVG logos and a smart favicon that automatically adapts to the user's OS-level dark/light mode preferences
- **Mobile Responsive** — Responsive layout with a dedicated mobile bottom navigation bar
- **SQLite (SQL)** — SQL execution uses SQLite 3.46.1 — no `CREATE DATABASE` needed

---

## Tech Stack

| Layer           | Technology                                                |
| --------------- | --------------------------------------------------------- |
| Frontend        | React 19, Vite 8, Monaco Editor, React Router 7           |
| Styling         | Vanilla CSS + Tailwind CSS v4 + Bootstrap 5               |
| Auth & Database | Firebase Auth, Cloud Firestore                            |
| Realtime Sync   | Socket.IO 4 (code, stdin, cursors, presence) + Firestore  |
| Code Execution  | Judge0 CE (primary) with Wandbox API fallback             |
| AI Features     | Groq SDK — `llama-3.3-70b-versatile` (default) + node-cache |
| Backend         | Express 5 (Node.js) with Rate Limiting, Helmet & Winston  |
| Icons           | Bootstrap Icons, Lucide React, React Icons                |

---

## Architecture

Debugra decouples business logic from UI through custom React hooks and a hybrid Socket.IO + Firestore collaboration layer.

### Custom Hooks (`src/hooks/`)

| Hook                | Responsibility                                              |
| ------------------- | ----------------------------------------------------------- |
| `useEditor`         | Code, language, font size, stdin, save to cloud, download   |
| `useExecution`      | Run code via Judge0 CE/Wandbox, stdout/stderr, timing       |
| `useAI`             | Fix, Explain, Visualize, Audit, Tests, Complexity via Groq  |
| `useRoom`           | Socket.IO live sync + Firestore room state, roles & voting  |
| `useWebRTC`         | Peer-to-peer voice channel signaling via Firestore          |
| `useCodeSummarizer` | Floating code summary helper                                |
| `useAudioFeedback`  | Optional execution success/error sound cues                 |
| `useIsMobile`       | Reactive viewport detection for responsive layout           |

### Project Structure

```
debugra/
├── src/
│   ├── config/constants.js         # App-wide constants (breakpoints, defaults, enums)
│   ├── context/ThemeContext.jsx    # Light/dark theme state
│   ├── hooks/                      # Custom hooks (useRoom, useEditor, useExecution, useAI, useWebRTC, ...)
│   ├── components/
│   │   ├── Auth/                   # Login/Signup modal & account settings
│   │   ├── Chat/                   # Team chat panel
│   │   ├── Editor/                 # EditorPage, AIResponsePanel, ComplexityOverlay, VideoCall, HistoryPanel, ...
│   │   ├── Icons/                  # Custom file/language icons
│   │   ├── Landing/                # Landing page & contributors page
│   │   ├── FeedbackPage.jsx
│   │   ├── Footer.jsx
│   │   └── NotFound.jsx            # 404 fallback page
│   ├── services/
│   │   ├── api.js                  # Axios instance with interceptors + API helpers
│   │   ├── firebase.js             # Firebase client config
│   │   └── secureApiKeyStore.js    # AES-GCM session storage for optional Groq keys
│   └── utils/                      # Language configs, Monaco Vim/Emacs keymaps, snippets, report exports
├── server/                         # Backend (Express 5 + Socket.IO 4)
│   ├── middleware/                 # errorHandler, rateLimiters, requireAdminToken, requireFirebaseAuth, memoryTracker, webhookAuth
│   ├── routes/                     # execute, ai, rooms, webhooks, memory
│   ├── services/                   # judge0Service, groqService, socketService, firebaseAdmin, roomCleanupService, memoryProfiler
│   ├── utils/logger.js
│   ├── tests/                      # Jest unit/integration tests
│   └── server.js
├── tests/                          # Playwright E2E specs & Firestore rules tests
├── index.html
├── package.json
└── vite.config.js
```

---

## Local Development

### Prerequisites

- Node.js 18+
- A Firebase project (Auth + Firestore enabled)
- A Groq API key (free at [console.groq.com](https://console.groq.com))

### 1. Clone the repo

```bash
git clone https://github.com/omkhandare55/Debugra.git
cd Debugra
```

### 2. Install dependencies

```bash
# Frontend
npm install

# Backend
cd server
npm install
cd ..
```

### 3. Firebase Configuration

Debugra uses Firebase for authentication and real-time collaboration data. You need a Firebase project to run the app locally.

**Step 1 — Create a Firebase project**

1. Go to the [Firebase Console](https://console.firebase.google.com) and click **Create a project** (or select an existing one).
2. Disable Google Analytics (or enable — optional, not used by Debugra).
3. Once created, click **Authentication** in the left sidebar → **Get started** → enable at least **Email/Password** (and optionally **Google**).
4. Click **Firestore Database** → **Create database** → choose a location → **Start in test mode** (you can lock it down later).

**Step 2 — Get your Firebase config**

1. In the Firebase Console, click **Project Overview** → **Project Settings** (gear icon) → **General**.
2. Under **Your apps**, click the **Web** icon (`</>`).
3. Register the app (nickname: `Debugra`) → copy the `firebaseConfig` values shown.
4. Open `.env.example` from the project root, copy its contents to a new `.env` file, and fill in the six `VITE_FIREBASE_*` values from the snippet.

The frontend `.env` should look like this after setup:

```env
VITE_FIREBASE_API_KEY=AIzaSyD-...
VITE_FIREBASE_AUTH_DOMAIN=my-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=my-project
VITE_FIREBASE_STORAGE_BUCKET=my-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=123456789
VITE_FIREBASE_APP_ID=1:123456789:web:abc123
VITE_API_URL=http://localhost:3001
```

> 💡 The `firebaseConfig` snippet from Firebase Console already uses these exact variable names — you can paste it straight in.

**Step 3 — Add localhost as an authorized domain (optional but recommended)**

1. In Firebase Console → **Authentication** → **Settings** → **Authorized domains**.
2. Click **Add domain** → enter `localhost`.

This prevents sign-in errors during local development.

### 4. Configure environment variables

**Frontend** — if you haven't already, create `.env` in root following the guide above, or paste this template:

```env
VITE_FIREBASE_API_KEY=your_firebase_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
VITE_API_URL=http://localhost:3001
```
> ⚠️ **`VITE_API_URL` is required.** If not set, the app falls back to
> `http://localhost:3001` in development and logs a browser console warning.
> Code execution and AI features will fail if the backend is unreachable.

**Backend** — create `.env` in `server/`:

```env
PORT=3001
CLIENT_URL=http://localhost:5173
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
CSP_REPORT_URI=/api/security/csp-report
GROQ_API_KEY=your_groq_api_key
# DEBUGRA_ADMIN_TOKEN (Generate a secure token locally using terminal: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
DEBUGRA_ADMIN_TOKEN=your_generated_secure_admin_token_here
# Required in production for authenticated Socket.IO, server-derived room roles,
# POST /api/rooms/create, /api/rooms/verify-password, and stale room cleanup:
FIREBASE_SERVICE_ACCOUNT_BASE64=your_base64_encoded_service_account_json
```

`CORS_ORIGINS` accepts a comma-separated list of trusted frontend origins. `CSP_REPORT_URI` enables browser CSP violation reports through `/api/security/csp-report`.
`FIREBASE_SERVICE_ACCOUNT_BASE64` (or `GOOGLE_APPLICATION_CREDENTIALS` / `FIRESTORE_EMULATOR_HOST`) enables Firebase Admin features; without it, Socket.IO runs without token verification and `/api/rooms/create` + `/api/rooms/verify-password` return `503`.
`DEBUGRA_ADMIN_TOKEN` is required for `/api/admin/memory-profile` diagnostic endpoints. Send it as either `Authorization: Bearer <token>` or `x-admin-token: <token>`.

### 5. Start development servers

#### Option A: Using NPM

```bash
# Terminal 1 — Frontend
npm run dev

# Terminal 2 — Backend
cd server
npm run dev
```

#### Option B: Using Docker (Recommended for quick setup)

Make sure Docker Desktop is running, then use Docker Compose to spin up both the frontend and backend with hot-reloading:

```bash
docker-compose up --build
```

Frontend runs at `http://localhost:5173`, backend at `http://localhost:3001`.

---

## Deployment

### Frontend — Vercel + Custom Domain

1. Push code to GitHub.
2. Import the repository at [vercel.com](https://vercel.com) — Vite is auto-detected.
3. Add all `VITE_*` environment variables in the Vercel dashboard.
4. Set `VITE_API_URL` to your Cloud Run backend URL.
5. Click **Deploy**.
6. Go to **Settings → Domains** → add `debugra.tech` and `www.debugra.tech`.
7. Add these DNS records at your domain registrar:

| Type    | Name  | Value                |
| ------- | ----- | -------------------- |
| `A`     | `@`   | `76.76.21.21`        |
| `CNAME` | `www` | `cns.vercel-dns.com` |

> Vercel automatically provisions a free SSL certificate once DNS propagates (5 min – 48 hrs).

> **Firebase** → Authentication → Settings → Authorized Domains → add `debugra.tech` and `www.debugra.tech` to prevent sign-in errors on the live domain.

### Backend — Google Cloud Run

```bash
cd server

gcloud run deploy debugra-api \
  --source . \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars "GROQ_API_KEY=your_key,CLIENT_URL=https://your-app.vercel.app,CORS_ORIGINS=https://your-app.vercel.app,CSP_REPORT_URI=/api/security/csp-report"
```

After deploying, update your frontend `.env`:

```env
VITE_API_URL=https://debugra-api-xxxxx-uc.a.run.app
```

---

## Supported Languages

Python, JavaScript, TypeScript, Java, C++, C, C#, Go, Rust, Ruby, PHP, Swift, Perl, Lua, Scala, Haskell, SQLite (SQL), Bash

> **SQL Note:** The execution engine uses SQLite 3.46.1. Statements like `CREATE DATABASE` are not supported — begin directly with `CREATE TABLE`.

---

## Design Principles

- **Aesthetic** — No generic emojis. Geometric symbols (`✦`, `⟡`) and text badges (`PY`, `JS`) maintain a premium developer aesthetic.
- **Accessible & Inclusive** — Perfect 100/100 Lighthouse accessibility score.
- **Separation of Concerns** — All business logic lives in custom hooks, not inside components.
- **Single Source of Truth** — All constants (breakpoints, defaults, enums) in `src/config/constants.js`.
- **Mobile-First** — Bootstrap 5 grid + dedicated `MobileBottomNav` for seamless mobile experience.
- **Centralized API** — All HTTP calls go through a single Axios instance with error interceptors.

---

## Team

Built for **Coders** — Debugra Team

<!-- fix: [FEAT] Add Dedicated Contact Page and Link It in Footer (#822) -->
