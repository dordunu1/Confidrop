-- Optional FHE handle captured at claim time so recipients can decrypt amount in History.

alter table public.claim_activity
  add column if not exists encrypted_handle text;

create or replace function public.record_claim_activity(
  p_recipient_address text,
  p_claim_type text,
  p_tx_hash text,
  p_chain_id integer default 11155111,
  p_token_symbol text default null,
  p_airdrop_address text default null,
  p_manager_address text default null,
  p_vesting_id text default null,
  p_encrypted_handle text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_recipient_address is null or p_tx_hash is null or p_claim_type is null then
    raise exception 'recipient, claim_type, and tx_hash are required';
  end if;

  if p_claim_type not in ('airdrop', 'vesting') then
    raise exception 'claim_type must be airdrop or vesting';
  end if;

  insert into public.claim_activity (
    chain_id,
    recipient_address,
    claim_type,
    token_symbol,
    airdrop_address,
    manager_address,
    vesting_id,
    tx_hash,
    encrypted_handle
  )
  values (
    coalesce(p_chain_id, 11155111),
    lower(p_recipient_address),
    p_claim_type,
    p_token_symbol,
    case when p_airdrop_address is not null then lower(p_airdrop_address) else null end,
    case when p_manager_address is not null then lower(p_manager_address) else null end,
    case when p_vesting_id is not null then lower(p_vesting_id) else null end,
    lower(p_tx_hash),
    case when p_encrypted_handle is not null then lower(p_encrypted_handle) else null end
  )
  on conflict (chain_id, tx_hash) do update
  set encrypted_handle = coalesce(
    public.claim_activity.encrypted_handle,
    excluded.encrypted_handle
  );
end;
$$;

create or replace function public.list_claim_activity_for_recipient(p_recipient_address text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  return coalesce(
    (
      select jsonb_agg(
        jsonb_build_object(
          'id', a.id,
          'chainId', a.chain_id,
          'claimType', a.claim_type,
          'tokenSymbol', a.token_symbol,
          'airdropAddress', a.airdrop_address,
          'managerAddress', a.manager_address,
          'vestingId', a.vesting_id,
          'txHash', a.tx_hash,
          'claimedAt', a.claimed_at,
          'encryptedHandle', a.encrypted_handle
        )
        order by a.claimed_at desc
      )
      from public.claim_activity a
      where lower(a.recipient_address) = lower(p_recipient_address)
    ),
    '[]'::jsonb
  );
end;
$$;

grant execute on function public.record_claim_activity(text, text, text, integer, text, text, text, text, text)
  to anon, authenticated;

drop function if exists public.record_claim_activity(text, text, text, integer, text, text, text, text);
