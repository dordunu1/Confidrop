-- Admin history: store operator-entered fund / allocation totals for reveal in History UI.
-- Same pattern as disperses.total_amount — cleartext the admin typed, not on-chain ciphertext.

alter table public.campaigns
  add column if not exists fund_amount text;

alter table public.vesting_schedules
  add column if not exists total_amount text;

comment on column public.campaigns.fund_amount is
  'Cleartext campaign fund amount the admin entered when creating the airdrop (string integer, token base units).';

comment on column public.vesting_schedules.total_amount is
  'Cleartext vesting allocation the admin entered when creating the schedule (string integer, token base units).';

create or replace function public.confidrop_record_campaign_fund(
  p_publish_key text,
  p_airdrop_address text,
  p_chain_id integer,
  p_token_symbol text,
  p_admin_address text,
  p_fund_amount text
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

  if p_airdrop_address is null or p_fund_amount is null or trim(p_fund_amount) = '' then
    raise exception 'airdrop address and fund amount are required';
  end if;

  insert into public.campaigns (chain_id, airdrop_address, token_symbol, admin_address, fund_amount)
  values (
    coalesce(p_chain_id, 11155111),
    lower(p_airdrop_address),
    p_token_symbol,
    case when p_admin_address is not null then lower(p_admin_address) else null end,
    trim(p_fund_amount)
  )
  on conflict (chain_id, airdrop_address) do update
    set token_symbol = coalesce(excluded.token_symbol, public.campaigns.token_symbol),
        admin_address = coalesce(excluded.admin_address, public.campaigns.admin_address),
        fund_amount = coalesce(excluded.fund_amount, public.campaigns.fund_amount);
end;
$$;

drop function if exists public.publish_campaign_claims(text, text, integer, text, jsonb, text);

create or replace function public.publish_campaign_claims(
  p_publish_key text,
  p_airdrop_address text,
  p_chain_id integer,
  p_token_symbol text,
  p_claims jsonb,
  p_admin_address text default null,
  p_fund_amount text default null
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

  insert into public.campaigns (chain_id, airdrop_address, token_symbol, admin_address, fund_amount)
  values (
    p_chain_id,
    lower(p_airdrop_address),
    p_token_symbol,
    case when p_admin_address is not null then lower(p_admin_address) else null end,
    nullif(trim(p_fund_amount), '')
  )
  on conflict (chain_id, airdrop_address) do update
    set token_symbol = coalesce(excluded.token_symbol, public.campaigns.token_symbol),
        admin_address = coalesce(excluded.admin_address, public.campaigns.admin_address),
        fund_amount = coalesce(excluded.fund_amount, public.campaigns.fund_amount)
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

drop function if exists public.confidrop_publish_vesting_schedule(
  text, text, text, text, integer, text, text, uuid, text, text, integer, integer, integer, integer
);

create or replace function public.confidrop_publish_vesting_schedule(
  p_publish_key text,
  p_manager_address text,
  p_vesting_id text,
  p_recipient_address text,
  p_chain_id integer,
  p_token_symbol text,
  p_admin_address text default null,
  p_batch_id uuid default null,
  p_member_name text default null,
  p_member_role text default null,
  p_start_timestamp integer default null,
  p_end_timestamp integer default null,
  p_cliff_seconds integer default null,
  p_release_interval_secs integer default null,
  p_total_amount text default null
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
    admin_address,
    batch_id,
    member_name,
    member_role,
    start_timestamp,
    end_timestamp,
    cliff_seconds,
    release_interval_secs,
    total_amount
  )
  values (
    coalesce(p_chain_id, 11155111),
    lower(p_manager_address),
    lower(p_vesting_id),
    lower(p_recipient_address),
    p_token_symbol,
    case when p_admin_address is not null then lower(p_admin_address) else null end,
    p_batch_id,
    nullif(trim(p_member_name), ''),
    nullif(trim(p_member_role), ''),
    p_start_timestamp,
    p_end_timestamp,
    p_cliff_seconds,
    p_release_interval_secs,
    nullif(trim(p_total_amount), '')
  )
  on conflict (chain_id, manager_address, vesting_id) do update
    set recipient_address = excluded.recipient_address,
        token_symbol = coalesce(excluded.token_symbol, public.vesting_schedules.token_symbol),
        admin_address = coalesce(excluded.admin_address, public.vesting_schedules.admin_address),
        batch_id = coalesce(excluded.batch_id, public.vesting_schedules.batch_id),
        member_name = coalesce(excluded.member_name, public.vesting_schedules.member_name),
        member_role = coalesce(excluded.member_role, public.vesting_schedules.member_role),
        start_timestamp = coalesce(excluded.start_timestamp, public.vesting_schedules.start_timestamp),
        end_timestamp = coalesce(excluded.end_timestamp, public.vesting_schedules.end_timestamp),
        cliff_seconds = coalesce(excluded.cliff_seconds, public.vesting_schedules.cliff_seconds),
        release_interval_secs = coalesce(
          excluded.release_interval_secs,
          public.vesting_schedules.release_interval_secs
        ),
        total_amount = coalesce(excluded.total_amount, public.vesting_schedules.total_amount);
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
        ),
        'fundAmount', c.fund_amount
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
        'createdAt', v.created_at,
        'batchId', v.batch_id,
        'memberName', v.member_name,
        'memberRole', v.member_role,
        'startTimestamp', v.start_timestamp,
        'endTimestamp', v.end_timestamp,
        'cliffSeconds', v.cliff_seconds,
        'releaseIntervalSecs', v.release_interval_secs,
        'totalAmount', v.total_amount
      )
      order by v.created_at desc
    ),
    '[]'::jsonb
  )
  from public.vesting_schedules v
  where lower(v.admin_address) = lower(p_admin_address);
$$;

grant execute on function public.confidrop_record_campaign_fund(text, text, integer, text, text, text)
  to anon, authenticated;

grant execute on function public.publish_campaign_claims(text, text, integer, text, jsonb, text, text)
  to anon, authenticated;

grant execute on function public.confidrop_publish_vesting_schedule(
  text, text, text, text, integer, text, text, uuid, text, text, integer, integer, integer, integer, text
) to anon, authenticated;
