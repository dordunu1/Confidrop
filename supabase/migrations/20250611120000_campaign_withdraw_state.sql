-- Track airdrop campaign withdraw in Supabase (ConfiDrop contracting server writes after on-chain tx).

alter table public.campaigns
  add column if not exists withdrawn_at timestamptz,
  add column if not exists withdrawn_to text,
  add column if not exists withdraw_tx_hash text;

comment on column public.campaigns.withdrawn_at is
  'Timestamp when remaining campaign balance was withdrawn via ConfiDrop.';
comment on column public.campaigns.withdrawn_to is
  'Recipient wallet that received the withdrawn confidential tokens.';
comment on column public.campaigns.withdraw_tx_hash is
  'Sepolia transaction hash for the withdraw() call.';

create index if not exists campaigns_withdrawn_idx
  on public.campaigns (withdrawn_at)
  where withdrawn_at is not null;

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
        'withdrawTxHash', c.withdraw_tx_hash
      )
      order by c.created_at desc
    ),
    '[]'::jsonb
  )
  from public.campaigns c
  where lower(c.admin_address) = lower(p_admin_address);
$$;
