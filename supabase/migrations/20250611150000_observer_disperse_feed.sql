-- Public observer disperse feed: reads admin disperse history (disperses table), no admin wallet exposed.

create index if not exists disperses_created_idx
  on public.disperses (created_at desc);

create or replace function public.list_observer_disperse_feed(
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
          'id', d.id::text,
          'chainId', d.chain_id,
          'claimType', 'disperse',
          'tokenSymbol', d.token_symbol,
          'recipientMasked', case
            when d.recipient_count = 1 then '1 wallet'
            else d.recipient_count::text || ' wallets'
          end,
          'recipientCount', d.recipient_count,
          'txHash', d.tx_hash,
          'claimedAt', d.created_at,
          'totalAmount', d.total_amount
        ) as row_data
        from public.disperses d
        order by d.created_at desc
        limit v_limit
      ) sub
    ),
    '[]'::jsonb
  );
end;
$$;

grant execute on function public.list_observer_disperse_feed(integer) to anon, authenticated;
