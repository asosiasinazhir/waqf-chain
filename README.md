# 🟢 WAQF CHAIN

**Immutable ledger + Public dashboard for Nazhir transparency.**

WAQF CHAIN is an open-source, self-hosted solution designed to provide absolute transparency for waqf (Islamic endowment) management. Initiated by [Asosiasi Nazhir Indonesia (ANI)](https://ani.id), it empowers Nazhirs worldwide to build trust through verifiable, tamper-proof reporting.

---

## 🚀 Features

-   **🔗 Immutable Ledger:** SHA-256 chained data structure ensuring record integrity.
-   **📊 Public Dashboard:** Real-time transparency for donors and stakeholders.
-   **🛠 CLI-First Workflow:** Powerful terminal tools for recording and verifying transactions.
-   **🏢 Multi-Program Support:** Manage various waqf categories (Productive, Education, Masjid, etc.).
-   **📦 Zero Vendor Lock-in:** Completely open-source (AGPL-3.0) and self-hostable.

## 🏗 Tech Stack

-   **Monorepo:** [PNPM Workspaces](https://pnpm.io/workspaces)
-   **Core:** TypeScript, SHA-256, Merkle Trees
-   **Backend:** [Hono.js](https://hono.dev/) (Fast, lightweight API)
-   **Frontend:** [Next.js 14](https://nextjs.org/) + [Tailwind CSS](https://tailwindcss.com/) + [shadcn/ui](https://ui.shadcn.com/)
-   **Database:** [PostgreSQL](https://www.postgresql.org/) + [Prisma ORM](https://www.prisma.io/)
-   **CLI:** [Commander.js](https://github.com/tj/commander.js) + [Clack](https://github.com/natemoo-re/clack)

## 🚦 Quick Start

### 1. Clone & Setup
```bash
git clone https://github.com/ridloabelian/waqf-chain.git
cd waqf-chain
pnpm install
```

### 2. Infrastructure
Spin up the database using Docker:
```bash
docker compose up -d
```

### 3. Initialize & Run
```bash
# Setup your Nazhir configuration
pnpm --filter @waqf/cli run dev init

# Start the API
pnpm --filter @waqf/api dev

# Start the Dashboard
pnpm --filter @waqf/dashboard dev
```

## 🛠 CLI Usage

The `waqf` CLI is the heart of the system for Nazhirs:

-   `waqf init`: Configure your organization.
-   `waqf record`: Add a new transaction (Income/Expense) to the ledger.
-   `waqf verify`: Audit the entire chain for any tampering.

## 📄 License

Distributed under the **AGPL-3.0 License**. See `LICENSE` for more information. All improvements must remain open-source to benefit the global Ummah.

---
Built with 💚 for the global Nazhir community.
