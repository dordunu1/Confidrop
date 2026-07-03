-- Public observer feed: masked recipients, no admin addresses, no cleartext amounts.

create index if not exists claim_activity_airdrop_claimed_idx
  on public.claim_activity (lower(airdrop_address), claimed_at desc)
  where claim_type = 'airdrop';

create or replace function public.mask_eth_address(p_address text)
returns text
language sql
immutable
as $$
  select case
    when p_address is null or length(p_address) < 10 then '••••••••'
    else concat(
      substring(lower(p_address), 1, 6),
      '••••',
      substring(lower(p_address) from length(p_address) - 3)
    )
  end;
$$;

create or replace function public.list_observer_airdrop_campaigns()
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
        'recipientCount', (
          select count(*)::integer
          from public.claims cl
          where cl.campaign_id = c.id
        ),
        'claimedCount', (
          select count(distinct lower(ca.recipient_address))::integer
          from public.claim_activity ca
          where ca.claim_type = 'airdrop'
            and lower(ca.airdrop_address) = lower(c.airdrop_address)
        ),
        'claimWindowEndAt', c.claim_window_end_at,
        'hasWithdrawn', c.withdrawn_at is not null,
        'withdrawnAt', c.withdrawn_at
      )
      order by c.created_at desc
    ),
    '[]'::jsonb
  )
  from public.campaigns c;
$$;

create or replace function public.list_observer_claim_feed(
  p_airdrop_address text default null,
  p_limit integer default 50
)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
begin
  return coalesce(
    (
      select jsonb_agg(row_data order by row_data->>'claimedAt' desc)
      from (
        select jsonb_build_object(
          'id', a.id,
          'chainId', a.chain_id,
          'claimType', a.claim_type,
          'tokenSymbol', a.token_symbol,
          'airdropAddress', a.airdrop_address,
          'recipientMasked', public.mask_eth_address(a.recipient_address),
          'txHash', a.tx_hash,
          'claimedAt', a.claimed_at,
          'amountLabel', 'Encrypted'
        ) as row_data
        from public.claim_activity a
        where a.claim_type = 'airdrop'
          and (
            p_airdrop_address is null
            or lower(a.airdrop_address) = lower(p_airdrop_address)
          )
        order by a.claimed_at desc
        limit v_limit
      ) sub
    ),
    '[]'::jsonb
  );
end;
$$;

grant execute on function public.list_observer_airdrop_campaigns() to anon, authenticated;
grant execute on function public.list_observer_claim_feed(text, integer) to anon, authenticated;
