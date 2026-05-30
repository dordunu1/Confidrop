-- Admin disperse history (metadata + cleartext total the admin entered — not on-chain ciphertext).

create table if not exists public.disperses (
  id uuid primary key default gen_random_uuid(),
  chain_id integer not null default 11155111,
  admin_address text not null,
  token_symbol text,
  recipient_count integer not null,
  total_amount text not null,
  tx_hash text not null,
  singleton_address text,
  created_at timestamptz not null default now(),
  constraint disperses_chain_tx_unique unique (chain_id, tx_hash)
);

create index if not exists disperses_admin_idx
  on public.disperses (lower(admin_address), created_at desc);

alter table public.disperses enable row level security;
revoke all on public.disperses from anon, authenticated;

create or replace function public.record_disperse_activity(
  p_admin_address text,
  p_tx_hash text,
  p_recipient_count integer,
  p_total_amount text,
  p_chain_id integer default 11155111,
  p_token_symbol text default null,
  p_singleton_address text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_admin_address is null or p_tx_hash is null then
    raise exception 'admin_address and tx_hash are required';
  end if;

  if p_recipient_count is null or p_recipient_count < 1 then
    raise exception 'recipient_count must be at least 1';
  end if;

  if p_total_amount is null or length(trim(p_total_amount)) = 0 then
    raise exception 'total_amount is required';
  end if;

  insert into public.disperses (
    chain_id,
    admin_address,
    token_symbol,
    recipient_count,
    total_amount,
    tx_hash,
    singleton_address
  )
  values (
    coalesce(p_chain_id, 11155111),
    lower(p_admin_address),
    p_token_symbol,
    p_recipient_count,
    trim(p_total_amount),
    lower(p_tx_hash),
    case when p_singleton_address is not null then lower(p_singleton_address) else null end
  )
  on conflict (chain_id, tx_hash) do nothing;
end;
$$;

create or replace function public.list_admin_disperses(p_admin_address text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'txHash', d.tx_hash,
        'tokenSymbol', d.token_symbol,
        'chainId', d.chain_id,
        'recipientCount', d.recipient_count,
        'totalAmount', d.total_amount,
        'singletonAddress', d.singleton_address,
        'createdAt', d.created_at
      )
      order by d.created_at desc
    ),
    '[]'::jsonb
  )
  from public.disperses d
  where lower(d.admin_address) = lower(p_admin_address);
$$;

grant execute on function public.record_disperse_activity(
  text, text, integer, text, integer, text, text
) to anon, authenticated;

grant execute on function public.list_admin_disperses(text) to anon, authenticated;
