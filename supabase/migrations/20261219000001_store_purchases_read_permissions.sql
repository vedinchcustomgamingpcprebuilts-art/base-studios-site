-- The authenticated policy still restricts each customer to their own rows.
-- The service_role client in my-downloads needs SELECT to list entitlements.
grant select on table public.store_purchases to authenticated, service_role;
