begin;

create type public.app_role as enum ('student', 'instructor');

create table public.authorized_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 100),
  role public.app_role not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.authorized_profiles enable row level security;

revoke all on table public.authorized_profiles from public, anon, authenticated;
grant select on table public.authorized_profiles to authenticated;

create policy "Active users can read their own profile"
  on public.authorized_profiles
  for select
  to authenticated
  using (id = (select auth.uid()) and is_active);

create function public.current_app_role()
returns public.app_role
language sql
stable
security invoker
set search_path = ''
as $$
  select profile.role
  from public.authorized_profiles as profile
  where profile.id = (select auth.uid()) and profile.is_active;
$$;

revoke all on function public.current_app_role() from public, anon, authenticated;
grant execute on function public.current_app_role() to authenticated;

commit;
