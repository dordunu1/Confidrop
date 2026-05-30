-- Confidential airdrop claim registry (no cleartext amounts).
-- Recipients fetch authorizations via RPC; admins publish via publish_campaign_claims.

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  chain_id integer not null default 11155111,
  airdrop_address text not null,
  token_symbol text,
  created_at timestamptz not null default now(),
  constraint campaigns_chain_airdrop_unique unique (chain_id, airdrop_address)
);

create table if not exists public.claims (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  airdrop_address text not null,
  recipient_address text not null,
  encrypted_handle text not null,
  input_proof text not null,
  signature text not null,
  created_at timestamptz not null default now(),
  constraint claims_unique_allocation unique (airdrop_address, recipient_address, encrypted_handle)
);

create index if not exists claims_recipient_idx on public.claims (lower(recipient_address));
create index if not exists claims_airdrop_recipient_idx
  on public.claims (lower(airdrop_address), lower(recipient_address));

-- Admin publish key — change in Supabase Table Editor after deploy (see supabase/README.md).
create table if not exists public.app_config (
  key text primary key,
  value text not null
);

insert into public.app_config (key, value)
values ('claim_publish_key', 'change-me-in-supabase-dashboard')
on conflict (key) do nothing;

alter table public.campaigns enable row level security;
alter table public.claims enable row level security;
alter table public.app_config enable row level security;

-- No direct table access for clients; use SECURITY DEFINER RPCs below.

create or replace function public.get_claim_for_recipient(
  p_airdrop_address text,
  p_recipient_address text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.claims%rowtype;
begin
  select * into v_row
  from public.claims
  where lower(airdrop_address) = lower(p_airdrop_address)
    and lower(recipient_address) = lower(p_recipient_address)
  order by created_at desc
  limit 1;

  if v_row.id is null then
    return null;
  end if;

  return jsonb_build_object(
    'airdropAddress', v_row.airdrop_address,
    'recipient', v_row.recipient_address,
    'encryptedInput', jsonb_build_object(
      'handle', v_row.encrypted_handle,
      'inputProof', v_row.input_proof
    ),
    'signature', v_row.signature
  );
end;
$$;

create or replace function public.list_claims_for_recipient(p_recipient_address text)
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
          'airdropAddress', c.airdrop_address,
          'tokenSymbol', camp.token_symbol,
          'recipient', c.recipient_address,
          'encryptedInput', jsonb_build_object(
            'handle', c.encrypted_handle,
            'inputProof', c.input_proof
          ),
          'signature', c.signature
        )
        order by c.created_at desc
      )
      from public.claims c
      inner join public.campaigns camp on camp.id = c.campaign_id
      where lower(c.recipient_address) = lower(p_recipient_address)
    ),
    '[]'::jsonb
  );
end;
$$;

create or replace function public.publish_campaign_claims(
  p_publish_key text,
  p_airdrop_address text,
  p_chain_id integer,
  p_token_symbol text,
  p_claims jsonb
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

  insert into public.campaigns (chain_id, airdrop_address, token_symbol)
  values (p_chain_id, lower(p_airdrop_address), p_token_symbol)
  on conflict (chain_id, airdrop_address) do update
    set token_symbol = coalesce(excluded.token_symbol, public.campaigns.token_symbol)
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

revoke all on public.campaigns from anon, authenticated;
revoke all on public.claims from anon, authenticated;
revoke all on public.app_config from anon, authenticated;

grant execute on function public.get_claim_for_recipient(text, text) to anon, authenticated;
grant execute on function public.list_claims_for_recipient(text) to anon, authenticated;
grant execute on function public.publish_campaign_claims(text, text, integer, text, jsonb) to anon, authenticated;
