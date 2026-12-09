begin;

create type public.practice_category as enum ('bowing', 'touch', 'without_bow', 'general');
create type public.missed_practice_reason as enum (
  'time', 'fatigue', 'busy', 'motivation', 'planned_rest', 'illness', 'other'
);

create function public.active_student_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select profile.id
  from public.authorized_profiles as profile
  where profile.role = 'student'::public.app_role and profile.is_active
    and (select public.current_app_role()) = 'instructor'::public.app_role;
$$;

revoke all on function public.active_student_id() from public, anon, authenticated;
grant execute on function public.active_student_id() to authenticated;

create table public.student_exercises (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.authorized_profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  category public.practice_category not null default 'general',
  description text not null default '' check (char_length(description) <= 1000),
  created_at timestamptz not null default now(),
  unique (id, student_id)
);

create table public.instructor_exercises (
  id uuid primary key default gen_random_uuid(),
  instructor_id uuid not null references public.authorized_profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  category public.practice_category not null default 'general',
  instructions text not null default '' check (char_length(instructions) <= 1000),
  created_at timestamptz not null default now()
);

create table public.daily_practice_plans (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.authorized_profiles(id) on delete cascade,
  practice_date date not null,
  created_at timestamptz not null default now(),
  unique (student_id, practice_date),
  unique (id, student_id)
);

create table public.daily_practice_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null,
  student_id uuid not null references public.authorized_profiles(id) on delete cascade,
  exercise_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  category public.practice_category not null default 'general',
  planned_seconds integer not null check (planned_seconds between 60 and 28800),
  description text not null default '' check (char_length(description) <= 1000),
  position integer not null check (position >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (plan_id, student_id) references public.daily_practice_plans(id, student_id) on delete cascade,
  foreign key (exercise_id, student_id) references public.student_exercises(id, student_id) on delete set null (exercise_id),
  unique (id, student_id)
);

create table public.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.authorized_profiles(id) on delete cascade,
  plan_item_id uuid,
  timer_id uuid unique,
  exercise_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  category public.practice_category not null default 'general',
  duration_seconds integer not null check (duration_seconds between 1 and 86400),
  practiced_at timestamptz not null default now(),
  self_assessment integer check (self_assessment between 1 and 5),
  notes text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  foreign key (plan_item_id, student_id) references public.daily_practice_items(id, student_id) on delete set null (plan_item_id),
  foreign key (exercise_id, student_id) references public.student_exercises(id, student_id) on delete set null (exercise_id)
);

create table public.practice_timers (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.authorized_profiles(id) on delete cascade,
  plan_item_id uuid,
  exercise_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  category public.practice_category not null default 'general',
  planned_seconds integer not null check (planned_seconds between 60 and 28800),
  started_at timestamptz,
  accumulated_seconds integer not null default 0 check (accumulated_seconds >= 0),
  is_running boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (plan_item_id, student_id) references public.daily_practice_items(id, student_id) on delete set null (plan_item_id),
  foreign key (exercise_id, student_id) references public.student_exercises(id, student_id) on delete set null (exercise_id)
);

create unique index practice_timers_one_per_student on public.practice_timers(student_id);
create index daily_practice_plans_student_date on public.daily_practice_plans(student_id, practice_date desc);
create index daily_practice_items_plan_position on public.daily_practice_items(plan_id, position);
create index daily_practice_items_student on public.daily_practice_items(student_id);
create index daily_practice_items_exercise_student on public.daily_practice_items(exercise_id, student_id) where exercise_id is not null;
create index practice_sessions_student_date on public.practice_sessions(student_id, practiced_at desc);
create index practice_sessions_item on public.practice_sessions(plan_item_id);
create index practice_sessions_exercise on public.practice_sessions(exercise_id) where exercise_id is not null;
create index practice_timers_plan_item on public.practice_timers(plan_item_id) where plan_item_id is not null;
create index practice_timers_exercise on public.practice_timers(exercise_id) where exercise_id is not null;
create index student_exercises_student on public.student_exercises(student_id);
create index instructor_exercises_instructor on public.instructor_exercises(instructor_id);

create table public.instructor_weekly_plans (
  id uuid primary key default gen_random_uuid(),
  instructor_id uuid not null references public.authorized_profiles(id) on delete cascade,
  student_id uuid not null references public.authorized_profiles(id) on delete cascade,
  week_start date not null,
  focus text not null default '' check (char_length(focus) <= 1000),
  created_at timestamptz not null default now(),
  unique (student_id, week_start),
  unique (id, student_id),
  check (instructor_id <> student_id)
);

