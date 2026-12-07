# waqf-chain

> Immutable ledger & public transparency portal for nazhir accountability — turning every rupiah of waqf into a SHA-256 hash-chained, Ed25519-signed, and PSAK 112–compliant record verifiable directly in the donor's browser.

**Stack:** TypeScript · Next.js 14 · Tailwind CSS · Hono · PostgreSQL · Prisma · Merkle Trees · Ed25519 · pnpm monorepo

## Why this exists

Indonesian waqf institutions manage billions in public trust, yet most reporting relies on opaque annual PDFs. **waqf-chain** records every wakaf transaction into a tamper-evident ledger and enforces **Asosiasi Nazhir Indonesia (ANI)** / **PSAK 112** & **UU No. 41/2004** safeguards at write time:

1. **Anti-Unidentified Deposit:** Principal waqf deposits (`WAKAF_ABADI` / `WAKAF_TEMPORER`) require wakif `ikrar` metadata (`wakifName`, `akadType`, `declaredAt`, `aiwNumber`).
2. **100% Principal Integrity (MDR Subsidy):** Validates `mdrIntegrity` so payment gateway fees are covered from `INFAK_TALANGAN` / `OPERASIONAL_NAZHIR` and never erode waqf principal.
3. **Sub-Ledger Hash Batching:** Supports daily `BATCH_SETTLEMENT` reconciliation anchored to a deterministic `subLedgerMerkleRoot`.
4. **Strict Akad Isolation & 10% Nazhir Cap:** Blocks `EXPENSE` entries from touching principal accounts and monitors the <= 10% nazhir operational fee ceiling against realized yield.

## Monorepo layout

| App / Package | Role |
| --- | --- |
| `packages/core` | Canonical JSON hashing (`SHA-256`), chain verification, sorted-pair Merkle trees & proofs, Ed25519 signing, ANI/PSAK 112 compliance rules (`@waqf/core`) |
| `packages/config` | Zod-validated runtime configuration & secret redaction (`@waqf/config`) |
| `packages/prisma` | PostgreSQL schema, migrations, typed client, and idempotent ANI demo seed (`@waqf/prisma`) |
| `packages/anchor` | Merkle root anchoring providers (`FILE`, `GITHUB`, `POLYGON` verification/calldata) (`@waqf/anchor`) |
| `packages/lpj` | BWI & PSAK 112 accountability report generator with JSON, Markdown, and formula-safe CSV formatters (`@waqf/lpj`) |
| `apps/api` | Hono Node REST API (port `3001`) with API-key write protection, compliance validation, Merkle verification, anchoring, and LPJ export (`@waqf/api`) |
| `apps/dashboard` | Next.js 14 public transparency portal (port `3000`) featuring an in-browser Web Crypto SHA-256 & Merkle Proof verifier (`@waqf/dashboard`) |
| `apps/cli` | Commander + Clack CLI for nazhir operations (`init`, `program`, `asset`, `record`, `verify`, `anchor`, `lpj`, `status`) (`@waqf/cli`) |

## Quickstart (development)

```bash
pnpm install
cp .env.example .env
docker compose up -d            # PostgreSQL 16 + MinIO
pnpm db:generate
pnpm db:deploy                  # apply Prisma migrations
pnpm db:seed                    # optional: seed ANI demo programs, assets, blocks & anchor
pnpm dev                        # start API (3001) + Dashboard (3000)
```

## Key API Endpoints

- `GET /health` — Service & database health check
- `GET /api/v1/dashboard/stats` — Chain validity, Merkle root, PSAK 112 KPIs, and program totals
- `GET /api/v1/blocks` & `POST /api/v1/blocks` — Paginated ledger feed & compliance-checked block append
- `GET /api/v1/blocks/:hash/verify` & `GET /api/v1/blocks/:hash/proof` — Cryptographic & Merkle inclusion proof
- `GET /api/v1/verify/chain` & `POST /api/v1/verify/proof` — Full chain verification & stateless Merkle proof check
- `GET/POST/PATCH /api/v1/programs` & `/api/v1/assets` — Program & waqf asset registry
- `GET/POST /api/v1/anchors` — External Merkle root anchor history & creation
- `GET /api/v1/reports/lpj?from=YYYY-MM-DD&to=YYYY-MM-DD&format=json|markdown|csv` — BWI / PSAK 112 LPJ export

## CLI Commands

```bash
pnpm cli -- init --org "Lembaga Wakaf Amanah" --slug "wakaf-amanah" --generate-keys
pnpm cli -- program create --name "Wakaf Agro" --slug "wakaf-agro"
pnpm cli -- record --program wakaf-agro --type INCOME --fund-account WAKAF_ABADI --amount 10000000 --wakif "H. Ahmad" --aiw "AIW-01"
pnpm cli -- verify
pnpm cli -- anchor --provider file
pnpm cli -- lpj --format markdown --out ./lpj-2026.md
pnpm cli -- status
```

## Verification & Testing

```bash
pnpm build
pnpm lint
pnpm test
```

## License

MIT — see [LICENSE](./LICENSE).
