# ConfiDrop

Confidential token distribution on the **Zama Protocol** — built for the **TokenOps SDK bounty**. Uses `@tokenops/sdk` for confidential **airdrop**, **vesting**, and **disperse** on Sepolia with **ERC-7984** tokens.
<img width="1189" height="903" alt="image" src="https://github.com/user-attachments/assets/44e2fec9-af5d-4587-a807-a67556b2b02b" />


Recipients never see cleartext amounts until they **reveal** with their wallet. Admins share one campaign link; the app handles encrypted lookup, claim, and history.

---
<img width="533" height="546" alt="image" src="https://github.com/user-attachments/assets/106b90bb-2b90-4b71-aa17-7291b1ba0bf5" />



## Architecture overview

ConfiDrop splits work across four layers: **on-chain TokenOps contracts**, a **Netlify frontend**, an optional **Railway contracting server** (large airdrops), and a **Supabase claim registry** (encrypted authorizations + activity history).

```mermaid
flowchart TB
  subgraph users [Users]
    Admin[Admin wallet]
    Recipient[Recipient wallet]
  end

  subgraph netlify [Netlify — frontend]
    UI[Vite React dApp]
  end

  subgraph railway [Railway — contracting server]
    API[Issue API / Hono]
  end

  subgraph supabase [Supabase Postgres]
    DB[(campaigns · claims · claim_activity · vesting_schedules)]
  end

  subgraph chain [Sepolia]
    Factory[Confidential airdrop factory]
    Campaign[Airdrop clone per campaign]
    Vesting[Vesting manager]
    Disperse[Disperse singleton]
  end

  subgraph zama [Zama FHE]
    Relayer[Relayer web proxy]
  end

  Admin --> UI
  Recipient --> UI
  UI -->|Steps 1–3 on-chain txs| Factory
  UI -->|create campaign| Campaign
  UI -->|vesting / disperse| Vesting
  UI -->|disperse| Disperse
  UI -->|anon key — read RPCs| DB
  UI -->|Step 4 issue — POST + poll| API
  UI -->|reveal / claim / decrypt| Relayer
  API --> Relayer
  API -->|service role — publish + withdraw state| DB
  API -->|withdraw tx| Campaign
  UI -->|claim / vest| Campaign
  UI -->|claim| Vesting
  Recipient -->|decrypt + claim| Relayer
```

| Layer | Host | Role |
|-------|------|------|
| **Frontend** | Netlify | Wizards (airdrop, vesting, disperse), claim UI, decrypt, history |
| **Contracting server** | Railway | Server-side encrypt + EIP-712 sign, registry publish, and airdrop withdraw |
| **Claim registry** | Supabase | Encrypted claim rows, vesting schedules, claim history, admin campaign tracking |
| **On-chain** | Sepolia | TokenOps audited factory, per-campaign clones, vesting managers, disperse |
| **FHE** | Zama relayer | `encryptUint64` / decrypt in browser or on server |

---

## Claim registry

The registry stores **encrypted authorizations only** — no cleartext amounts. Recipients connect a wallet; the app fetches their row via RPC and runs reveal → claim on-chain.

```mermaid
sequenceDiagram
  participant Admin as Admin browser
  participant UI as Airdrop / Vesting wizard
  participant API as Contracting server
  participant DB as Supabase
  participant Recipient as Recipient browser
  participant Chain as Sepolia campaign

  Admin->>UI: Issue claims (airdrop) or create vesting schedule
  alt Airdrop — Step 4
    UI->>API: POST /api/airdrop/issue
    API->>DB: publish claims + operator_address
  else Vesting
    UI->>DB: publish_vesting_schedule
  end
  Note over DB: encrypted_handle + signature + admin_address
  Admin->>Recipient: Share /claim?airdrop=0x… link
  Recipient->>UI: Connect wallet
  UI->>DB: get_claim_for_recipient / list_vestings_for_recipient
  DB-->>UI: Encrypted row (no cleartext amount)
  Recipient->>UI: Reveal → decrypt handle
  Recipient->>UI: Claim
  UI->>Chain: claim() with encryptedInput + signature
  UI->>DB: record_claim_activity (after success)
```

**What is stored**

| Column | Content |
|--------|---------|
| `recipient_address` | Wallet (lookup key) |
| `encrypted_handle` + `input_proof` | FHE ciphertext |
| `signature` | EIP-712 admin authorization |
| `admin_address` | **Operator wallet** that created the campaign (History). On-chain claim authorizer may differ (`VITE_AIRDROP_CLAIM_ADMIN_ADDRESS`). |
| ~~amount~~ | **Never stored** |

