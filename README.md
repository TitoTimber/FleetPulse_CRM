# FleetPulse CRM

FleetPulse CRM is a full-stack B2B SaaS CRM and revenue operations platform built with **React 19**, **Tailwind CSS v4**, **Node.js / Express**, **Neon Serverless PostgreSQL**, and **Google Gemini**.

Designed around a ₹5,000/month GPS fleet-tracking SaaS workflow, FleetPulse CRM brings together inbound lead qualification, atomic lead-to-deal conversion, Kanban pipeline management, customer accounts and contacts, polymorphic notes, follow-up tasks, post-sale onboarding projects, time tracking, executive analytics, and Gemini-powered deal intelligence in Indian Rupees (`₹`).

---

## Screenshots

### Executive Dashboard & Gemini Sales Insights
![Executive Dashboard & Gemini Sales Insights](docs/screenshots/dashboard.png)

### Deals Kanban Pipeline & Deal Drawer
![Deals Kanban Pipeline & Deal Drawer](docs/screenshots/pipeline.png)

### Leads Management & Gemini Lead Summary
![Leads Management & Gemini Lead Summary](docs/screenshots/leads.png)

### Onboarding Projects & Time Tracking
![Onboarding Projects & Time Tracking](docs/screenshots/projects.png)

---

## Features by Module

- **Authentication & Workspace Settings:** JWT-based registration and login (`7d` default expiry), profile editing (with email and role locked), password updates (`bcryptjs`), live Gemini configuration status indicator, light/dark theme toggle, and a local-development demo quick-fill option on the sign-in page.
- **Accounts (Companies):** Full CRUD for B2B customer accounts, optional parent-child account hierarchy, column visibility toggles, and a detail drawer displaying linked Contacts, Deals, and Projects.
- **Contacts Directory:** Fast `pg_trgm` search across name, email, and company, tag chip filtering, favorite contact toggling, table/card layout switch, and account linking.
- **Leads & CSV Export:** Four INR KPI summary cards, pipeline stage filter chips, allowlisted multi-column sorting, BANT qualification notes (`budget`, `authority`, `need`, `timeline`), bulk deletion, and formula-safe CSV export (`Value (INR)` in two-decimal rupees).
- **Atomic Lead Conversion:** One-click lead conversion (`POST /api/leads/:id/convert`) inside a PostgreSQL transaction with `FOR UPDATE` row locking that finds or creates the Account and Contact, creates a `Qualified` Deal, links `deal_contacts`, logs the initial `stage_transitions` row, and re-links existing lead notes and tasks while marking the lead converted.
- **Deals Kanban Pipeline:** Five-column drag-and-drop board (`New`, `Qualified`, `Proposal`, `Won`, `Lost`) powered by `@dnd-kit`, persistent column ordering via `PATCH /api/deals/reorder`, full `stage_transitions` audit logging, and stakeholder linking in the deal drawer.
- **Notes:** Masonry card grid with pinning, search, and polymorphic links to Leads, Contacts, and Deals with server-side ownership checks on every linked record.
- **Follow-Up Tasks:** Urgency grouping (`Overdue`, `Due Today`, `Upcoming`, `Completed`), completion progress bar, project milestone flags, server-managed `completed_at` timestamps, and read-time computed `is_overdue` flags (never stored as stale status).
- **Projects & Time Tracking:** Automatic onboarding project creation (`Planning`, 20 budget hours, 30-day target window, and 3 milestone tasks) when a deal moves to `Won` (idempotent per deal), plus project time entries with server-computed `duration_minutes`, `is_billable` tracking, and `hourly_rate_paise_snapshot`.
- **Dashboard & Analytics:** Executive overview (`GET /api/analytics/overview`) with Recharts visualizations for pipeline stage breakdown, 6-month closed-won revenue trend, monthly/annual lead engagement, top open deals, follow-ups, and favorite contacts.
- **Gemini Product Intelligence:**
  - **Lead & Deal Summaries:** Structured 2-3 sentence executive summary, integer risk score (`0-100`), suggested priority, and next best action cached on the record.
  - **AI Email Composer:** Drafts tailored B2B sales outreach emails (`subject` and `body` under 180 words in INR) from lead or deal context, purpose, and tone.
  - **Executive Sales Insights:** Analyzes live pipeline metrics and an optional focus prompt to return a headline, health score (`0-100`), data-backed insights, and prioritized recommendations.