create table public.instructor_weekly_plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null,
  student_id uuid not null references public.authorized_profiles(id) on delete cascade,
  instructor_exercise_id uuid references public.instructor_exercises(id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  category public.practice_category not null default 'general',
  recommended_seconds integer not null check (recommended_seconds between 60 and 28800),
  instructions text not null default '' check (char_length(instructions) <= 1000),
  position integer not null check (position >= 0),
  foreign key (plan_id, student_id) references public.instructor_weekly_plans(id, student_id) on delete cascade
);

create table public.missed_practice_days (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.authorized_profiles(id) on delete cascade,
  practice_date date not null,
  reason public.missed_practice_reason not null,
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (student_id, practice_date)
);

create index instructor_weekly_plans_student_week on public.instructor_weekly_plans(student_id, week_start desc);
create index instructor_weekly_plans_instructor on public.instructor_weekly_plans(instructor_id);
create index instructor_weekly_items_plan_position on public.instructor_weekly_plan_items(plan_id, position);
create index instructor_weekly_items_student on public.instructor_weekly_plan_items(student_id);
create index instructor_weekly_items_exercise on public.instructor_weekly_plan_items(instructor_exercise_id)
  where instructor_exercise_id is not null;
create index missed_practice_days_student_date on public.missed_practice_days(student_id, practice_date desc);

create function public.reject_missed_day_with_practice()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.practice_sessions as session
    where session.student_id = new.student_id
      and (session.practiced_at at time zone 'Asia/Tehran')::date = new.practice_date
  ) then
    raise exception 'A day with recorded practice cannot be marked as missed';
  end if;
  return new;
end;
$$;

create trigger missed_day_requires_no_practice
before insert or update on public.missed_practice_days
for each row execute function public.reject_missed_day_with_practice();

create function public.clear_missed_day_after_practice()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.missed_practice_days as missed
  where missed.student_id = new.student_id
    and missed.practice_date = (new.practiced_at at time zone 'Asia/Tehran')::date;
  return new;
end;
$$;

create trigger practice_clears_missed_day
after insert or update of student_id, practiced_at on public.practice_sessions
for each row execute function public.clear_missed_day_after_practice();

revoke all on function public.reject_missed_day_with_practice() from public, anon, authenticated;
revoke all on function public.clear_missed_day_after_practice() from public, anon, authenticated;