**How data gets into the registry**

```mermaid
flowchart LR
  Op[Operator wallet] -->|Steps 1–3 on-chain| UI[Airdrop wizard]
  UI -->|Step 4 issue| API[Contracting server]
  API -->|service role| DB[(Supabase Postgres)]
  R[Recipient wallet] --> Claim[Claim / History UI]
  Claim -->|anon key read RPCs| DB
```

**Supabase setup:** create a project, run SQL migrations under `supabase/migrations/` in filename order, then set `VITE_SUPABASE_*` and contracting-server env vars.

---

## Server-side issuing (Ledger + backend admin)

Airdrop **claim issuing always runs on the contracting server** when `VITE_ISSUE_API_URL` is set. The browser never signs EIP-712 per recipient.

**Split roles (recommended for production):**

| Role | Wallet / key | Steps |
|------|----------------|-------|
| **Operator** | Ledger or any connected wallet | Set factory operator, create & fund campaign |
| **Claim authorizer** | `ADMIN_PRIVATE_KEY` on Railway | Encrypt + EIP-712 sign each recipient (server) |
| **Recipient** | Their wallet | Reveal + claim on-chain |

At deploy, `params.admin` is `VITE_AIRDROP_CLAIM_ADMIN_ADDRESS` (must match `ADMIN_PRIVATE_KEY` on the server). Supabase **History** stores your **connected operator wallet**, not the claim authorizer address.

```mermaid
sequenceDiagram
  participant Op as Operator wallet (Ledger)
  participant UI as Airdrop wizard
  participant API as Contracting server
  participant Zama as Zama relayer
  participant Key as Claim admin key
  participant DB as Supabase

  Op->>UI: Steps 1–2 — operator, create & fund (admin = backend address)
  Op->>UI: Step 3 — recipients CSV
  Op->>UI: Step 4 — Issue all
  UI->>API: POST /api/airdrop/issue
  API-->>UI: 202 jobId
  loop Poll progress
    UI->>API: GET /api/airdrop/issue/:jobId
  end
  loop Per recipient
    API->>Zama: encryptUint64(recipient-bound)
    API->>Key: signClaimAuthorization
  end
  API->>DB: publish claims + operator_address
  UI->>Op: Step 5 — share campaign link
```

| Requirement | Notes |
|-------------|--------|
| `VITE_ISSUE_API_URL` | **Required** for Step 4 (any recipient count) |
| `VITE_AIRDROP_CLAIM_ADMIN_ADDRESS` | On-chain admin at deploy; matches server `ADMIN_PRIVATE_KEY` |
| `VITE_ISSUE_API_SECRET` | Bearer token shared with contracting server |

**Railway setup:** deploy `contracting-server/`, set env from `contracting-server/.env.example`, then set frontend `VITE_*` vars on Netlify.

---

## User flows

```mermaid
flowchart LR
  subgraph admin [Admin]
    A1[Airdrop wizard]
    A2[Vesting wizard]
    A3[Disperse wizard]
  end

  subgraph recipient [Recipient]
    R1["Claim page"]
    R2[Vesting claim]
    R3[History page]
    R4[Decrypt balance]
  end

  A1 --> Registry[(Registry)]
  A2 --> Registry
  A3 --> ChainOnly[On-chain only]
  Registry --> R1
  Registry --> R2
  R1 --> HistStore[(claim_activity)]
  R2 --> HistStore
  R3 --> HistStore
  R1 --> R4
  R2 --> R4
```

| Flow | Registry | Notes |
|------|----------|-------|
| **Airdrop** | Yes | Issue → publish → share one link |
| **Vesting** | Yes | Schedule saved for recipient lookup |
| **Disperse** | No | One-shot on-chain; not stored in registry |
| **Claim** | Read | Reveal encrypted amount, then `claim()` |
| **History** | Read | Claims received + campaigns you created |
| **Withdraw** | Admin | Recover unclaimed airdrop tokens after claim window (issuer only) |

---

## How each flow works (plain language)

ConfiDrop is a UI on top of **TokenOps** contracts and the **Zama FHE relayer**. Amounts stay encrypted on Sepolia until a recipient decrypts with their wallet.

### Confidential airdrop (admin)

