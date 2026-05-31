-- Group vesting schedules created in one batchCreateVesting flow.

alter table public.vesting_schedules
  add column if not exists batch_id uuid;

create index if not exists vesting_schedules_batch_idx
  on public.vesting_schedules (batch_id)
  where batch_id is not null;

drop function if exists public.publish_vesting_schedule(text, text, text, text, integer, text, text);

create or replace function public.publish_vesting_schedule(
  p_publish_key text,
  p_manager_address text,
  p_vesting_id text,
  p_recipient_address text,
  p_chain_id integer,
  p_token_symbol text,
  p_admin_address text default null,
  p_batch_id uuid default null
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
    batch_id
  )
  values (
    coalesce(p_chain_id, 11155111),
    lower(p_manager_address),
    lower(p_vesting_id),
    lower(p_recipient_address),
    p_token_symbol,
    case when p_admin_address is not null then lower(p_admin_address) else null end,
    p_batch_id
  )
  on conflict (chain_id, manager_address, vesting_id) do update
    set recipient_address = excluded.recipient_address,
        token_symbol = coalesce(excluded.token_symbol, public.vesting_schedules.token_symbol),
        admin_address = coalesce(excluded.admin_address, public.vesting_schedules.admin_address),
        batch_id = coalesce(excluded.batch_id, public.vesting_schedules.batch_id);
end;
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
        'batchId', v.batch_id
      )
      order by v.created_at desc
    ),
    '[]'::jsonb
  )
  from public.vesting_schedules v
  where lower(v.admin_address) = lower(p_admin_address);
$$;

grant execute on function public.publish_vesting_schedule(
  text, text, text, text, integer, text, text, uuid
) to anon, authenticated;