---

## Tech Stack

- **Frontend:** Vite 6, React 19, Tailwind CSS v4, React Router v6, Axios, React Hook Form + Zod, `@dnd-kit/core` + `@dnd-kit/sortable`, Recharts, Sonner, Lucide React.
- **Backend:** Node.js (ESM, Node 20+), Express 4, `pg` (`node-postgres`) parameterized SQL queries, `bcryptjs`, `jsonwebtoken`, `zod`, `helmet`, `cors`, `morgan`, `express-rate-limit`, `@google/genai`.
- **Database:** Neon Serverless PostgreSQL with `pgcrypto` and `pg_trgm` extensions, integer `BIGINT` `*_paise` currency columns, and UTC `TIMESTAMPTZ` timestamps.

---

## Architecture Overview

### Request Flow

1. The React SPA issues API requests through a central Axios client (`frontend/src/lib/api.js`) that attaches the bearer JWT from storage and normalizes auth errors.
2. Express applies `helmet`, `cors` (restricted to `CLIENT_URL`), a `100kb` JSON body limit, `morgan` request logging (omitting payloads/headers), and route-specific rate limiters (`authLimiter`, `aiLimiter`).
3. Protected routes run `protect` (`backend/middleware/auth.middleware.js`) to verify the JWT and attach `req.user`, followed by Zod schema validation (`validate`) where applicable.
4. Controllers delegate to query modules (`backend/db/queries/`) or domain services (`backend/services/`) that execute parameterized SQL against Neon PostgreSQL or call the Google Gemini SDK.
5. Centralized error middleware formats `ApiError` instances and unexpected failures consistently without leaking stack traces in production.

### Multi-Tenant `owner_id` Scoping

Every workspace-owned table includes `owner_id` referencing `users(id)`. All `SELECT`, `UPDATE`, and `DELETE` queries filter by `owner_id = $1` using the authenticated `req.user.id`. Foreign-key links (such as linking a Contact to a Deal, or linking a Note, Task, or Time Entry to a Lead, Contact, Deal, or Project) are verified against `owner_id` before writing, returning `404 Not Found` on any ownership mismatch.

### Transactions

Multi-step writes run inside `withTransaction` (`backend/config/db.js`), which checks out a dedicated pool client and wraps work in `BEGIN` / `COMMIT` / `ROLLBACK`:
- **Lead Conversion (`conversion.service.js`):** Locks the lead row with `FOR UPDATE`, upserts/links Account and Contact, creates the Deal, links `deal_contacts`, inserts `stage_transitions`, re-links Notes and Tasks, and updates conversion metadata atomically.
- **Deal Reordering & Won Onboarding (`deals.sql.js` + `onboarding.service.js`):** Updates stage and `board_order`, writes `stage_transitions`, and idempotently creates the onboarding Project and 3 milestone Tasks when moving to `Won`.
- **Migrations (`migrate.js`):** Applies each pending SQL file and records it in `schema_migrations` atomically.

---

## Database ER Diagram

```mermaid
erDiagram
  users ||--o{ accounts : owns
  users ||--o{ contacts : owns
  users ||--o{ leads : owns
  users ||--o{ deals : owns
  users ||--o{ stage_transitions : owns
  users ||--o{ notes : owns
  users ||--o{ tasks : owns
  users ||--o{ projects : owns
  users ||--o{ time_entries : owns

  accounts ||--o{ accounts : parent_of
  accounts ||--o{ contacts : has
  accounts ||--o{ deals : has
  accounts ||--o{ projects : has

  leads ||--o| accounts : converts_to
  leads ||--o| contacts : converts_to
  leads ||--o| deals : converts_to
  leads ||--o{ notes : linked_to
  leads ||--o{ tasks : linked_to

  contacts ||--o{ deal_contacts : linked_in
  contacts ||--o{ notes : linked_to
  contacts ||--o{ tasks : linked_to

  deals ||--o{ deal_contacts : links
  deals ||--o{ stage_transitions : logs
  deals ||--o| projects : spawns_on_won
  deals ||--o{ notes : linked_to
  deals ||--o{ tasks : linked_to

  projects ||--o{ tasks : contains
  projects ||--o{ time_entries : logs
  tasks ||--o{ time_entries : tracks
```

