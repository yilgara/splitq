# Splitq

Agentic money chat — split bills, track debts, and stay on top of social spending. Conversational UI on top of a Bunq-integrated FastAPI backend.

## Stack

- **Frontend** — Next.js (App Router) + React 19, TypeScript, custom CSS
- **Backend** — FastAPI + SQLModel on SQLite, argon2 password hashing, async lifespan worker for goal/nudge notifications
- **AI** — Anthropic Claude (`claude-sonnet-4-6`) for the conversational chat agent, AWS Transcribe (streaming) for voice intake, AWS Polly for TTS responses
- **Integrations** — Bunq sandbox SDK for IBAN-aware payments, browser Geolocation for proximity-aware splits

## Layout

```
splitq/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI app + lifespan worker
│   │   ├── models.py          # SQLModel tables
│   │   ├── routes/            # auth, splits, debts, friends, goals, bunq, chat, notifications, voice
│   │   └── services/          # bunq client, reminder_worker
│   ├── seed.py                # demo data seed
│   └── pyproject.toml
└── frontend/
    ├── app/                   # routes: /, /signin, /signup, /settings, /chat
    ├── components/            # HomeDashboard, AmbientChat, RequestModal, …
    └── lib/                   # api.ts, auth.ts
```

## Getting started

### Backend

```bash
cd backend
python3.11 -m venv .venv
./.venv/bin/pip install -e .
./.venv/bin/uvicorn app.main:app --port 8000 --reload
```

Optional seed (creates 5 demo users + friends + splits):

```bash
./.venv/bin/python seed.py
```

The default users created by seed all use password `splitq`: `ilgara@splitq.app`, `mo@splitq.app`, `senna@splitq.app`, `alex@splitq.app`, `bob@splitq.app`.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:3000`. Set `NEXT_PUBLIC_API_BASE` if the backend isn't on `http://localhost:8000`.

### Environment

Copy `backend/.env.example` to `backend/.env` and fill in:

- `ANTHROPIC_API_KEY` — Claude API key for `/api/chat`
- `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION` — for voice (Transcribe + Polly)
- Bunq sandbox keys, if exercising real-money flows

## Core features

- **Auth** — email/password signup with argon2 hashes, bearer-token sessions in `localStorage`
- **Splits** — request or send money, per-friend shares, optional category/location/GPS
- **Debts** — open/settled/declined states, settlement via Bunq when both sides linked
- **Friends** — manual contacts; auto-link to other Splitq users by email
- **Bunq** — sandbox account connect, balance + IBAN on dashboard, top-up via SugarDaddy, settle splits over Bunq when possible
- **Notifications** — in-app inbox; backend worker emits goal_warn/goal_over and nudge events (throttled 24h/level)
- **Social-spending goal** — monthly cap on chosen categories, dashboard progress tile, suppresses "for you" suggestions when over budget
- **Ambient chat** — conversational composer with voice overlay, suggestion bubbles, geolocation-aware proximity recs

## API

OpenAPI is exposed at `http://localhost:8000/openapi.json`. High-level groups:

| Prefix             | Purpose                                           |
| ------------------ | ------------------------------------------------- |
| `/api/auth`        | signup, signin, signout, profile, delete account  |
| `/api/users`       | search, public profile                            |
| `/api/friends`     | CRUD + auto-link by email                         |
| `/api/splits`      | create request/send, list, view, delete           |
| `/api/debts`       | list, settle, decline                             |
| `/api/notifications` | list, mark read, dismiss                        |
| `/api/goals`       | get status, set monthly budget + categories       |
| `/api/bunq`        | status, connect-sandbox, topup, disconnect        |
| `/api/chat`        | conversational endpoint                           |
| `/api/voice`       | voice intake                                      |

## Bunq SDK integration

Splitq wraps the official `bunq_sdk` (`backend/app/services/bunq.py`) and stores one API context per user as JSON on `User.bunq_context`. The SDK keeps state thread-local, so the wrapper restores the context before every call.

What you can do once a user connects a Bunq key (sandbox or production):

- **Mint a sandbox identity** — `POST /api/bunq/connect-sandbox` calls `/v1/sandbox-user-person`, generates a fresh API key, registers an `ApiContext`, and saves it to the user.
- **Bring your own key** — `POST /api/bunq/connect` accepts an existing API key (sandbox or production via `BUNQ_ENV`).
- **Read the primary monetary account** — `GET /api/bunq/status` returns IBAN, balance, and currency. The dashboard's "in account" tile and bunq card visual use this directly.
- **Top up sandbox balance** — `POST /api/bunq/topup` issues a SugarDaddy request so demos have spendable funds.
- **Settle splits over Bunq** — when both creditor and debtor have linked keys, `POST /api/debts/{id}/settle` issues a real `Payment` between IBANs (`Pointer` of type EMAIL/IBAN). Otherwise the debt is marked settled in-app only.
- **Real Bunq-app push notifications** — once the user is connected with their own Bunq key, every payment Splitq triggers (settlements, manual sends) shows up as a normal transaction in their **Bunq mobile app**, with the same push notification, transaction feed entry, and receipt that any other Bunq payment would get. No extra wiring on Splitq's side — the SDK fires the actual payment, and Bunq's existing notification pipeline takes over.
- **Disconnect** — `POST /api/bunq/disconnect` wipes `bunq_context` and the dashboard falls back to the €500 demo balance.


## Schema snapshot

See `backend_schema.txt` for the current DDL. Tables: `users`, `sessions`, `friends`, `splits`, `debts`, `notifications`, `chat_messages`, `settings`.

