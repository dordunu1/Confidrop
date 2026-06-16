-- Admin claim progress from claim_activity (ConfiDrop claims only).

create or replace function public.get_admin_airdrop_claim_progress(
  p_admin_address text,
  p_airdrop_address text
)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_campaign_id uuid;
  v_recipients integer := 0;
  v_claimed integer := 0;
begin
  if p_admin_address is null or p_airdrop_address is null then
    return jsonb_build_object('recipientCount', 0, 'claimedCount', 0);
  end if;

  select c.id into v_campaign_id
  from public.campaigns c
  where lower(c.airdrop_address) = lower(p_airdrop_address)
    and lower(c.admin_address) = lower(p_admin_address);

  if v_campaign_id is null then
    return jsonb_build_object('recipientCount', 0, 'claimedCount', 0);
  end if;

  select count(*)::integer into v_recipients
  from public.claims cl
  where cl.campaign_id = v_campaign_id;

  select count(distinct lower(ca.recipient_address))::integer into v_claimed
  from public.claim_activity ca
  where ca.claim_type = 'airdrop'
    and lower(ca.airdrop_address) = lower(p_airdrop_address);

  return jsonb_build_object(
    'recipientCount', coalesce(v_recipients, 0),
    'claimedCount', coalesce(v_claimed, 0)
  );
end;
$$;

create or replace function public.get_admin_vesting_claim_progress(
  p_admin_address text,
  p_manager_address text,
  p_vesting_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_exists boolean := false;
  v_claim_txs integer := 0;
begin
  if p_admin_address is null or p_manager_address is null or p_vesting_id is null then
    return jsonb_build_object('recipientCount', 0, 'claimTxCount', 0);
  end if;

  select exists(
    select 1
    from public.vesting_schedules v
    where lower(v.manager_address) = lower(p_manager_address)
      and lower(v.vesting_id) = lower(p_vesting_id)
      and lower(v.admin_address) = lower(p_admin_address)
  ) into v_exists;

  if not v_exists then
    return jsonb_build_object('recipientCount', 0, 'claimTxCount', 0);
  end if;

  select count(*)::integer into v_claim_txs
  from public.claim_activity ca
  where ca.claim_type = 'vesting'
    and lower(ca.manager_address) = lower(p_manager_address)
    and lower(ca.vesting_id) = lower(p_vesting_id);

  return jsonb_build_object(
    'recipientCount', 1,
    'claimTxCount', coalesce(v_claim_txs, 0)
  );
end;
$$;

grant execute on function public.get_admin_airdrop_claim_progress(text, text)
  to anon, authenticated;

grant execute on function public.get_admin_vesting_claim_progress(text, text, text)
  to anon, authenticated;
