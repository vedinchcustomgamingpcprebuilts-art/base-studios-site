alter table public.store_purchases
  drop constraint if exists store_purchases_sku_check;

alter table public.store_purchases
  add constraint store_purchases_sku_check
  check (sku in ('essencecore', 'essence-essentials', 'essence-suite', 'vortex-anticheat', 'baseduels'));

create or replace function public.fulfill_store_purchase(
  p_event_id text,
  p_user_id uuid,
  p_sku text,
  p_session_id text,
  p_payment_intent_id text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_event integer;
begin
  if p_sku not in ('essencecore', 'essence-essentials', 'essence-suite', 'vortex-anticheat', 'baseduels') then
    raise exception 'Unknown product';
  end if;

  insert into public.processed_stripe_events (event_id)
  values (p_event_id)
  on conflict do nothing;
  get diagnostics inserted_event = row_count;

  if inserted_event = 0 then
    return false;
  end if;

  insert into public.store_purchases (
    user_id, sku, stripe_checkout_session_id, stripe_payment_intent_id
  ) values (
    p_user_id, p_sku, p_session_id, p_payment_intent_id
  )
  on conflict (stripe_checkout_session_id) do nothing;

  return true;
end;
$$;

revoke all on function public.fulfill_store_purchase(text, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.fulfill_store_purchase(text, uuid, text, text, text) to service_role;
