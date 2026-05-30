# ConfiDrop contracting server

Server-side **airdrop claim issuing** for ConfiDrop. When an admin has more than a few recipients, the frontend calls this service instead of running encrypt + EIP-712 sign in the browser.

## When it is used

| Condition | Issuing path |
|-----------|----------------|
| `VITE_ISSUE_API_URL` **not set** | Browser (MetaMask per recipient) |
| Recipients **&lt;** `VITE_ISSUE_API_MIN_RECIPIENTS` (default **6**) | Browser |
| Recipients **≥** threshold **and** API URL set | **This server** |

The Airdrop wizard Step 4 shows a **“Use backend issuing”** toggle. It auto-enables when the recipient count meets the threshold.

## What the server does

For each recipient:

1. `encryptUint64` via Zama **RelayerNode** (same relayer-web-proxy URL as the frontend)
2. `signClaimAuthorization` with `ADMIN_PRIVATE_KEY` (same wallet as campaign admin)
3. Publish encrypted claims + **admin address** to Supabase

The browser polls `GET /api/airdrop/issue/:jobId` until the job completes.

## Environment

Copy `.env.example` → `.env`. Required:

| Variable | Description |
|----------|-------------|
| `RPC_URL` | Sepolia RPC (Alchemy/Infura recommended) |
| `CHAIN_ID` | `11155111` |
| `ADMIN_PRIVATE_KEY` | **Same wallet** as MetaMask admin for airdrops |
| `RELAYER_WEB_ORIGIN` | Same as frontend `VITE_RELAYER_WEB_ORIGIN` |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Service role (server only) |
| `ISSUE_API_SECRET` | Bearer token; set same value in frontend `VITE_ISSUE_API_SECRET` |
| `ALLOWED_ORIGINS` | Comma-separated frontend origins (CORS) |

Optional: `SUPABASE_PUBLISH_KEY` if using `publish_campaign_claims` RPC instead of direct upsert.

## Local development

```bash
cd tokenops/tokenops-x/contracting-server
cp .env.example .env   # fill secrets
npm install
npm run dev            # http://localhost:8787
```

Frontend:

```env
VITE_ISSUE_API_URL=http://localhost:8787
VITE_ISSUE_API_MIN_RECIPIENTS=6
VITE_ISSUE_API_SECRET=<same as ISSUE_API_SECRET>
```

## Deploy on Railway

1. **New service** → connect GitHub repo `dordunu1/Confidrop`
2. **Root directory:** `tokenops/tokenops-x/contracting-server`
3. Add all variables from `.env.example` (use Railway secrets, not committed `.env`)
4. Deploy → copy public URL
5. Set frontend `VITE_ISSUE_API_URL` to that URL (Netlify env)

`railway.toml` configures health check on `/health`.

## API

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/health` | Liveness |
| `POST` | `/api/airdrop/issue` | Start job → `202 { jobId, total }` |
| `GET` | `/api/airdrop/issue/:jobId` | Poll progress / final `issued` payload |

`POST` body includes `airdropAddress`, `tokenSymbol`, `adminAddress`, `recipients[]` with uint64 `amount` strings.

## Security notes

- Never expose `ADMIN_PRIVATE_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in `VITE_*` vars
- `ADMIN_PRIVATE_KEY` must match the wallet that created the airdrop clone on-chain
- Protect `POST /api/airdrop/issue` with `ISSUE_API_SECRET` in production

## Related docs

- [CONFIDROP_SERVER_SIDE_ISSUING.md](../CONFIDROP_SERVER_SIDE_ISSUING.md) — full design
- [../supabase/README.md](../supabase/README.md) — registry + admin tracking migrations
