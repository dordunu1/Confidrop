-- Resolve token_symbol even when claims.campaign_id link is missing — match campaigns by airdrop_address too.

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
    'tokenSymbol', coalesce(camp_by_id.token_symbol, camp_by_addr.token_symbol),
    'recipient', c.recipient_address,
    'encryptedInput', jsonb_build_object(
      'handle', c.encrypted_handle,
      'inputProof', c.input_proof
    ),
    'signature', c.signature
  )
  from public.claims c
  left join public.campaigns camp_by_id on camp_by_id.id = c.campaign_id
  left join public.campaigns camp_by_addr
    on lower(camp_by_addr.airdrop_address) = lower(c.airdrop_address)
  where lower(c.airdrop_address) = lower(p_airdrop_address)
    and lower(c.recipient_address) = lower(p_recipient_address)
  order by c.created_at desc
  limit 1;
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
          'tokenSymbol', coalesce(camp_by_id.token_symbol, camp_by_addr.token_symbol),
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
      left join public.campaigns camp_by_id on camp_by_id.id = c.campaign_id
      left join public.campaigns camp_by_addr
        on lower(camp_by_addr.airdrop_address) = lower(c.airdrop_address)
      where lower(c.recipient_address) = lower(p_recipient_address)
    ),
    '[]'::jsonb
  );
end;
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
