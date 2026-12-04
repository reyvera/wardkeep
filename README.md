# Wardkeep

_Guard your ground._

A private, self-hostable household-readiness platform. Wardkeep starts with finance—spending, income, debt, savings, bills, and cash flow—and is becoming the calm command center for what a household needs to prepare for next.

**The key difference:** Wardkeep deterministically evaluates whole-household readiness across financial and non-financial domains, explains the evidence and gaps behind each assessment, and identifies the next useful action. Finance is the starting point, not the product boundary.

## Core Principle

AI is never the source of truth. Deterministic math and checks establish household state; AI explains the result. Deterministic systems handle balances, forecasts, debt calculations, budgets, and readiness evaluation. AI is a foundational support feature: it explains, categorizes, summarizes, detects patterns, and presents already-supported actions.

Financial-health scoring, proactive financial checks, forecasting, and AI-generated financial explanations are foundational capabilities rather than Wardkeep’s primary differentiation. Wardkeep differentiates through deterministic, auditable whole-household readiness, explicit data coverage, traceable recommendations, and self-hosted/local intelligence.

## Tech Stack

- **Frontend:** Next.js 14 / React 18 / TypeScript / Tailwind CSS (PWA with standalone output)
- **Backend:** NestJS 10 / TypeScript / Prisma 5 ORM / SWC (build)
- **Database:** PostgreSQL 16 (production) / 15 (dev compose) — NUMERIC(19,4) for currency
- **Cache/Queue:** Redis 7 / BullMQ
- **AI:** Ollama (local LLM) + optional OpenAI/Anthropic cloud APIs
- **Bank Sync:** SimpleFIN (auto-import transactions from linked bank accounts)
- **Deployment:** Docker Compose with pre-built images on GHCR
- **Monorepo:** Turborepo + pnpm 8.15.9 workspaces
- **CI/CD:** GitHub Actions (build + test on PR, multi-arch publish on tag)

## Architecture

```
apps/
├── web/          # Next.js PWA (standalone output for Docker)
├── api/          # NestJS REST API (SWC build, ts-node --swc for dev)
└── worker/       # BullMQ consumer (background jobs)

packages/
├── shared/           # Types, validation schemas, constants (CommonJS)
├── finance-engine/   # Pure deterministic math (no I/O, no side effects)
├── ai-engine/        # AI provider abstraction (Ollama, OpenAI, Anthropic)
└── importers/        # File parsers (CSV, OFX, QFX)
```

## Features

- **Bank connections** — Auto-import transactions via SimpleFIN (supports most US banks)
- **Manual accounts** — Checking, savings, credit cards, loans, cash
- **Transaction management** — Search, filter, duplicate detection
- **CSV/OFX/QFX import** — Column mapping and preview before commit
- **Category management** — Sub-categories, merge, auto-categorization
- **Monthly budgets** — Set allocations per category with progress tracking
- **Rules engine** — Automatic categorization based on merchant, amount, description
- **AI chat assistant** — Natural-language finance questions (OpenAI, Anthropic, or local Ollama)
- **AI transaction categorization** — Auto-categorize new transactions
- **Debt payoff calculator** — Snowball, avalanche, custom strategies with what-if mode
- **Cash-flow forecast** — 90-day projections based on recurring transactions and saved one-time future bills or deposits
- **Readiness foundations** — Deterministic Protection, Provision, Prosperity, and Peace signals with score history and explicit data coverage
- **Readiness comparisons** — Temporarily vary or remove an already-evaluated factor to see a deterministic before/after comparison, without saving a scenario or forecasting an outcome
- **Encrypted backups and recovery** — Manual AES-256-GCM backups with a user passphrase, optional scheduled deployment-local backups, paired off-site encrypted copies, and in-app restore controls
- **Progressive Web App** — Installable app. Viewing private records and saving changes require a connection
- **Docker Compose** — Single-command self-hosted deployment with pre-built images

## Screenshots

