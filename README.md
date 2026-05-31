# ConfiDrop

Confidential token distribution on the **Zama Protocol** — built for the **TokenOps SDK bounty**. Uses `@tokenops/sdk` for confidential **airdrop**, **vesting**, and **disperse** on Sepolia with **ERC-7984** tokens.

Recipients never see cleartext amounts until they **reveal** with their wallet. Admins share one campaign link; the app handles encrypted lookup, claim, and history.

---
<img width="589" height="592" alt="image" src="https://github.com/user-attachments/assets/cc7b4fde-2f70-459e-9ba4-c6d27e484327" />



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
  UI -->|small lists — browser issue| Relayer
  UI -->|6+ recipients — POST + poll| API
  API --> Relayer
  API -->|service role — publish| DB
  UI -->|claim / vest| Campaign
  UI -->|claim| Vesting
  Recipient -->|decrypt + claim| Relayer
```

| Layer | Host | Role |
|-------|------|------|
| **Frontend** | Netlify | Wizards (airdrop, vesting, disperse), claim UI, decrypt, history |
| **Contracting server** | Railway | Server-side encrypt + EIP-712 sign + registry publish for large recipient lists |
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
  participant DB as Supabase
  participant Recipient as Recipient browser
  participant Chain as Sepolia campaign

  Admin->>UI: Issue claims or create vesting schedule
  UI->>DB: publish_campaign_claims / publish_vesting_schedule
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
| `admin_address` | Creator wallet (History → Campaigns you created) |
| ~~amount~~ | **Never stored** |

**Demo vs production publish**

```mermaid
flowchart LR
  subgraph demo [Demo / bounty]
    A1[Admin browser] -->|anon + publish key| R1[publish_campaign_claims]
    R1 --> DB[(Postgres)]
    C1[Recipient] -->|anon key| R2[read RPCs]
    R2 --> DB
  end

  subgraph prod [Production target]
    A2[Admin browser] -->|small lists only| R3[publish RPC or server]
    S2[Contracting server] -->|service role| DB2[(Postgres)]
    C2[Recipient] -->|anon key| R4[read RPCs]
    R4 --> DB2
  end
```

**Supabase setup:** create a project, run SQL migrations under `supabase/migrations/` in filename order, rotate `claim_publish_key` in the dashboard, then set `VITE_SUPABASE_*` in the frontend env.

---

## Server-side issuing (hybrid)

TokenOps airdrop authorizations are **per recipient**: each needs its own FHE encrypt (bound to recipient address) and EIP-712 signature. There is no single on-chain “batch issue” call.

For **small lists** (default **&lt; 6** recipients), the browser runs encrypt + MetaMask sign + registry publish. For **larger lists**, Step 4 delegates to the **contracting server** so admins avoid dozens of wallet popups.

```mermaid
sequenceDiagram
  participant Admin as Admin browser
  participant UI as Airdrop wizard Step 4
  participant API as Contracting server
  participant Zama as Zama relayer
  participant Key as Admin key on server
  participant DB as Supabase

  Admin->>UI: Steps 1–3 — operator, campaign, recipients CSV
  Admin->>UI: Issue all (backend toggle on if ≥ threshold)
  UI->>API: POST /api/airdrop/issue
  API-->>UI: 202 jobId
  loop Poll progress
    UI->>API: GET /api/airdrop/issue/:jobId
    API-->>UI: status, current, total
  end
  loop Per recipient
    API->>Zama: encryptUint64(recipient-bound)
    API->>Key: signClaimAuthorization
  end
  API->>DB: publish campaign + claims + admin_address
  API-->>UI: done
  UI->>Admin: Step 5 — share campaign link
```

| Condition | Issuing path |
|-----------|----------------|
| `VITE_ISSUE_API_URL` not set | Browser only |
| Recipients **&lt;** `VITE_ISSUE_API_MIN_RECIPIENTS` (default **6**) | Browser |
| Recipients **≥** threshold and API URL set | **Contracting server** |

`ADMIN_PRIVATE_KEY` on Railway must be the **same wallet** as the MetaMask admin that created the campaign.

**Railway setup:** deploy the `contracting-server/` service, copy env from `contracting-server/.env.example`, then set `VITE_ISSUE_API_URL` and `VITE_ISSUE_API_SECRET` on Netlify.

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

---

## Smart contracts (for reviewers)

**This submission does not redeploy or fork TokenOps distribution bytecode.** That is intentional and aligned with the bounty:

| Bounty ask | How ConfiDrop satisfies it |
|------------|----------------------------|
| Uses **TokenOps SDK** (`@tokenops/sdk` on npm) | Airdrop, vesting, disperse, and claim flows via SDK React hooks and Zama helpers |
| Uses **ERC-7984** confidential tokens | Tokens from Sepolia registry (`config/official-sepolia.json`) |
| **Smart contract + frontend** | On-chain logic is TokenOps’ **audited factory + disperse singleton**; per-campaign clones deploy at runtime |
| **Ready to use** | Production Sepolia deployments — no unaudited custom Solidity for core distribution |

**Sepolia (via `contracts/addresses.json`):**

- Confidential airdrop factory: `0xbE6A3B78B36684fFee48De77d47Bc3393F5Acd4c`
- Confidential vesting factory: `0xA87701CE9A52D43681600583a99c85b50DbE3150`
- Disperse singleton: `0x710dD9885Cc9986EfD234E7719483147a6d8DBb4`

The `contracts/` folder holds deployment references and ABI exports for judges and tools — not a copy of TokenOps Solidity sources.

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

**Contracting server** (optional — for 6+ recipient issuing)

```bash
cd contracting-server
cp .env.example .env
npm install
npm run dev            # http://localhost:8787
```

Set matching `VITE_ISSUE_API_URL`, `VITE_ISSUE_API_SECRET`, and `VITE_ISSUE_API_MIN_RECIPIENTS=6` in `frontend/.env`.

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
3. `ADMIN_PRIVATE_KEY` = same wallet as campaign admin in MetaMask.
4. Copy public URL → `VITE_ISSUE_API_URL` on Netlify.

### Supabase

Apply all migrations through `20250530170000_admin_campaign_tracking.sql` before going live.

---

## Environment variables (summary)

| Where | Key examples | Purpose |
|-------|----------------|---------|
| **Frontend** | `VITE_SUPABASE_*`, `VITE_RELAYER_WEB_ORIGIN`, `VITE_SEPOLIA_RPC_URL` | Registry, FHE, chain |
| **Frontend** | `VITE_ISSUE_API_URL`, `VITE_ISSUE_API_MIN_RECIPIENTS`, `VITE_ISSUE_API_SECRET` | Hybrid backend issuing |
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