1. **Approve the factory** — On your ERC-7984 token, call `setOperator` so the airdrop factory can pull tokens when you fund a campaign.
2. **Create & fund** — The factory deploys a **campaign clone** (one contract per airdrop) and locks confidential tokens into it.
3. **Add recipients** — Paste a CSV of wallet addresses and amounts.
4. **Issue claims** — Contracting server encrypts each allocation (FHE, bound to recipient wallet) and signs EIP-712 with the **claim admin key** (any recipient count).
5. **Publish & share** — Encrypted handles + signatures go to Supabase (no cleartext amounts). You share one link: `/claim?airdrop=0x…`.
6. **Withdraw (optional)** — After the claim window ends, open **Withdraw** in the sidebar to pull remaining tokens to your connected wallet.

### Confidential airdrop (recipient)

1. Open the campaign link and connect the wallet on the list.
2. **Reveal** — Decrypt your allocation (Zama relayer + wallet).
3. **Claim** — Submit `claim()` on the campaign clone with your encrypted input and admin signature.
4. Tokens land in your wallet as confidential ERC-7984 balance.

### Confidential vesting (admin)

1. **Deploy a vesting manager** — The vesting factory creates a manager clone for your token.
2. **Approve the manager** as operator on the token (same pattern as airdrop).
3. **Create a schedule** — One recipient, encrypted allocation, cliff / duration / unlock rules.
4. **Publish** — Schedule metadata is stored in Supabase so recipients can find it.

Recipients claim unlocked portions over time via the vesting claim UI (reveal → claim), same privacy model as airdrop.

### Confidential disperse (admin)

1. **Register** — Deploy your personal disperse wallet pair on the disperse singleton.
2. **Approve subwallets** — Let the protocol move tokens from your balance.
3. **Recipients + preflight** — CSV list, then an on-chain readiness check.
4. **Disperse** — One transaction sends encrypted amounts to many wallets. **Not** stored in the claim registry (on-chain only).

### Real-world examples this supports

| Use case | Flow in ConfiDrop |
|----------|-------------------|
| Community / marketing airdrop | Airdrop wizard + claim link |
| Team or investor vesting | Vesting wizard + recipient claim |
| Payroll or reward batch | Disperse wizard |
| Large or small recipient lists | Contracting server issuing (always) |

---

## Our Sepolia deployments

ConfiDrop calls **TokenOps audited bytecode** deployed to **our** Sepolia addresses (we are factory admin on these instances; contract authorship remains TokenOps in source). Canonical list: [`contracts/addresses.json`](contracts/addresses.json) and [`frontend/src/lib/contracts.ts`](frontend/src/lib/contracts.ts).

| Contract | Address | What it does |
|----------|---------|----------------|
| **Confidential airdrop factory** | `0xb0F59Eb4da1dE9cCAEEA9fbF162298E64E9d856b` | Deploys and funds per-campaign airdrop clones |
| **Confidential vesting factory** | `0xC060FB0618F236f1fCDeAAcD4E8F2CF3c731353c` | Deploys vesting manager clones |
| **Disperse confidential singleton** | `0x9695FFdD8223bEF6183A0fB78Bb2CA244CAce285` | Register + bulk confidential transfers |
| **Example ERC-7984 token (cZAMAMock)** | `0xf2D628d2598aF4eAF94CB76a437Ff86CA78FfbFB` | Default token in the UI token picker |

Per-campaign **airdrop clone** addresses are created at runtime when an admin runs “Create & fund” — they are not fixed in this table.

Verified Solidity reference copies (BlockScout) live under [`contracts/tokenops-sepolia/`](contracts/tokenops-sepolia/) for reviewers. Optional redeploy scripts: [`contracts/README.md`](contracts/README.md).

---

## Bounty checklist (TokenOps SDK)

| Requirement | Status |
|-------------|--------|
| TokenOps SDK (`@tokenops/sdk` on npm) | ✅ Airdrop, vesting, disperse React hooks + server `fhe-airdrop` helpers |
| ERC-7984 confidential tokens | ✅ Sepolia registry + operator approval flows |
| Confidential airdrop and/or disperse | ✅ Both; vesting included as extra |
| Sender configures + executes distribution | ✅ Admin wizards |
| Recipient verifies + decrypts allocation | ✅ Claim page, eligible modal, decrypt page |
| Amounts + lists confidential onchain | ✅ FHE handles; registry stores ciphertext + signatures only |
| Smart contract + frontend | ✅ TokenOps contracts on Sepolia + React dApp |
| Clear documentation | ✅ This README + env examples + `contracts/DEPLOYMENTS.md` |
| Polished UX | ✅ Wizards, role picker, claim modals, history, server-side issuing |

---