> Browse the full [desktop and mobile screenshot gallery](https://reyvera.github.io/wardkeep/screenshots/) on GitHub Pages. These highlights show the core experience.

**Dashboard** — A household-readiness command center: readiness coverage, explainable pillars, concrete areas needing attention, and recommended next steps. The accompanying Financial Overview shows net worth, accounts, budgets, and actual spending pace.

![Dashboard](docs/screenshots/desktop/dashboard.png)

**Transactions** — Search, filter by category/date/account, and bulk-manage transactions.

![Transactions](docs/screenshots/desktop/transactions.png)

**Budget** — Monthly allocations per category with progress bars and overspend alerts.

![Budget](docs/screenshots/desktop/budget.png)

**AI Chat** — Ask natural-language questions about your finances. Runs locally or via cloud APIs.

![AI Chat](docs/screenshots/desktop/chat.png)

**Debt Payoff** — Snowball, avalanche, consolidation, and velocity banking calculators with month-by-month schedules.

![Debt Payoff](docs/screenshots/desktop/debt.png)

**Mobile** — Fully responsive PWA. Installable on any device.

![Mobile Dashboard](docs/screenshots/mobile/dashboard.png)

<details>
<summary>Regenerating screenshots</summary>

Screenshots are auto-captured with Playwright against the demo user's data. To refresh after UI changes:

```bash
# Prerequisites: dev servers running, demo user seeded
npx playwright install chromium   # one-time
pnpm screenshots
```

Output: `docs/screenshots/{desktop,mobile}/*.png`
</details>

## AI Privacy Modes

Configure in Settings (http://localhost:3000/settings):

| Mode   | Behavior                                                                        |
| ------ | ------------------------------------------------------------------------------- |
| LOCAL  | All AI via Ollama. Zero external network calls. Requires 8GB+ RAM.              |
| HYBRID | Sensitive data stays local. General queries can use cloud.                      |
| CLOUD  | All AI via OpenAI/Anthropic. Requires API key. Fast, no local resources needed. |

## Bank Connections (SimpleFIN)

The app supports auto-importing transactions from real bank accounts via [SimpleFIN](https://simplefin.org):

1. Create an account at [SimpleFIN Bridge](https://beta-bridge.simplefin.org)
2. Connect your bank(s) through their dashboard
3. Generate a setup token (Base64 claim token) or get your access URL
4. In the app: go to **Bank Connections** → **Add Connection** → paste the token/URL
5. Accounts are auto-created and linked. Hit **Sync** to pull transactions.

**For testing:** use the demo access URL `https://demo:demo@beta-bridge.simplefin.org/simplefin`

Bank-linked accounts display the balance reported by your bank directly. Manual accounts compute balance from initial balance + transactions.

## Getting Started

### Prerequisites

- **Node.js v22+** (use nvm: `nvm install 22 && nvm use 22`)
- **Docker & Docker Compose v2** (for Postgres, Redis, and production deployment)
- **pnpm 8.15.9** (managed via corepack — auto-installed from `packageManager` field)

### Development Setup

```bash
# 1. Use Node 22 (required by pnpm version)
export NVM_DIR="$HOME/.nvm" && source "$NVM_DIR/nvm.sh" && nvm use 22

# 2. Install dependencies
pnpm install

# 3. Start infrastructure (Postgres 15 + Redis)
docker compose up -d postgres redis

# 4. Set up database (first time only)
npx prisma migrate deploy
npx prisma generate
pnpm db:seed

# 5. Start the API (terminal 1) — uses ts-node with SWC for fast startup
cd apps/api
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/wardkeep?schema=public" \
REDIS_HOST=localhost REDIS_PORT=6379 PORT=4000 SESSION_TIMEOUT=30 \
ENCRYPTION_KEY=dev-testing-key AI_PRIVACY_MODE=LOCAL \
OLLAMA_URL=http://localhost:11434 \
npx ts-node --swc --project tsconfig.json src/main.ts

# 6. Start the Web frontend (terminal 2)
cd apps/web
pnpm dev

# 7. Start the background worker (terminal 3)
cd apps/worker
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/wardkeep?schema=public" \
REDIS_HOST=localhost REDIS_PORT=6379 ENCRYPTION_KEY=dev-testing-key \
INTERNAL_API_URL=http://localhost:4000/api \
pnpm dev
```

The worker records one deterministic daily Advisor Brief per household after
readiness snapshots. It defaults to 03:15 UTC; set `WARDKEEP_DAILY_BRIEF_CRON`
to a five-field UTC cron expression and restart the worker to change that time.

### Demo User

To seed a demo user with 6 months of sample data:

```bash
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/wardkeep?schema=public" \
npx tsx prisma/seed-demo.ts
```

Login: `demo@wardkeep.app` / `DemoPassword123`

The demo includes three insurance policies, including an auto policy renewing soon, so the **Policies** page and Protection renewal signal can be verified immediately.

### URLs

- **Web UI:** http://localhost:3000 (redirects to /login if unauthenticated)
- **API:** http://localhost:4000
- **API Health:** http://localhost:4000/api/health — returns a non-2xx response when PostgreSQL is unavailable

### First-Time App Setup

1. Open http://localhost:3000 → you'll land on the **login page**
2. Click **Create account** to register
3. Go to **Bank Connections** to link your bank via SimpleFIN, OR
4. Go to **Accounts** to manually create accounts
5. Go to **Settings** to configure AI (set CLOUD mode + OpenAI key for easiest setup)
6. Use **Chat** to ask questions about your finances
7. Go to **Budget** to set monthly category allocations

### Pairing an Off-Site Backup Destination

Paired destinations store opaque encrypted backup archives; they cannot read household data or a manual backup's recovery passphrase. Each deployment must be reachable over public HTTPS, and the deployment that sends copies needs `WARDKEEP_PUBLIC_URL` configured.

1. On the destination deployment, open **Settings** → **Backup & Recovery** → **Off-site destinations** and create a pairing offer.
2. Transfer the offer ID and pairing secret to the source deployment through a secure channel.
3. On the source deployment, open the same Settings section, enter the destination's public URL and the offer details, then choose **Pair destination**.
4. Create a manual backup and choose **Send latest** for the paired destination.
5. To recover a copy, choose **Browse copies** for that destination, select a
   backup, and enter the manual backup passphrase. Automatic backups can be
   restored only by their original deployment.
6. For ongoing off-site protection, select an automatic-copy cadence on the
   paired destination. Wardkeep creates a source-tied encrypted backup for
   each scheduled copy.

Stopping a destination prevents future transfers but deliberately leaves any previously stored encrypted copies in place.

### Running Tests

```bash
# Run all tests across the monorepo
pnpm turbo test

# Run a specific package's tests
cd packages/finance-engine && pnpm test
cd packages/importers && pnpm test
cd packages/ai-engine && pnpm test
```

## Self-Hosted Deployment (Production)

### One-liner install (recommended)

```bash
curl -fsSL https://raw.githubusercontent.com/reyvera/wardkeep/v2.2.0/install.sh | bash
```

This downloads the compose file and recovery drill from the matching immutable Git release, generates secure credentials, pins the pre-built images to that release, and starts the app. To install another released version, set `WARDKEEP_VERSION=2.2.1` before running the installer.

Run read-only deployment diagnostics at any time:

```bash
./scripts/wardkeep-doctor.sh
```

It checks Compose configuration, required services, explicit image tagging, production secret settings, and the API health route. It does not change data or containers.

### Manual install (from pre-built images)

```bash
# Create a directory and download the compose file
mkdir ~/wardkeep && cd ~/wardkeep
curl -fsSL https://raw.githubusercontent.com/reyvera/wardkeep/v2.2.0/docker-compose.prod.yml -o docker-compose.yml
mkdir -p scripts
curl -fsSL https://raw.githubusercontent.com/reyvera/wardkeep/v2.2.0/scripts/verify-postgres-recovery.sh \
  -o scripts/verify-postgres-recovery.sh
chmod 700 scripts/verify-postgres-recovery.sh

# Create .env with your encryption key
echo "ENCRYPTION_KEY=$(openssl rand -hex 32)" > .env
echo "POSTGRES_PASSWORD=$(openssl rand -hex 16)" >> .env
echo "WARDKEEP_IMAGE_TAG=2.2.0" >> .env

# Pull and start
docker compose pull
docker compose up -d
```

### Build from source

```bash
# Clone and configure
git clone https://github.com/reyvera/wardkeep.git && cd wardkeep
cp .env.example .env
# Edit .env — set ENCRYPTION_KEY to a secure random value (openssl rand -hex 32)

# Build and start the core household stack
docker compose up -d --build

# App available at http://localhost:3000
# API health check at http://localhost:3000/api/health
```

### Updating

```bash
# Pre-built images
cd ~/wardkeep
# First run the recovery drill, then choose an explicit released version.
./scripts/verify-postgres-recovery.sh
WARDKEEP_VERSION=2.2.1
curl -fsSL "https://raw.githubusercontent.com/reyvera/wardkeep/v${WARDKEEP_VERSION}/docker-compose.prod.yml" -o docker-compose.yml
curl -fsSL "https://raw.githubusercontent.com/reyvera/wardkeep/v${WARDKEEP_VERSION}/scripts/verify-postgres-recovery.sh" -o scripts/verify-postgres-recovery.sh
chmod 700 scripts/verify-postgres-recovery.sh
grep -q '^WARDKEEP_IMAGE_TAG=' .env \
  && sed -i.bak "s/^WARDKEEP_IMAGE_TAG=.*/WARDKEEP_IMAGE_TAG=${WARDKEEP_VERSION}/" .env \
  || echo "WARDKEEP_IMAGE_TAG=${WARDKEEP_VERSION}" >> .env
docker compose pull && docker compose up -d

# From source
cd wardkeep && git pull && docker compose up -d --build
```

### Local AI setup (optional, requires 8GB+ RAM)

```bash
# Start the optional local AI service (works for source and production Compose)
docker compose --profile ai up -d

# Pull a model
docker compose exec ollama ollama pull llama3:8b

# Set AI_PRIVACY_MODE=LOCAL in .env, then restart
docker compose restart api worker
```

### Dockge / Portainer Setup

If you use a Docker management UI like Dockge, create a stack with the contents of `docker-compose.prod.yml` and add a `.env` file with `ENCRYPTION_KEY` and `POSTGRES_PASSWORD`. The images are public on GHCR — no auth required to pull.

## Environment Variables

| Variable                     | Default                                                | Description                                                                                                                             |
| ---------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `ENCRYPTION_KEY`             | _(required)_                                           | AES-256 key for encrypting API keys and bank tokens. Generate with `openssl rand -hex 32`. App refuses to start with placeholder value. |
| `POSTGRES_PASSWORD`          | _(required)_                                           | PostgreSQL password. Generate a unique value; production Compose refuses to start without it.                                           |
| `DATABASE_URL`               | postgresql://postgres:postgres@localhost:5432/wardkeep | PostgreSQL connection string (auto-constructed in Docker)                                                                               |
| `REDIS_HOST`                 | localhost (redis in Docker)                            | Redis hostname                                                                                                                          |
| `REDIS_PORT`                 | 6379                                                   | Redis port                                                                                                                              |
| `CORS_ORIGINS`               | localhost and 127.0.0.1 port 3000                      | Comma-separated browser origins allowed to call the API; set this to the public web domain.                                             |
| `WARDKEEP_PUBLIC_URL`        | _(unset)_                                              | Required only to initiate remote-backup pairing. Public HTTPS origin for this deployment; no path, credentials, query, or fragment.     |
| `WARDKEEP_REMOTE_BACKUP_DIR` | /data/remote-backups                                   | Durable directory for opaque remote-backup blobs. Compose overrides it to a path inside the persistent backups volume.                  |
| `AI_PRIVACY_MODE`            | LOCAL                                                  | AI routing: LOCAL, HYBRID, or CLOUD. LOCAL in Docker requires the optional `ai` profile.                                                |
| `OLLAMA_URL`                 | http://localhost:11434                                 | Ollama endpoint for local AI                                                                                                            |
| `WARDKEEP_BACKUP_DIR`        | /data/backups                                          | Durable directory for AES-256-GCM encrypted household backups. Docker Compose mounts the persistent `backups` volume here.              |
| `SESSION_TIMEOUT`            | 30                                                     | Session inactivity timeout in minutes                                                                                                   |
| `PORT`                       | 4000                                                   | API server port                                                                                                                         |
| `WEB_PORT`                   | 3000                                                   | Host port for web UI (prod compose)                                                                                                     |
| `WARDKEEP_IMAGE_TAG`         | release-specific (for example `2.2.0`)                 | Exact GHCR image version used by production Compose. Change deliberately during an upgrade; never use a branch name as a release tag.   |
| `DEMO_MODE`                  | false                                                  | Set to `true` to bypass ENCRYPTION_KEY safety check                                                                                     |

### Minimum Hardware Requirements

- **Without local AI:** 2 GB RAM, 2 CPU cores, 10 GB storage
- **With local AI (Ollama):** 8 GB RAM, 4 CPU cores, 20 GB storage (model downloads)

## Key Technical Notes

### Development

- **API dev server:** Uses `ts-node --swc` (not tsx/esbuild) because NestJS requires `emitDecoratorMetadata` for dependency injection. SWC handles decorator compilation without full type-checking.
- **API production build:** Uses `@swc/cli` (`swc src -d dist`) — skips type checking for fast builds. Type checking available separately via `tsc --noEmit`.
- **Package builds:** All packages emit CommonJS (`module: "CommonJS"` in tsconfigs). Package tsconfigs override base paths with `"paths": {}` so they resolve `@wardkeep/*` from node_modules (compiled dist), not source.
- **Database credentials:** Dev compose uses `postgres:postgres`. Production compose uses env vars.
- **Auth:** Token stored in both localStorage (for API calls) and a cookie (for Next.js SSR middleware). Middleware redirects unauthenticated users to `/login`.
- **Balance display:** Bank-linked accounts show balance from SimpleFIN. Manual accounts compute from `initialBalance + sum(credits) - sum(debits)`.

### Docker Deployment

- **pnpm workspace symlinks:** Docker `COPY` doesn't preserve symlinks the way pnpm expects. The API and worker Dockerfiles copy the entire workspace structure from the builder, then remove source files. This preserves the `node_modules/@wardkeep/*` → `packages/*/` symlink chain.
- **NODE_PATH:** Required for pnpm's hoisted dependency resolution. Set to `/app/node_modules/.pnpm/node_modules:/app/apps/{app}/node_modules` so Node can find both hoisted transitive deps (like `express`, `reflect-metadata`) and workspace packages (like `@wardkeep/shared`).
- **Next.js standalone in monorepos:** The standalone output places `server.js` at `apps/web/server.js` (not the root), with static files and public assets relative to that path. The web Dockerfile accounts for this.
- **Worker entry point:** Due to the worker tsconfig's `paths` referencing workspace packages, `tsc` outputs with the full directory structure: `apps/worker/dist/apps/worker/src/main.js`.
- **Prisma in Docker:** Requires `openssl` package in Alpine images. The entrypoint runs only checked-in `prisma migrate deploy` migrations. It never runs `db push`, never accepts data loss, and refuses to start if a migration fails.
- **Postgres version:** Dev compose uses postgres:15-alpine. Prod compose uses postgres:16-alpine. Existing data volumes initialized with one version are NOT compatible with the other — you'll see "database files are incompatible" if mismatched.
- **ENCRYPTION_KEY safety:** The API entrypoint refuses to start if `ENCRYPTION_KEY=change-me-in-production` (unless `DEMO_MODE=true`).
- **Image updates:** Use immutable release tags in production. `:develop` is for a disposable staging copy, not the live household database. Pull explicitly with `docker compose pull`; do not remove images as part of a normal update.

### Safe database upgrades and development-image testing

Every released and development image uses the same forward-only Prisma migration contract:

1. Back up the database before changing an image tag.
2. Start the new API image. It runs `prisma migrate deploy`, which only applies checked-in forward migrations.
3. If you later return to an older image, it does **not** delete newer columns or data. The older application simply runs against the compatible superset schema. Upgrade again to return to the newer version.

Before an upgrade, run a recovery drill against the running Compose database:

```bash
# Creates a portable archive under ./backups, verifies it, restores it only to
# a disposable timestamped database, checks its schema, then removes that DB.
pnpm recovery:drill
```

The archive is unencrypted PostgreSQL data; protect it as household data and
retain or delete it under your backup policy. Set `WARDKEEP_COMPOSE_FILE` when
using a non-default Compose file, such as `docker-compose.prod.yml`.

For an application-specific recovery check, set `WARDKEEP_RECOVERY_PROBE_SQL`
to a read-only query that must succeed against the restored disposable
database. This is particularly useful after a migration that changes a
critical record shape; the value is passed as a database argument rather than
evaluated by the shell.

Wardkeep will never automatically synchronize a non-empty database with `db push` or seed demo data. This protects real households, but databases created by older development builds may not have Prisma migration history. For that one-time case:

```bash
# From the Wardkeep revision that last wrote this database, after taking a backup.
# Local Compose database:
pnpm db:baseline:local
# Another database: set its DATABASE_URL explicitly before using db:baseline.
```

`db:baseline` is read-only until it confirms the live database exactly matches that revision's Prisma schema. Only then does it record the checked-in migrations; it never runs schema SQL or changes household data. If it reports a difference, stop: use the older Wardkeep revision that matches the database, baseline there, and then upgrade normally.

For a containerized one-time baseline, set `WARDKEEP_BASELINE_EXISTING_DATABASE=true` on the **API only**, deploy it once, confirm it starts, then remove the variable. Do this only after a backup. The image uses the same strict schema check and exits without changes when it cannot prove the database matches.

## Roadmap

✅ = shipped · 🟡 = foundation shipped / expanding · 📋 = planned

| Feature                                                                                                                       | Status |
| ----------------------------------------------------------------------------------------------------------------------------- | ------ |
| Bank auto-import (SimpleFIN)                                                                                                  | ✅     |
| AI chat assistant (OpenAI/Anthropic/Ollama)                                                                                   | ✅     |
| Household readiness dashboard with coverage, pillar signals, recommendations, 365-day history, and daily snapshots            | 🟡     |
| Financial overview with actual cumulative spending pace and month-end budget projection                                       | ✅     |
| Monthly budgets with category progress                                                                                        | ✅     |
| Transaction categorization (manual + AI)                                                                                      | ✅     |
| Transfer detection & filtering                                                                                                | ✅     |
| Debt payoff calculator                                                                                                        | ✅     |
| Cash-flow 90-day forecast                                                                                                     | ✅     |
| Encrypted backups                                                                                                             | ✅     |
| Installable PWA                                                                                                         | ✅     |
| Docker self-hosted deployment                                                                                                 | ✅     |
| Pre-built images on GHCR                                                                                                      | ✅     |
| CI/CD pipeline                                                                                                                | ✅     |
| Readiness Engine (household decision engine)                                                                                  | 🟡     |
| Composite Protection (insurance records and renewal awareness shipped; adequacy, income resilience, estate, obligations next) | 🟡     |
| Household transition and trusted-access workspace (survivor walkthrough, owner-approved handoff, and Wardkeep-only lead)      | 🟡     |
| Capability SDK (registered first-party capability foundation; third-party installation remains planned)                       | 🟡     |
| Coming Up timeline, change feed, and Morning Brief / Advisor                                                                  | 🟡     |
| Readiness scenarios and recommendation impact previews                                                                        | 🟡     |
| Multi-currency support                                                                                                        | 📋     |

Full task breakdown: [`.kiro/specs/ai-personal-finance-app/tasks.md`](.kiro/specs/ai-personal-finance-app/tasks.md)

## Product Direction

Wardkeep is not trying to be another ledger or budget dashboard. Finance is the evidence layer for a household-readiness system:

`observations → explainable signals → readiness + coverage → prioritized actions → plans → measured improvement`

The current release has a robust finance foundation and the first readiness implementation. It intentionally does **not** claim that a score is comprehensive when the required information is absent. Protection currently measures graduated liquid-reserve resilience using a filtered ordinary-expense burn rate. Matching household credit-card payment pairs are excluded so one payment is not counted as new spending twice, and a household can explicitly mark a one-time debit to exclude it from recurring burn-rate estimates; limited insurance-record renewal and deductible-to-reserve checks are also included. Insurance adequacy, estate, health, dependents, income interruption, and other protection dimensions remain planned capabilities rather than implied coverage.

## Releases

Wardkeep uses one workspace version. Before creating a release tag, run:

```bash
pnpm release:check
```

Create a matching `vX.Y.Z` tag only from the tested release commit. The image workflow rejects a version tag that does not match the root and workspace package versions. A manually dispatched non-version tag such as `latest` remains supported for operational image rebuilds.

After CI succeeds on `develop`, Wardkeep publishes development images tagged `develop` and `develop-<commit-sha>`. Use those for test deployments. Reserve final `vX.Y.Z` tags for immutable releases; use a matching prerelease package version and tag (for example `2.2.0-rc.1` / `v2.2.0-rc.1`) when a release candidate needs its own image.

See [the readiness specification](docs/readiness-engine.md) for the scoring contract and current limits, and [the implementation plan](.kiro/specs/ai-personal-finance-app/tasks.md) for the sequenced work.

## License

Copyright (C) 2026 Reymundo A Vera

This project is licensed under the [GNU Affero General Public License v3.0](LICENSE) (AGPL-3.0).