create function public.restore_default_daily_plan(target_plan_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if (select public.current_app_role()) is distinct from 'student'::public.app_role then
    raise exception 'Only the student can restore a daily plan';
  end if;

  update public.daily_practice_items
  set is_active = false
  where plan_id = target_plan_id and student_id = (select auth.uid());

  if not found then
    if not exists (
      select 1 from public.daily_practice_plans
      where id = target_plan_id and student_id = (select auth.uid())
    ) then
      raise exception 'Daily plan is not available';
    end if;
  end if;

  insert into public.daily_practice_items
    (plan_id, student_id, title, category, planned_seconds, position)
  values
    (target_plan_id, (select auth.uid()), 'تمرین تاچ', 'touch', 600, 0),
    (target_plan_id, (select auth.uid()), 'تمرین تمرکزی', 'general', 1200, 1),
    (target_plan_id, (select auth.uid()), 'نواختن با ملودی', 'general', 600, 2);
end;
$$;

revoke all on function public.restore_default_daily_plan(uuid) from public, anon, authenticated;
grant execute on function public.restore_default_daily_plan(uuid) to authenticated;

alter table public.student_exercises enable row level security;
alter table public.instructor_exercises enable row level security;
alter table public.daily_practice_plans enable row level security;
alter table public.daily_practice_items enable row level security;
alter table public.practice_sessions enable row level security;
alter table public.practice_timers enable row level security;
alter table public.instructor_weekly_plans enable row level security;
alter table public.instructor_weekly_plan_items enable row level security;
alter table public.missed_practice_days enable row level security;

revoke all on public.student_exercises, public.instructor_exercises, public.daily_practice_plans,
  public.daily_practice_items, public.practice_sessions, public.practice_timers,
  public.instructor_weekly_plans, public.instructor_weekly_plan_items, public.missed_practice_days
from public, anon, authenticated;

grant select, insert, update, delete on public.student_exercises, public.daily_practice_plans,
  public.daily_practice_items, public.practice_sessions, public.practice_timers, public.missed_practice_days
to authenticated;
grant select on public.instructor_exercises, public.instructor_weekly_plans, public.instructor_weekly_plan_items
to authenticated;
grant insert, update, delete on public.instructor_exercises, public.instructor_weekly_plans,
  public.instructor_weekly_plan_items to authenticated;

create policy "Student owns personal exercises"
  on public.student_exercises for all to authenticated
  using (student_id = (select auth.uid()) and (select public.current_app_role()) = 'student'::public.app_role)
  with check (student_id = (select auth.uid()) and (select public.current_app_role()) = 'student'::public.app_role);

create policy "Instructor manages reusable exercises"
  on public.instructor_exercises for all to authenticated
  using (instructor_id = (select auth.uid()) and (select public.current_app_role()) = 'instructor'::public.app_role)
  with check (instructor_id = (select auth.uid()) and (select public.current_app_role()) = 'instructor'::public.app_role);

create policy "Authorized users read student exercises"
  on public.instructor_exercises for select to authenticated
  using ((select public.current_app_role()) = 'student'::public.app_role);

create policy "Student manages own daily plans"
  on public.daily_practice_plans for all to authenticated
  using (student_id = (select auth.uid()) and (select public.current_app_role()) = 'student'::public.app_role)
  with check (student_id = (select auth.uid()) and (select public.current_app_role()) = 'student'::public.app_role);

create policy "Student manages own plan items"
  on public.daily_practice_items for all to authenticated
  using (student_id = (select auth.uid()) and (select public.current_app_role()) = 'student'::public.app_role)
  with check (student_id = (select auth.uid()) and (select public.current_app_role()) = 'student'::public.app_role);

create policy "Instructor reads student plans"
  on public.daily_practice_plans for select to authenticated
  using (student_id = (select public.active_student_id()));

create policy "Instructor reads student plan items"
  on public.daily_practice_items for select to authenticated
  using (student_id = (select public.active_student_id()));

create policy "Student manages own sessions"
  on public.practice_sessions for all to authenticated
  using (student_id = (select auth.uid()) and (select public.current_app_role()) = 'student'::public.app_role)
  with check (student_id = (select auth.uid()) and (select public.current_app_role()) = 'student'::public.app_role);

create policy "Instructor reads student sessions"
  on public.practice_sessions for select to authenticated
  using (student_id = (select public.active_student_id()));

create policy "Student manages own timer"
  on public.practice_timers for all to authenticated
  using (student_id = (select auth.uid()) and (select public.current_app_role()) = 'student'::public.app_role)
  with check (student_id = (select auth.uid()) and (select public.current_app_role()) = 'student'::public.app_role);

create policy "Student reads own recommendations"
  on public.instructor_weekly_plans for select to authenticated
  using (student_id = (select auth.uid()) and (select public.current_app_role()) = 'student'::public.app_role);

create policy "Instructor manages recommendations"
  on public.instructor_weekly_plans for all to authenticated
  using (instructor_id = (select auth.uid()) and student_id = (select public.active_student_id())
    and (select public.current_app_role()) = 'instructor'::public.app_role)
  with check (instructor_id = (select auth.uid()) and student_id = (select public.active_student_id())
    and (select public.current_app_role()) = 'instructor'::public.app_role);

create policy "Student reads own recommendation items"
  on public.instructor_weekly_plan_items for select to authenticated
  using (student_id = (select auth.uid()) and (select public.current_app_role()) = 'student'::public.app_role);

create policy "Instructor manages recommendation items"
  on public.instructor_weekly_plan_items for all to authenticated
  using (student_id = (select public.active_student_id())
    and (select public.current_app_role()) = 'instructor'::public.app_role)
  with check (student_id = (select public.active_student_id())
    and (select public.current_app_role()) = 'instructor'::public.app_role);

create policy "Student manages own missed days"
  on public.missed_practice_days for all to authenticated
  using (student_id = (select auth.uid()) and (select public.current_app_role()) = 'student'::public.app_role)
  with check (student_id = (select auth.uid()) and (select public.current_app_role()) = 'student'::public.app_role);

create policy "Instructor reads student missed days"
  on public.missed_practice_days for select to authenticated
  using (student_id = (select public.active_student_id()));

commit;
