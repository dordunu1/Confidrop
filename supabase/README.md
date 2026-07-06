# Supabase — confidential claim registry

Stores **encrypted claim authorizations only** (no cleartext amounts). Recipients connect a wallet and fetch their row via RPC.

## What gets stored

| Column | Content |
|--------|---------|
| `recipient_address` | Wallet (needed to match claimant) |
| `encrypted_handle` + `input_proof` | FHE ciphertext (the real allocation) |
| `signature` | EIP-712 admin authorization |
| ~~amount~~ | **Not stored** — user reveals via decrypt before/after claim |

## Setup

1. Create a project at [supabase.com](https://supabase.com).

2. Install Supabase CLI (optional but recommended):
   ```bash
   npm install -g supabase
   ```

3. Link and push migrations from this folder:
   ```bash
   cd tokenops/tokenops-x
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase db push
   ```

   Or paste each file under `supabase/migrations/` into the Supabase SQL Editor and run them (in filename order).

4. **Change the publish key** (required):
   - Table Editor → `app_config` → row `claim_publish_key`
   - Replace `change-me-in-supabase-dashboard` with a long random secret

5. Copy frontend env (`frontend/.env`):
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   VITE_SUPABASE_PUBLISH_KEY=same-secret-as-app_config
   ```

   `VITE_SUPABASE_PUBLISH_KEY` is used when the admin issues claims from the Airdrop wizard. For production, move publish to a Supabase Edge Function with the service role key instead of exposing the publish key in the client.

## RPCs

| Function | Who | Purpose |
|----------|-----|---------|
| `publish_campaign_claims` | Admin (publish key) | Upsert campaign + all claim rows after issue step |
| `publish_vesting_schedule` | Admin (publish key) | Index one vesting schedule after create step |
| `get_claim_for_recipient` | Anyone (anon) | One claim for `(airdrop, wallet)` |
| `list_claims_for_recipient` | Anyone (anon) | All campaigns with a claim for `wallet` (includes `tokenSymbol`) |
| `list_vestings_for_recipient` | Anyone (anon) | All vesting schedules for `wallet` (manager + vestingId + token) |
| `record_claim_activity` | Anyone (anon) | Log a successful claim (optional encrypted handle for amount reveal) |
| `list_claim_activity_for_recipient` | Anyone (anon) | Claim history for `wallet` (History page, with optional decrypt) |
| `get_campaign_token_symbol` | Anyone (anon) | Token symbol for a campaign / airdrop address |
| `list_admin_airdrop_campaigns` | Anyone (anon) | Campaigns created by admin wallet (History → Campaigns you created) |
| `list_admin_vesting_schedules` | Anyone (anon) | Vesting schedules created by admin wallet |
| `record_disperse_activity` | Anyone (anon) | Log a successful confidential disperse (admin history) |
| `list_admin_disperses` | Anyone (anon) | Disperse history for admin wallet |
| `list_observer_airdrop_campaigns` | Anyone (anon) | Public airdrop campaign list (observer mode) |
| `list_observer_claim_feed` | Anyone (anon) | Public airdrop claim feed with masked recipients |
| `list_observer_disperse_feed` | Anyone (anon) | Public disperse history (no admin wallet exposed) |

`campaigns.admin_address` and `vesting_schedules.admin_address` are set when the admin publishes from the Airdrop wizard, Vesting wizard, or contracting server. Disperses are recorded after a successful on-chain disperse tx.

Direct table access is revoked; only these functions are granted to `anon`.

## Recipient flow

1. Open `/claim?airdrop=0xCampaign…` (or `/claim` and connect wallet to list all)
2. Connect recipient wallet
3. App calls `get_claim_for_recipient` → “Allocation found (encrypted)”
4. **Reveal** → decrypt to see amount
5. **Claim** → on-chain confidential transfer

## Admin flow

1. Complete Airdrop wizard through **Issue claims**
2. Claims auto-publish to Supabase (when env is configured)
3. Share **one campaign link** — no manifest file required
