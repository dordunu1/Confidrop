-- Vesting schedule index for recipient lookup on /claim (no cleartext amounts).

create table if not exists public.vesting_schedules (
  id uuid primary key default gen_random_uuid(),
  chain_id integer not null default 11155111,
  manager_address text not null,
  vesting_id text not null,
  recipient_address text not null,
  token_symbol text,
  created_at timestamptz not null default now(),
  constraint vesting_schedules_unique unique (chain_id, manager_address, vesting_id)
);

create index if not exists vesting_schedules_recipient_idx
  on public.vesting_schedules (lower(recipient_address));

alter table public.vesting_schedules enable row level security;
revoke all on public.vesting_schedules from anon, authenticated;

create or replace function public.publish_vesting_schedule(
  p_publish_key text,
  p_manager_address text,
  p_vesting_id text,
  p_recipient_address text,
  p_chain_id integer,
  p_token_symbol text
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
    token_symbol
  )
  values (
    coalesce(p_chain_id, 11155111),
    lower(p_manager_address),
    lower(p_vesting_id),
    lower(p_recipient_address),
    p_token_symbol
  )
  on conflict (chain_id, manager_address, vesting_id) do update
    set recipient_address = excluded.recipient_address,
        token_symbol = coalesce(excluded.token_symbol, public.vesting_schedules.token_symbol);
end;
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
          'tokenSymbol', v.token_symbol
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

grant execute on function public.publish_vesting_schedule(text, text, text, text, integer, text)
  to anon, authenticated;
grant execute on function public.list_vestings_for_recipient(text) to anon, authenticated;
