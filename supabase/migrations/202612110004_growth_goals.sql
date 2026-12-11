begin;

-- Nowruz dates from the Persian calendar, 2020 through 2101. The last anchor
-- closes the supported range. Do not silently substitute Gregorian months.
create function public.goal_month_start(day date) returns date
language sql immutable strict set search_path = '' as $$
  with anchors as (
    select unnest(array[
      '2020-03-20', '2021-03-21', '2022-03-21', '2023-03-21', '2024-03-20', '2025-03-21', '2026-03-21', '2027-03-21', 
      '2028-03-20', '2029-03-20', '2030-03-21', '2031-03-21', '2032-03-20', '2033-03-20', '2034-03-21', '2035-03-21', 
      '2036-03-20', '2037-03-20', '2038-03-21', '2039-03-21', '2040-03-20', '2041-03-20', '2042-03-21', '2043-03-21', 
      '2044-03-20', '2045-03-20', '2046-03-21', '2047-03-21', '2048-03-20', '2049-03-20', '2050-03-21', '2051-03-21', 
      '2052-03-20', '2053-03-20', '2054-03-21', '2055-03-21', '2056-03-20', '2057-03-20', '2058-03-21', '2059-03-21', 
      '2060-03-20', '2061-03-20', '2062-03-20', '2063-03-21', '2064-03-20', '2065-03-20', '2066-03-20', '2067-03-21', 
      '2068-03-20', '2069-03-20', '2070-03-20', '2071-03-21', '2072-03-20', '2073-03-20', '2074-03-20', '2075-03-21', 
      '2076-03-20', '2077-03-20', '2078-03-20', '2079-03-21', '2080-03-20', '2081-03-20', '2082-03-20', '2083-03-21', 
      '2084-03-20', '2085-03-20', '2086-03-20', '2087-03-21', '2088-03-20', '2089-03-20', '2090-03-20', '2091-03-21', 
      '2092-03-20', '2093-03-20', '2094-03-20', '2095-03-20', '2096-03-20', '2097-03-20', '2098-03-20', '2099-03-20', 
      '2100-03-21', '2101-03-21']::date[]) as starts
  ), years as (
    select starts, lead(starts) over (order by starts) as ends from anchors
  )
  select starts + case when day - starts < 186 then ((day - starts) / 31) * 31
    else 186 + ((day - starts - 186) / 30) * 30 end
  from years where day >= starts and day < ends;
$$;

create table public.monthly_goals (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.authorized_profiles(id),
  instructor_id uuid not null references public.authorized_profiles(id),
  creator_id uuid not null references public.authorized_profiles(id),
  title text not null check (length(btrim(title)) between 1 and 120),
  description text not null check (length(description) <= 2000),
  category public.practice_category not null,
  starts_on date not null,
  ends_on date not null,
  month_start date not null,
  criteria text not null check (length(criteria) <= 1500),
  target_minutes integer check (target_minutes between 1 and 44640),
  status text not null default 'draft' check (status in ('draft','active','achieved','not_achieved','deferred')),
  review_requested_at timestamptz,
  reviewed_by uuid references public.authorized_profiles(id),
  feedback text not null default '' check (length(feedback) <= 1500),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default clock_timestamp(),
  slot smallint check (slot in (1,2)),
  check (creator_id in (student_id,instructor_id)),
  check (ends_on >= starts_on and public.goal_month_start(starts_on) is not distinct from month_start
    and public.goal_month_start(ends_on) is not distinct from month_start),
  check ((status = 'active') = (slot is not null)),
  check ((status in ('achieved','not_achieved','deferred')) = (completed_at is not null)),
  check (reviewed_by is null or reviewed_by = instructor_id),
  check (status = 'draft' or length(btrim(criteria)) > 0),
  check ((completed_at is not null) = (reviewed_by is not null))
);
create unique index monthly_goals_active_slot on public.monthly_goals(student_id,month_start,slot) where slot is not null;
create index monthly_goals_student_month on public.monthly_goals(student_id,month_start desc);
alter table public.monthly_goals enable row level security;
revoke all on public.monthly_goals from public, anon, authenticated;
grant select on public.monthly_goals to authenticated;
create policy monthly_goal_student_read on public.monthly_goals for select to authenticated using (
  (select public.current_app_role()) = 'student' and student_id = (select auth.uid())
  and (status <> 'draft' or creator_id = (select auth.uid()))
);
create policy monthly_goal_instructor_read on public.monthly_goals for select to authenticated using (
  (select public.current_app_role()) = 'instructor' and instructor_id = (select auth.uid())
  and student_id = (select public.active_student_id())
);

create function public.save_monthly_goal(goal_id uuid, expected_version timestamptz, goal_title text, detail text,
  goal_category public.practice_category, starts date, ends date, success_criteria text, minutes integer)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  role_name public.app_role := public.current_app_role();
  learner uuid;
  teacher uuid;
  goal public.monthly_goals;