---

## API Overview

All endpoints except `GET /api/health`, `POST /api/auth/register`, and `POST /api/auth/login` require an `Authorization: Bearer <token>` header.

| Module | Endpoints |
| :--- | :--- |
| **Health & Search** | `GET /api/health`, `GET /api/search?q=...` |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `PUT /api/auth/profile`, `PUT /api/auth/password` |
| **Accounts** | `GET /api/accounts`, `GET /api/accounts/options`, `GET /api/accounts/:id`, `POST /api/accounts`, `PUT /api/accounts/:id`, `DELETE /api/accounts/:id` |
| **Contacts** | `GET /api/contacts`, `GET /api/contacts/:id`, `POST /api/contacts`, `PUT /api/contacts/:id`, `PATCH /api/contacts/:id/favorite`, `DELETE /api/contacts/:id` |
| **Leads** | `GET /api/leads`, `GET /api/leads/export`, `POST /api/leads/bulk-delete`, `POST /api/leads/:id/convert`, `GET /api/leads/:id`, `POST /api/leads`, `PUT /api/leads/:id`, `DELETE /api/leads/:id` |
| **Deals** | `PATCH /api/deals/reorder`, `GET /api/deals`, `GET /api/deals/:id`, `POST /api/deals`, `PUT /api/deals/:id`, `DELETE /api/deals/:id`, `POST /api/deals/:id/contacts`, `DELETE /api/deals/:id/contacts/:contactId` |
| **Notes** | `GET /api/notes`, `GET /api/notes/:id`, `POST /api/notes`, `PUT /api/notes/:id`, `PATCH /api/notes/:id/pin`, `DELETE /api/notes/:id` |
| **Tasks** | `GET /api/tasks`, `GET /api/tasks/:id`, `POST /api/tasks`, `PUT /api/tasks/:id`, `DELETE /api/tasks/:id` |
| **Projects** | `GET /api/projects`, `GET /api/projects/:id`, `POST /api/projects`, `PUT /api/projects/:id`, `DELETE /api/projects/:id` |
| **Time Entries** | `GET /api/time-entries`, `GET /api/time-entries/:id`, `POST /api/time-entries`, `PUT /api/time-entries/:id`, `DELETE /api/time-entries/:id` |
| **Analytics** | `GET /api/analytics/overview` |
| **Gemini AI** | `GET /api/ai/status`, `POST /api/ai/lead-summary`, `POST /api/ai/deal-summary`, `POST /api/ai/generate-email`, `POST /api/ai/sales-insights` |

---

## Security Notes

- **Password Hashing:** `bcryptjs` with a salt cost of `10` on registration, password changes, and local demo seeding.
- **JWT Authentication:** Signed tokens via `jsonwebtoken` with configurable expiration (`JWT_EXPIRES_IN`, default `7d`), verified on every protected request.
- **Owner Scoping & 404 on Mismatch:** Every data query and relationship link checks `owner_id = req.user.id` and returns `404 Not Found` (never `403`) on unauthorized record IDs to avoid cross-tenant enumeration.
- **Parameterized SQL:** All database queries use `node-postgres` `$1, $2, ...` parameter placeholders; user input is never interpolated into SQL strings.
- **Allowlisted Sorting:** Dynamic `ORDER BY` columns resolve strictly through `Object.create(null)` maps checked with `Object.hasOwn`, falling back to safe defaults.
- **CSV Formula Injection Guard:** `GET /api/leads/export` prefixes cell values starting with `=`, `+`, `-`, or `@` with a leading single quote `'`.
- **Rate Limiting:** `express-rate-limit` protects `/api/auth` (configurable via `AUTH_RATE_MAX`, defaulting to `200` in development and `20` in production per 15-minute window) and `/api/ai` (`30` requests per 15-minute window), paired with `app.set('trust proxy', 1)`.
- **HTTP Hardening & CORS:** `helmet` sets secure HTTP headers, `cors` restricts cross-origin access to `CLIENT_URL` with credentials, and production startup fails fast if `CLIENT_URL`, `DATABASE_URL`, or a 32+ character `JWT_SECRET` is missing.
- **AI Prompt Boundaries:** User-entered notes and focus prompts are wrapped in `<user_data>` delimiters and marked as untrusted CRM data in Gemini system instructions. If `GEMINI_API_KEY` or `GEMINI_MODEL` is unset or invalid, AI endpoints return `503` without crashing the API.

