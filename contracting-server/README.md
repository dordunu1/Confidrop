# ConfiDrop contracting server

Server-side **airdrop claim issuing** for ConfiDrop. Step 4 of the Airdrop wizard **always** delegates here when `VITE_ISSUE_API_URL` is set (any recipient count).

## Roles

| Role | Where | What |
|------|--------|------|
| **Operator** | Connected wallet (Ledger, MetaMask, …) | Set factory operator, create & fund campaign |
| **Claim authorizer** | `ADMIN_PRIVATE_KEY` on this server | FHE encrypt + EIP-712 sign per recipient; `extendClaimWindow()` while claims are open; `withdraw()` after claim window |
| **Recipient** | Their wallet | Claim on-chain |

On-chain `params.admin` at deploy = `VITE_AIRDROP_CLAIM_ADMIN_ADDRESS` (frontend). That address must match `ADMIN_PRIVATE_KEY` here.

Supabase `campaigns.admin_address` = **operator wallet** (for History), passed as `operatorAddress` from the frontend.

## What the server does

For each recipient:

1. `encryptUint64` via Zama **RelayerNode** (same relayer-web-proxy URL as the frontend)
2. `signClaimAuthorization` with `ADMIN_PRIVATE_KEY`
3. Publish encrypted claims + operator address to Supabase

The browser polls `GET /api/airdrop/issue/:jobId` until the job completes.

## Environment

Copy `.env.example` → `.env`. Required:

| Variable | Description |
|----------|-------------|
| `RPC_URL` | Sepolia JSON-RPC |
| `ADMIN_PRIVATE_KEY` | Claim authorizer key — must match `VITE_AIRDROP_CLAIM_ADMIN_ADDRESS` |
| `RELAYER_WEB_ORIGIN` | Same as frontend `VITE_RELAYER_WEB_ORIGIN` |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role (server only) |
| `ISSUE_API_SECRET` | Bearer token; same as frontend `VITE_ISSUE_API_SECRET` |

Optional: `SUPABASE_PUBLISH_KEY`, `ALLOWED_ORIGINS`, `CHAIN_ID`, `PORT`.

## Local dev

```bash
npm install
cp .env.example .env
npm run dev   # http://localhost:8787
```

Frontend `.env`:

```env
VITE_ISSUE_API_URL=http://localhost:8787
VITE_ISSUE_API_SECRET=<same as ISSUE_API_SECRET>
VITE_AIRDROP_CLAIM_ADMIN_ADDRESS=0x...   # address of ADMIN_PRIVATE_KEY
```

## Railway deploy

1. New service → root directory: `contracting-server`
2. Set env from `.env.example`
3. Copy public URL → `VITE_ISSUE_API_URL` on Netlify

## API

`POST /api/airdrop/issue` — body includes `airdropAddress`, `operatorAddress`, `recipients[]` with uint64 `amount` strings.

`GET /api/airdrop/issue/:jobId` — job status + per-row progress.

`GET /api/airdrop/:airdropAddress/recovery-status` — claim window from chain plus `withdrawal` from Supabase (`hasWithdrawn`, `recipientAddress`, `txHash`).

`POST /api/airdrop/withdraw` — body: `{ airdropAddress, recipientAddress }`. Signs `withdraw(recipientAddress)` with the claim admin key after the claim window ends; waits for receipt; then writes `campaigns.withdrawn_at`, `withdrawn_to`, and `withdraw_tx_hash` in Supabase. Use the operator’s connected wallet as `recipientAddress`.

`POST /api/airdrop/extend` — body: `{ airdropAddress, extendDays? }` (default 30). Signs `extendClaimWindow(newEndTime)` with the claim admin key; waits for receipt; then writes `campaigns.claim_window_end_at` and `extend_tx_hash` in Supabase. Blocked if the campaign was already withdrawn. The UI reads the live `endTime` from chain via `recovery-status` after extend.

Auth: `Authorization: Bearer <ISSUE_API_SECRET>` when secret is configured.

## Security

- Never expose `ADMIN_PRIVATE_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in `VITE_*` vars
- Rotate `ISSUE_API_SECRET` if leaked
