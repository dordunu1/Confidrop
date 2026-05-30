-- Track admin wallet on indexed airdrop campaigns and vesting schedules.

alter table public.campaigns
  add column if not exists admin_address text;

alter table public.vesting_schedules
  add column if not exists admin_address text;

create index if not exists campaigns_admin_idx
  on public.campaigns (lower(admin_address));

create index if not exists vesting_schedules_admin_idx
  on public.vesting_schedules (lower(admin_address));

drop function if exists public.publish_campaign_claims(text, text, integer, text, jsonb);

create or replace function public.publish_campaign_claims(
  p_publish_key text,
  p_airdrop_address text,
  p_chain_id integer,
  p_token_symbol text,
  p_claims jsonb,
  p_admin_address text default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stored_key text;
  v_campaign_id uuid;
  v_item jsonb;
  v_count integer := 0;
begin
  select value into v_stored_key from public.app_config where key = 'claim_publish_key';
  if v_stored_key is null or p_publish_key is distinct from v_stored_key then
    raise exception 'invalid publish key';
  end if;

  if p_claims is null or jsonb_typeof(p_claims) <> 'array' then
    raise exception 'p_claims must be a json array';
  end if;

  insert into public.campaigns (chain_id, airdrop_address, token_symbol, admin_address)
  values (
    p_chain_id,
    lower(p_airdrop_address),
    p_token_symbol,
    case when p_admin_address is not null then lower(p_admin_address) else null end
  )
  on conflict (chain_id, airdrop_address) do update
    set token_symbol = coalesce(excluded.token_symbol, public.campaigns.token_symbol),
        admin_address = coalesce(excluded.admin_address, public.campaigns.admin_address)
  returning id into v_campaign_id;

  if v_campaign_id is null then
    select id into v_campaign_id
    from public.campaigns
    where chain_id = p_chain_id and lower(airdrop_address) = lower(p_airdrop_address);
  end if;

  for v_item in select * from jsonb_array_elements(p_claims)
  loop
    if v_item->'encryptedInput'->>'handle' is null
      or v_item->'encryptedInput'->>'inputProof' is null
      or v_item->>'signature' is null
      or v_item->>'recipient' is null then
      raise exception 'invalid claim row in payload';
    end if;

    insert into public.claims (
      campaign_id,
      airdrop_address,
      recipient_address,
      encrypted_handle,
      input_proof,
      signature
    )
    values (
      v_campaign_id,
      lower(p_airdrop_address),
      lower(v_item->>'recipient'),
      v_item->'encryptedInput'->>'handle',
      v_item->'encryptedInput'->>'inputProof',
      v_item->>'signature'
    )
    on conflict (airdrop_address, recipient_address, encrypted_handle) do update
      set signature = excluded.signature,
          input_proof = excluded.input_proof;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

drop function if exists public.publish_vesting_schedule(text, text, text, text, integer, text);

create or replace function public.publish_vesting_schedule(
  p_publish_key text,
  p_manager_address text,
  p_vesting_id text,
  p_recipient_address text,
  p_chain_id integer,
  p_token_symbol text,
  p_admin_address text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_stored_key text;
begin
  select value into v_stored_key from public.app_config where key = 'claim_publish_key';
  if v_stored_key is null or p_publish_key is distinct from v_stored_key then
    raise exception 'invalid publish key';
  end if;

  if p_manager_address is null or p_vesting_id is null or p_recipient_address is null then
    raise exception 'manager, vesting id, and recipient are required';
  end if;

  insert into public.vesting_schedules (
    chain_id,
    manager_address,
    vesting_id,
    recipient_address,
    token_symbol,
    admin_address
  )
  values (
    coalesce(p_chain_id, 11155111),
    lower(p_manager_address),
    lower(p_vesting_id),
    lower(p_recipient_address),
    p_token_symbol,
    case when p_admin_address is not null then lower(p_admin_address) else null end
  )
  on conflict (chain_id, manager_address, vesting_id) do update
    set recipient_address = excluded.recipient_address,
        token_symbol = coalesce(excluded.token_symbol, public.vesting_schedules.token_symbol),
        admin_address = coalesce(excluded.admin_address, public.vesting_schedules.admin_address);
end;
$$;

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
        )
      )
      order by c.created_at desc
    ),
    '[]'::jsonb
  )
  from public.campaigns c
  where lower(c.admin_address) = lower(p_admin_address);
$$;

create or replace function public.list_admin_vesting_schedules(p_admin_address text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'managerAddress', v.manager_address,
        'vestingId', v.vesting_id,
        'recipient', v.recipient_address,
        'tokenSymbol', v.token_symbol,
        'chainId', v.chain_id,
        'createdAt', v.created_at
      )
      order by v.created_at desc
    ),
    '[]'::jsonb
  )
  from public.vesting_schedules v
  where lower(v.admin_address) = lower(p_admin_address);
$$;

grant execute on function public.publish_campaign_claims(text, text, integer, text, jsonb, text)
  to anon, authenticated;
grant execute on function public.publish_vesting_schedule(text, text, text, text, integer, text, text)
  to anon, authenticated;
grant execute on function public.list_admin_airdrop_campaigns(text) to anon, authenticated;
grant execute on function public.list_admin_vesting_schedules(text) to anon, authenticated;
