-- Team member labels + schedule snapshot on vesting_schedules (no cleartext amounts).

alter table public.vesting_schedules
  add column if not exists member_name text,
  add column if not exists member_role text,
  add column if not exists start_timestamp integer,
  add column if not exists end_timestamp integer,
  add column if not exists cliff_seconds integer,
  add column if not exists release_interval_secs integer;

drop function if exists public.confidrop_publish_vesting_schedule(
  text, text, text, text, integer, text, text, uuid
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
  p_release_interval_secs integer default null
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
    release_interval_secs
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
    p_release_interval_secs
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
        );
end;
$$;

grant execute on function public.confidrop_publish_vesting_schedule(
  text, text, text, text, integer, text, text, uuid, text, text, integer, integer, integer, integer
) to anon, authenticated;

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
        'releaseIntervalSecs', v.release_interval_secs
      )
      order by v.created_at desc
    ),
    '[]'::jsonb
  )
  from public.vesting_schedules v
  where lower(v.admin_address) = lower(p_admin_address);
$$;

create or replace function public.list_vestings_for_recipient(p_recipient_address text)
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
          'managerAddress', v.manager_address,
          'vestingId', v.vesting_id,
          'recipient', v.recipient_address,
          'tokenSymbol', v.token_symbol,
          'memberName', v.member_name,
          'memberRole', v.member_role
        )
        order by v.created_at desc
      )
      from public.vesting_schedules v
      where lower(v.recipient_address) = lower(p_recipient_address)
    ),
    '[]'::jsonb
  );
end;
$$;