begin
  if role_name = 'student' then
    learner := actor;
    select id into teacher from public.authorized_profiles where role = 'instructor' and is_active;
  elsif role_name = 'instructor' then
    learner := public.active_student_id();
    teacher := actor;
  end if;
  if learner is null or teacher is null then raise exception 'authorized pair required'; end if;
  if goal_id is null then
    insert into public.monthly_goals(student_id,instructor_id,creator_id,title,description,category,starts_on,ends_on,month_start,criteria,target_minutes)
      values(learner,teacher,actor,btrim(goal_title),btrim(detail),goal_category,starts,ends,public.goal_month_start(starts),btrim(success_criteria),minutes)
      returning * into goal;
  else
    if role_name is distinct from 'instructor'::public.app_role then raise exception 'instructor required'; end if;
    update public.monthly_goals set title = btrim(goal_title), description = btrim(detail), category = goal_category,
      starts_on = starts, ends_on = ends, month_start = public.goal_month_start(starts), criteria = btrim(success_criteria),
      target_minutes = minutes, updated_at = clock_timestamp()
    where id = goal_id and student_id = learner and instructor_id = teacher and status = 'draft' and updated_at = expected_version
    returning * into strict goal;
  end if;
  return goal.id;
end;
$$;

create function public.act_on_monthly_goal(goal_id uuid, expected_version timestamptz, action_name text, instructor_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  role_name public.app_role := public.current_app_role();
  today date := (now() at time zone 'Asia/Tehran')::date;
  goal public.monthly_goals;
  free_slot smallint;
begin
  select * into strict goal from public.monthly_goals where id = goal_id and updated_at = expected_version
    and ((role_name = 'student' and student_id = actor) or
      (role_name = 'instructor' and instructor_id = actor and student_id = public.active_student_id())) for update;
  if role_name = 'student' and action_name = 'request' and goal.status = 'active' and goal.review_requested_at is null then
    update public.monthly_goals set review_requested_at = now(), updated_at = clock_timestamp() where id = goal.id;
  elsif role_name = 'instructor' and action_name = 'publish' and goal.status = 'draft' and goal.ends_on >= today then
    perform pg_advisory_xact_lock(hashtext(goal.student_id::text), goal.month_start - date '2000-01-01');
    select min(candidate)::smallint into free_slot from generate_series(1,2) as slots(candidate)
    where not exists (select 1 from public.monthly_goals where student_id = goal.student_id and month_start = goal.month_start and slot = candidate);
    if free_slot is null then raise exception 'monthly goal limit reached'; end if;
    update public.monthly_goals set status = 'active', slot = free_slot, updated_at = clock_timestamp() where id = goal.id;
  elsif role_name = 'instructor' and action_name in ('achieved','not_achieved','deferred') and goal.status = 'active' then
    update public.monthly_goals set status = action_name, slot = null, reviewed_by = actor, completed_at = now(),
      feedback = btrim(coalesce(instructor_note, '')), updated_at = clock_timestamp() where id = goal.id;
  else raise exception 'invalid goal transition';
  end if;
end;
$$;

revoke all on function public.goal_month_start(date), public.save_monthly_goal(uuid,timestamptz,text,text,public.practice_category,date,date,text,integer),
  public.act_on_monthly_goal(uuid,timestamptz,text,text) from public, anon, authenticated;
grant execute on function public.save_monthly_goal(uuid,timestamptz,text,text,public.practice_category,date,date,text,integer),
  public.act_on_monthly_goal(uuid,timestamptz,text,text) to authenticated;

-- Historic plans remain readable, while browser writes can affect today's plan only.
create policy current_plan_insert on public.daily_practice_plans as restrictive for insert to authenticated
  with check (practice_date = (now() at time zone 'Asia/Tehran')::date);
create policy current_plan_update on public.daily_practice_plans as restrictive for update to authenticated
  using (practice_date = (now() at time zone 'Asia/Tehran')::date)
  with check (practice_date = (now() at time zone 'Asia/Tehran')::date);
create policy current_plan_delete on public.daily_practice_plans as restrictive for delete to authenticated
  using (practice_date = (now() at time zone 'Asia/Tehran')::date);
create policy current_item_insert on public.daily_practice_items as restrictive for insert to authenticated with check (
  exists (select 1 from public.daily_practice_plans p where p.id = plan_id and p.practice_date = (now() at time zone 'Asia/Tehran')::date)
);
create policy current_item_update on public.daily_practice_items as restrictive for update to authenticated using (
  exists (select 1 from public.daily_practice_plans p where p.id = plan_id and p.practice_date = (now() at time zone 'Asia/Tehran')::date)
) with check (
  exists (select 1 from public.daily_practice_plans p where p.id = plan_id and p.practice_date = (now() at time zone 'Asia/Tehran')::date)
);
create policy current_item_delete on public.daily_practice_items as restrictive for delete to authenticated using (
  exists (select 1 from public.daily_practice_plans p where p.id = plan_id and p.practice_date = (now() at time zone 'Asia/Tehran')::date)
);

commit;
