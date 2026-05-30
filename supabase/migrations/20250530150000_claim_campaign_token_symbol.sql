-- Include campaign token_symbol when fetching a single claim (matches list_claims_for_recipient).

create or replace function public.get_claim_for_recipient(
  p_airdrop_address text,
  p_recipient_address text
)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select jsonb_build_object(
    'airdropAddress', c.airdrop_address,
    'tokenSymbol', camp.token_symbol,
    'recipient', c.recipient_address,
    'encryptedInput', jsonb_build_object(
      'handle', c.encrypted_handle,
      'inputProof', c.input_proof
    ),
    'signature', c.signature
  )
  from public.claims c
  inner join public.campaigns camp on camp.id = c.campaign_id
  where lower(c.airdrop_address) = lower(p_airdrop_address)
    and lower(c.recipient_address) = lower(p_recipient_address)
  order by c.created_at desc
  limit 1;
$$;

create or replace function public.get_campaign_token_symbol(p_airdrop_address text)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select token_symbol
  from public.campaigns
  where lower(airdrop_address) = lower(p_airdrop_address)
  limit 1;
$$;

grant execute on function public.get_campaign_token_symbol(text) to anon, authenticated;
