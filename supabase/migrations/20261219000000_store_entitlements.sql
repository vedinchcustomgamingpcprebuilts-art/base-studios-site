create table if not exists public.store_purchases (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  sku text not null check (sku in ('essencecore', 'vortex-anticheat')),
  stripe_checkout_session_id text not null unique,
  stripe_payment_intent_id text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists store_purchases_user_active_idx
  on public.store_purchases (user_id, active);

create table if not exists public.processed_stripe_events (
  event_id text primary key,
  processed_at timestamptz not null default now()
);

alter table public.store_purchases enable row level security;
alter table public.processed_stripe_events enable row level security;

drop policy if exists "Buyers can view their own purchases" on public.store_purchases;
create policy "Buyers can view their own purchases"
  on public.store_purchases for select to authenticated
  using (auth.uid() = user_id);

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
  if p_sku not in ('essencecore', 'vortex-anticheat') then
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

create or replace function public.revoke_refunded_purchase(
  p_event_id text,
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
  insert into public.processed_stripe_events (event_id)
  values (p_event_id)
  on conflict do nothing;
  get diagnostics inserted_event = row_count;

  if inserted_event = 0 then
    return false;
  end if;

  update public.store_purchases
  set active = false
  where stripe_payment_intent_id = p_payment_intent_id;

  return true;
end;
$$;

revoke all on function public.fulfill_store_purchase(text, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.fulfill_store_purchase(text, uuid, text, text, text) to service_role;
revoke all on function public.revoke_refunded_purchase(text, text) from public, anon, authenticated;
grant execute on function public.revoke_refunded_purchase(text, text) to service_role;