---

## Local Setup

### Prerequisites

- **Node.js 20+** and npm
- A **Neon PostgreSQL** database (or local PostgreSQL instance with `pgcrypto` and `pg_trgm` enabled)
- Optional: a **Google AI Studio** API key for Gemini features

### 1. Install Dependencies

Install dependencies across the root workspace, `backend`, and `frontend`:

```bash
npm run install:all
```

### 2. Configure Environment Variables

Copy the example environment files and populate your values:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

#### Backend Variables (`backend/.env`)

| Variable | Example / Default | Description |
| :--- | :--- | :--- |
| `PORT` | `8000` | Express server port |
| `NODE_ENV` | `development` | Runtime mode (`development` or `production`) |
| `CLIENT_URL` | `http://localhost:5173` | Allowed frontend origin for CORS |
| `DATABASE_URL` | `postgresql://...?sslmode=require` | Neon PostgreSQL connection string |
| `JWT_SECRET` | `64-byte hex string` | Secret key for signing JWTs (32+ chars in production) |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `AUTH_RATE_MAX` | `20` | Max `/api/auth` requests per 15 min per IP in production |
| `GEMINI_API_KEY` | `your_google_ai_studio_key` | Optional Gemini API key; AI routes return `503` when unset |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Gemini model ID |
| `ALLOW_DEMO_SEED` | `false` | Must be `true` to permit seeding when `NODE_ENV=production` |

#### Frontend Variables (`frontend/.env`)

| Variable | Example / Default | Description |
| :--- | :--- | :--- |
| `VITE_API_URL` | `http://localhost:8000/api` | Base URL for Axios requests |
| `VITE_SHOW_DEMO_LOGIN` | `false` | Set `true` only to display the demo quick-fill button in production builds |

### 3. Migrate, Seed, and Start

```bash
npm run migrate
npm run seed
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:8000` (`GET /api/health` verifies database connectivity)

> **Local-Development Demo Account Notice**
>
> Running `npm run seed` creates a local demo user (`alex@fleetpulse.io` / `Test@1234`) with sample B2B fleet data. This account is strictly for local development and testing. `backend/db/seed.js` automatically aborts when `NODE_ENV=production` unless `ALLOW_DEMO_SEED=true` is explicitly provided for a dedicated sandbox database.

---

## Available npm Scripts

Run from the repository root:

| Script | Description |
| :--- | :--- |
| `npm run install:all` | Installs dependencies in root, `backend/`, and `frontend/` |
| `npm run dev` | Starts backend (`nodemon`) and frontend (`vite`) concurrently |
| `npm run migrate` | Applies pending SQL migrations from `backend/db/migrations/` |
| `npm run seed` | Idempotently seeds sample data for `alex@fleetpulse.io` |
| `npm run verify:all` | Runs all local API verification scripts sequentially |

Workspace scripts:
- `backend`: `npm --prefix backend run start` (production server), `dev`, `migrate`, `seed`
- `frontend`: `npm --prefix frontend run build` (Vite production bundle), `dev`, `preview`

---

## Project Structure

