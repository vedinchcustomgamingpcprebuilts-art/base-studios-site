alter table public.store_license_ip_bindings
  drop constraint if exists store_license_ip_bindings_product_check;

alter table public.store_license_ip_bindings
  add constraint store_license_ip_bindings_product_check
  check (product in ('essencecore', 'essenceessentials', 'vortex-anticheat', 'essenceteams'));

create or replace function public.bind_store_license_ip(
  p_license_ref text,
  p_product text,
  p_client_ip inet
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  stored_ip inet;
begin
  if p_license_ref is null or char_length(p_license_ref) < 3 or char_length(p_license_ref) > 200 then
    raise exception 'Invalid license reference';
  end if;
  if p_product not in ('essencecore', 'essenceessentials', 'vortex-anticheat', 'essenceteams') then
    raise exception 'Unknown product';
  end if;
  if p_client_ip is null then
    raise exception 'Client IP is required';
  end if;

  insert into public.store_license_ip_bindings (license_ref, product, bound_ip)
  values (p_license_ref, p_product, p_client_ip)
  on conflict (license_ref) do nothing;

  select binding.bound_ip
  into stored_ip
  from public.store_license_ip_bindings as binding
  where binding.license_ref = p_license_ref
    and binding.product = p_product;

  if not found then
    raise exception 'License reference product mismatch';
  end if;

  return stored_ip = p_client_ip;
end;
$$;

revoke all on function public.bind_store_license_ip(text, text, inet) from public, anon, authenticated;
grant execute on function public.bind_store_license_ip(text, text, inet) to service_role;

alter table public.store_purchases
  drop constraint if exists store_purchases_sku_check;

alter table public.store_purchases
  add constraint store_purchases_sku_check
  check (sku in ('essencecore', 'essence-essentials', 'essence-suite', 'vortex-anticheat', 'baseduels', 'essenceteams'));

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
  if p_sku not in ('essencecore', 'essence-essentials', 'essence-suite', 'vortex-anticheat', 'baseduels', 'essenceteams') then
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