## Repository layout

This folder is the **GitHub repo root** for [Confidrop](https://github.com/dordunu1/Confidrop). Netlify **Base directory** stays empty when the remote points here.

```text
├── frontend/              # Vite React dApp (Netlify build: frontend/)
├── contracting-server/    # Issue API for large airdrops (Railway)
├── supabase/              # SQL migrations
├── contracts/             # Sepolia addresses + ABIs (TokenOps deployments)
├── config/                # Sepolia token registry JSON
├── test/                  # Integration tests
├── netlify.toml           # Frontend deploy + SPA + FHE headers
└── README.md
```

| Bounty ask | How ConfiDrop satisfies it |
|------------|----------------------------|
| Uses **TokenOps SDK** (`@tokenops/sdk` on npm) | Airdrop, vesting, disperse, and claim flows via SDK React hooks and Zama helpers |
| Uses **ERC-7984** confidential tokens | Tokens from Sepolia registry (`config/official-sepolia.json`) |
| **Smart contract + frontend** | Factories + disperse singleton on Sepolia; per-campaign clones at runtime |
| **Ready to use** | Live Sepolia addresses in [Our Sepolia deployments](#our-sepolia-deployments) |

The `contracts/` folder holds addresses, ABI exports, and BlockScout source backups for judges.

Refresh ABI JSON after upgrading `@tokenops/sdk`:

```bash
cd frontend && npm install
npm run sync-abis --prefix ../contracts
```

---

## Quick start (local)

**Frontend**

```bash
cd frontend
npm install
cp .env.example .env   # fill VITE_* — see frontend/.env.example
npm run dev
```

Requires **Node ≥ 22** (from `@zama-fhe/sdk`).

**Contracting server** (required for airdrop Step 4 — issuing)

```bash
cd contracting-server
cp .env.example .env
npm install
npm run dev            # http://localhost:8787
```

Set `VITE_ISSUE_API_URL`, `VITE_ISSUE_API_SECRET`, and `VITE_AIRDROP_CLAIM_ADMIN_ADDRESS` in `frontend/.env`. `ADMIN_PRIVATE_KEY` on the server must match the claim admin address.

**Supabase**

1. Create a project at [supabase.com](https://supabase.com).
2. Run migrations in `supabase/migrations/` (filename order).
3. Rotate `claim_publish_key` in dashboard → `app_config`.
4. Copy URL, anon key, and publish key into `frontend/.env`.

---

## Deploy

### Frontend — Netlify

1. Connect GitHub repo (root = this folder).
2. `netlify.toml` builds `frontend/` → publishes `frontend/dist`.
3. Set environment variables from `frontend/.env.example`.

SPA routing and FHE headers (`Cross-Origin-Opener-Policy`, `Cross-Origin-Embedder-Policy`) are configured in `netlify.toml`.

### Contracting server — Railway

1. New service → root directory: `contracting-server`.
2. Set env from `contracting-server/.env.example`.
3. `ADMIN_PRIVATE_KEY` = private key for `VITE_AIRDROP_CLAIM_ADMIN_ADDRESS` (claim authorizer, not necessarily the Ledger that funds).
4. Copy public URL → `VITE_ISSUE_API_URL` on Netlify.

### Supabase

Apply all migrations through `20250530170000_admin_campaign_tracking.sql` before going live.

---

## Environment variables (summary)

| Where | Key examples | Purpose |
|-------|----------------|---------|
| **Frontend** | `VITE_SUPABASE_*`, `VITE_RELAYER_WEB_ORIGIN`, `VITE_SEPOLIA_RPC_URL` | Registry, FHE, chain |
| **Frontend** | `VITE_ISSUE_API_URL`, `VITE_ISSUE_API_SECRET`, `VITE_AIRDROP_CLAIM_ADMIN_ADDRESS` | Server-side issuing + on-chain admin |
| **Contracting server** | `ADMIN_PRIVATE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ISSUE_API_SECRET`, `RELAYER_WEB_ORIGIN` | Issue jobs + publish |

Never expose `ADMIN_PRIVATE_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in `VITE_*` variables.

Full lists: `frontend/.env.example` and `contracting-server/.env.example`.

---

## Quality check

```bash
cd frontend && npm run build && npm run lint
cd ../contracting-server && npm run build
```

TokenOps contracts are **audited and pre-deployed on Sepolia** — addresses and ABIs live under `contracts/`.

Live SDK docs: [docs.tokenops.xyz](https://docs.tokenops.xyz/sdk/getting-started)
