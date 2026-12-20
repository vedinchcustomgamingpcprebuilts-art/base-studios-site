create table if not exists public.baseduels_license_ip_bindings (
  license_ref text primary key check (char_length(license_ref) between 3 and 200),
  bound_ip inet not null,
  bound_at timestamptz not null default now()
);

alter table public.baseduels_license_ip_bindings enable row level security;
revoke all privileges on table public.baseduels_license_ip_bindings from public, anon, authenticated;
grant select, insert on table public.baseduels_license_ip_bindings to service_role;

create or replace function public.bind_baseduels_license_ip(
  p_license_ref text,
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
  if p_client_ip is null then
    raise exception 'Client IP is required';
  end if;

  insert into public.baseduels_license_ip_bindings (license_ref, bound_ip)
  values (p_license_ref, p_client_ip)
  on conflict (license_ref) do nothing;

  select binding.bound_ip
  into stored_ip
  from public.baseduels_license_ip_bindings as binding
  where binding.license_ref = p_license_ref;

  return stored_ip = p_client_ip;
end;
$$;

revoke all on function public.bind_baseduels_license_ip(text, inet) from public, anon, authenticated;
grant execute on function public.bind_baseduels_license_ip(text, inet) to service_role;