```text
fleetpulse-crm/
├── package.json
├── README.md
├── backend/
│   ├── server.js
│   ├── package.json
│   ├── .env.example
│   ├── config/
│   │   ├── db.js
│   │   └── env.js
│   ├── controllers/
│   │   ├── account.controller.js
│   │   ├── ai.controller.js
│   │   ├── analytics.controller.js
│   │   ├── auth.controller.js
│   │   ├── contact.controller.js
│   │   ├── deal.controller.js
│   │   ├── lead.controller.js
│   │   ├── note.controller.js
│   │   ├── project.controller.js
│   │   ├── search.controller.js
│   │   ├── task.controller.js
│   │   └── timeEntry.controller.js
│   ├── db/
│   │   ├── migrate.js
│   │   ├── seed.js
│   │   ├── migrations/
│   │   │   └── 001_init.sql
│   │   └── queries/
│   │       ├── accounts.sql.js
│   │       ├── analytics.sql.js
│   │       ├── auth.sql.js
│   │       ├── contacts.sql.js
│   │       ├── deals.sql.js
│   │       ├── leads.sql.js
│   │       ├── notes.sql.js
│   │       ├── projects.sql.js
│   │       ├── search.sql.js
│   │       ├── tasks.sql.js
│   │       └── timeEntries.sql.js
│   ├── middleware/
│   │   ├── auth.middleware.js
│   │   ├── error.middleware.js
│   │   ├── rateLimit.middleware.js
│   │   └── validate.middleware.js
│   ├── routes/
│   │   ├── account.routes.js
│   │   ├── ai.routes.js
│   │   ├── analytics.routes.js
│   │   ├── auth.routes.js
│   │   ├── contact.routes.js
│   │   ├── deal.routes.js
│   │   ├── lead.routes.js
│   │   ├── note.routes.js
│   │   ├── project.routes.js
│   │   ├── search.routes.js
│   │   ├── task.routes.js
│   │   └── timeEntry.routes.js
│   ├── services/
│   │   ├── ai.service.js
│   │   ├── conversion.service.js
│   │   └── onboarding.service.js
│   └── utils/
│       ├── apiError.js
│       ├── asyncHandler.js
│       ├── generateToken.js
│       └── pagination.js
├── frontend/
│   ├── index.html
│   ├── package.json
│   ├── vercel.json
│   ├── vite.config.js
│   ├── .env.example
│   └── src/
│       ├── App.jsx
│       ├── index.css
│       ├── main.jsx
│       ├── components/
│       │   ├── ai/ (AiEmailComposer.jsx, AiSummaryPanel.jsx)
│       │   ├── layout/ (AppLayout.jsx, Navbar.jsx, Sidebar.jsx)
│       │   ├── pipeline/ (DealDrawer.jsx)
│       │   └── ui/ (Badge, Button, ColumnToggle, Drawer, EmptyState, Modal, PaginationBar, Skeleton)
│       ├── context/ (AuthContext.jsx, ThemeContext.jsx)
│       ├── lib/ (api.js, constants.js, format.js, services.js)
│       └── pages/
│           ├── auth/ (AuthPage.jsx)
│           ├── Accounts.jsx
│           ├── Contacts.jsx
│           ├── Dashboard.jsx
│           ├── Leads.jsx
│           ├── Notes.jsx
│           ├── Pipeline.jsx
│           ├── Projects.jsx
│           ├── Settings.jsx
│           └── Tasks.jsx
└── scripts/
    ├── verify-all.mjs
    ├── verify-core.mjs
    ├── verify-dashboard.mjs
    ├── verify-deals-and-ai.mjs
    └── verify-work-management.mjs
```

---

## Deployment Summary (Neon + Render + Vercel)

1. **Neon (Database):**
   - Create a PostgreSQL project and copy the pooled `DATABASE_URL` (`?sslmode=require`).
   - Run `npm run migrate` once against the production `DATABASE_URL` before launching the API.
2. **Render (Backend API):**
   - Create a **Web Service** with **Root Directory** set to `backend`.
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - Set environment variables: `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET` (32+ characters), `JWT_EXPIRES_IN=7d`, `CLIENT_URL` (your Vercel URL without a trailing slash), `AUTH_RATE_MAX=20`, and optionally `GEMINI_API_KEY` and `GEMINI_MODEL`.
3. **Vercel (Frontend SPA):**
   - Import the repository with **Root Directory** set to `frontend` and framework preset **Vite**.
   - **Build Command:** `npm run build` | **Output Directory:** `dist`
   - `frontend/vercel.json` rewrites client-side routes to `/index.html`.
   - Set `VITE_API_URL=https://<your-render-service>.onrender.com/api` and redeploy; ensure `CLIENT_URL` on Render matches the exact Vercel domain.
