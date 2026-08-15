# waqf-chain

> Immutable ledger & public dashboard for transparent waqf (Islamic endowment) reporting — every rupiah entrusted to a nazhir becomes auditable by anyone, forever.

**Stack:** TypeScript · Next.js 14 · Hono · PostgreSQL · Prisma · Redis · Docker · pnpm monorepo

## Why this exists

Indonesian waqf institutions manage billions in public trust, yet most reporting is opaque annual PDFs. waqf-chain turns every transaction into a hash-chained, tamper-evident ledger entry surfaced through a public dashboard — donors verify fund flows without taking the nazhir's word for it. Built for the BWI Smart Nazhir Ecosystem.

## Monorepo layout

| App / Package | Role |
| --- | --- |
| `apps/api` | Hono REST API (port 3001) — Prisma PostgreSQL + Redis |
| `apps/dashboard` | Next.js 14 public transparency dashboard (port 3000) |
| `apps/cli` | Node.js ops CLI for nazhir staff |
| `packages/prisma` | Schema + client (`@waqf/prisma`) |
| `packages/config` | Shared env loader (`@waqf/config`) |

## Quickstart (dev)

```bash
pnpm install
cp .env.example .env
docker compose up -d            # postgres + redis
pnpm db:migrate
pnpm dev                        # api (3001) + dashboard (3000)
```

## Production (VPS / GCP)

- `docker-compose.prod.yml` — API + dashboard + Postgres + Redis.
- `deploy/nginx.conf` — reverse proxy `api.waqf-chain.online` / `app.waqf-chain.online`.
- GitHub Actions (`.github/workflows/deploy.yml`) — build & push to GHCR, deploy via SSH.

Required GitHub secrets: `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_SSH_PORT`, `DATABASE_URL`, `REDIS_URL`, `NEXT_PUBLIC_API_URL`.

## Status

Alpha — ledger schema, API, dashboard, and deploy pipeline in place. Roadmap: public verification API, multi-nazhir tenancy, BWI report export.
