alter table public.store_purchases
  add column if not exists paid_amount bigint,
  add column if not exists currency text,
  add column if not exists paid_at timestamptz,
  add column if not exists refunded_amount bigint not null default 0,
  add column if not exists refund_status text not null default 'unknown',
  add column if not exists dispute_status text,
  add column if not exists payment_synced_at timestamptz;

create unique index if not exists store_purchases_payment_intent_unique
  on public.store_purchases (stripe_payment_intent_id) where stripe_payment_intent_id is not null;

-- Only the service role may call this function. The Edge Function checks the owner role first.
create or replace function public.owner_purchase_history(p_before bigint, p_limit integer)
returns table (
  id bigint, user_id uuid, buyer_email text, sku text, active boolean,
  created_at timestamptz, paid_at timestamptz, paid_amount bigint, currency text,
  refunded_amount bigint, refund_status text, dispute_status text,
  payment_synced_at timestamptz, stripe_checkout_session_id text, stripe_payment_intent_id text
)
language sql security definer set search_path = '' as $$
  select p.id, p.user_id, u.email::text, p.sku, p.active, p.created_at, p.paid_at,
    p.paid_amount, p.currency, p.refunded_amount, p.refund_status, p.dispute_status,
    p.payment_synced_at, p.stripe_checkout_session_id, p.stripe_payment_intent_id
  from public.store_purchases p join auth.users u on u.id = p.user_id
  where p_before is null or p.id < p_before
  order by p.id desc limit least(greatest(p_limit, 1), 51);
$$;
revoke all on function public.owner_purchase_history(bigint, integer) from public, anon, authenticated;
grant execute on function public.owner_purchase_history(bigint, integer) to service_role;
