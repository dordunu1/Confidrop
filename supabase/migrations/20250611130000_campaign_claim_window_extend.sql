-- Track claim window extensions (ConfiDrop contracting server writes after on-chain extendClaimWindow).

alter table public.campaigns
  add column if not exists claim_window_end_at timestamptz,
  add column if not exists extend_tx_hash text;

comment on column public.campaigns.claim_window_end_at is
  'Latest claim window end time; updated when admin extends via extendClaimWindow().';
comment on column public.campaigns.extend_tx_hash is
  'Most recent Sepolia transaction hash for extendClaimWindow().';

create or replace function public.list_admin_airdrop_campaigns(p_admin_address text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'airdropAddress', c.airdrop_address,
        'tokenSymbol', c.token_symbol,
        'chainId', c.chain_id,
        'createdAt', c.created_at,
        'claimCount', (
          select count(*)::integer
          from public.claims cl
          where cl.campaign_id = c.id
        ),
        'fundAmount', c.fund_amount,
        'hasWithdrawn', c.withdrawn_at is not null,
        'withdrawnAt', c.withdrawn_at,
        'withdrawnTo', c.withdrawn_to,
        'withdrawTxHash', c.withdraw_tx_hash,
        'claimWindowEndAt', c.claim_window_end_at,
        'extendTxHash', c.extend_tx_hash
      )
      order by c.created_at desc
    ),
    '[]'::jsonb
  )
  from public.campaigns c
  where lower(c.admin_address) = lower(p_admin_address);
$$;
