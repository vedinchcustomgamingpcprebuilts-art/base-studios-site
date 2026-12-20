do $$
declare
  target_user_id uuid;
begin
  select id
  into target_user_id
  from auth.users
  where lower(email) = lower('__STORE_OWNER_EMAIL__')
  limit 1;

  if target_user_id is null then
    raise exception 'Store owner email is not registered in Supabase Auth';
  end if;

  insert into public.store_admins (user_id, role)
  values (target_user_id, 'super_admin')
  on conflict (user_id) do update set role = excluded.role;
end;
$$;
