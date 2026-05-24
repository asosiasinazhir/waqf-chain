# WAQF CHAIN

> Immutable ledger + public dashboard for nazhir transparency.  
> Open source. Self-hosted. Zero vendor lock-in.  
> Initiated by [Asosiasi Nazhir Indonesia](https://ani.id) — free for all nazhir worldwide.

## Stack
- **Core:** TypeScript + SHA-256 chained ledger + PostgreSQL
- **API:** Hono.js (REST)
- **Dashboard:** Next.js 14 + shadcn/ui
- **CLI:** Commander.js (terminal-native)
- **Deploy:** Docker Compose on VPS

## Quick Start
```bash
git clone https://github.com/ridloabelian/waqf-chain.git
cd waqf-chain
docker compose up -d
pnpm install
pnpm --filter @waqf/cli dev
```

## License
AGPL-3.0 — free to use, modify, and distribute. All improvements must remain open.
