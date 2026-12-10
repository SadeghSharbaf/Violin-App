begin;

create table public.weekly_lessons (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.authorized_profiles(id),
  instructor_id uuid not null references public.authorized_profiles(id),
  session_week date not null check (extract(dow from session_week) = 0),
  lesson_date date not null,
  status text not null check (status in ('scheduled','draft','completed','canceled')),
  score numeric check (score between 0 and 10 and mod(score * 2, 1) = 0),
  focus text not null default '' check (length(focus) <= 1000),
  notes text not null default '' check (length(notes) <= 4000),
  draft_criticisms jsonb not null default '[]' check (jsonb_typeof(draft_criticisms) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default clock_timestamp(),
  finalized_at timestamptz,
  unique (student_id, session_week),
  unique (id, student_id, instructor_id),
  check (student_id <> instructor_id),
  check ((status = 'completed') = (finalized_at is not null)),
  check (status <> 'completed' or (score is not null and length(btrim(focus)) > 0)),
  check (status not in ('scheduled','canceled') or score is null)
);

create table public.mistakes (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.authorized_profiles(id),
  instructor_id uuid not null references public.authorized_profiles(id),
  title text not null check (length(btrim(title)) between 1 and 120),
  description text not null check (length(btrim(description)) between 1 and 2000),
  category public.practice_category not null,
  instruction text not null default '' check (length(instruction) <= 1000),
  status text not null default 'unresolved' check (status in ('unresolved','in_progress','awaiting_review','resolved')),
  first_observed date not null,
  last_observed date not null check (last_observed >= first_observed),
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, student_id),
  unique (id, student_id, instructor_id),
  check ((status = 'resolved') = (resolved_at is not null))
);

create table public.lesson_criticisms (
  id uuid primary key default gen_random_uuid(),
  lesson_id uuid not null,
  mistake_id uuid not null,
  student_id uuid not null,
  instructor_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 120),
  explanation text not null check (length(btrim(explanation)) between 1 and 2000),
  category public.practice_category not null,
  instruction text not null default '' check (length(instruction) <= 1000),
  created_at timestamptz not null default now(),
  foreign key (lesson_id, student_id, instructor_id) references public.weekly_lessons(id, student_id, instructor_id),
  foreign key (mistake_id, student_id, instructor_id) references public.mistakes(id, student_id, instructor_id)
);
create index lesson_criticisms_lesson on public.lesson_criticisms(lesson_id);
create index lesson_criticisms_mistake on public.lesson_criticisms(mistake_id, lesson_id);

create table public.mistake_observations (
  id uuid primary key default gen_random_uuid(),
  mistake_id uuid not null,
  lesson_id uuid not null,
  student_id uuid not null,
  instructor_id uuid not null,
  created_at timestamptz not null default now(),
  unique (mistake_id, lesson_id),
  foreign key (mistake_id, student_id, instructor_id) references public.mistakes(id, student_id, instructor_id),
  foreign key (lesson_id, student_id, instructor_id) references public.weekly_lessons(id, student_id, instructor_id)
);
create index mistake_observations_lesson on public.mistake_observations(lesson_id);

create table public.mistake_events (
  id uuid primary key default gen_random_uuid(),
  mistake_id uuid not null,
  student_id uuid not null,
  instructor_id uuid not null,
  actor_id uuid not null references public.authorized_profiles(id),
  event_type text not null check (event_type in ('created','observed','started','requested','returned','resolved','reopened','instruction')),
  note text not null default '' check (length(note) <= 1000),
  lesson_id uuid,
  created_at timestamptz not null default now(),
  check (actor_id in (student_id, instructor_id)),
  foreign key (mistake_id, student_id, instructor_id) references public.mistakes(id, student_id, instructor_id),
  foreign key (lesson_id, student_id, instructor_id) references public.weekly_lessons(id, student_id, instructor_id)
);
create index mistake_events_timeline on public.mistake_events(mistake_id, created_at, id);

create table public.corrective_exercises (
  id uuid primary key default gen_random_uuid(),
  mistake_id uuid not null,
  student_id uuid not null,
  instructor_id uuid not null,
  instructor_exercise_id uuid references public.instructor_exercises(id) on delete set null,
  lesson_id uuid,
  title text not null check (length(btrim(title)) between 1 and 120),
  category public.practice_category not null,
  recommended_seconds integer not null check (recommended_seconds between 60 and 28800),
  instructions text not null default '' check (length(instructions) <= 1000),
  created_at timestamptz not null default now(),
  foreign key (mistake_id, student_id, instructor_id) references public.mistakes(id, student_id, instructor_id),
  foreign key (lesson_id, student_id, instructor_id) references public.weekly_lessons(id, student_id, instructor_id),
  unique (id, student_id)
);
create index corrective_exercises_mistake on public.corrective_exercises(mistake_id);

create table public.corrective_plan_items (
  plan_item_id uuid primary key,
  student_id uuid not null,
  corrective_id uuid not null,
  foreign key (plan_item_id, student_id) references public.daily_practice_items(id, student_id) on delete cascade,
  foreign key (corrective_id, student_id) references public.corrective_exercises(id, student_id)
);

alter table public.practice_timers add column mistake_id uuid;
alter table public.practice_timers add foreign key (mistake_id, student_id) references public.mistakes(id, student_id);
alter table public.practice_sessions add column mistake_id uuid;
alter table public.practice_sessions add foreign key (mistake_id, student_id) references public.mistakes(id, student_id);
create index practice_sessions_mistake on public.practice_sessions(mistake_id) where mistake_id is not null;

do $$
declare name text;
begin
  foreach name in array array['weekly_lessons','mistakes','lesson_criticisms','mistake_observations','mistake_events','corrective_exercises','corrective_plan_items'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format('revoke all on public.%I from public, anon, authenticated', name);
    if name = 'corrective_plan_items' then continue; end if;
    execute format('grant select on public.%I to authenticated', name);
    execute format('create policy instructor_read on public.%I for select to authenticated using (instructor_id = (select auth.uid()) and (select public.current_app_role()) = ''instructor'')', name);
    execute format('create policy student_read on public.%I for select to authenticated using (student_id = (select auth.uid()) and (select public.current_app_role()) = ''student'' %s)', name,
      case when name = 'weekly_lessons' then 'and status in (''scheduled'', ''completed'', ''canceled'')' else '' end);
  end loop;
end;
$$;

create function public.capture_practice_mistake() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    new.mistake_id := old.mistake_id;
    return new;
  end if;
  if tg_table_name = 'practice_sessions' then
    select timer.mistake_id into new.mistake_id
      from public.practice_timers timer where timer.id = new.timer_id and timer.student_id = new.student_id;
    if new.mistake_id is not null then return new; end if;
  end if;
  select exercise.mistake_id into new.mistake_id
  from public.corrective_plan_items link
  join public.corrective_exercises exercise on exercise.id = link.corrective_id
  where link.plan_item_id = new.plan_item_id and link.student_id = new.student_id;
  return new;
end;
$$;
create trigger capture_timer_mistake before insert or update on public.practice_timers
for each row execute function public.capture_practice_mistake();
create trigger capture_practice_mistake before insert or update on public.practice_sessions
for each row execute function public.capture_practice_mistake();

create function public.add_corrective_practice(target uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  student uuid := auth.uid();
  today date := (now() at time zone 'Asia/Tehran')::date;
  exercise public.corrective_exercises;
  plan uuid;
  item uuid;
begin
  if public.current_app_role() is distinct from 'student'::public.app_role then raise exception 'student required'; end if;
  select * into strict exercise from public.corrective_exercises where id = target and student_id = student;
  select id into strict plan from public.daily_practice_plans where student_id = student and practice_date = today for update;
  if exists (select 1 from public.practice_timers where student_id = student) then raise exception 'timer active'; end if;
  select daily.id into item from public.daily_practice_items daily
    join public.corrective_plan_items link on link.plan_item_id = daily.id
    where daily.plan_id = plan and daily.is_active and link.corrective_id = target limit 1;
  if item is not null then return item; end if;
  insert into public.daily_practice_items (plan_id, student_id, title, category, planned_seconds, description, position)
    values (plan, student, exercise.title, exercise.category, exercise.recommended_seconds, exercise.instructions,
      (select coalesce(max(position) + 1, 0) from public.daily_practice_items where plan_id = plan))
    returning id into item;
  insert into public.corrective_plan_items values (item, student, target);
  return item;
end;
$$;

create function public.change_mistake(target uuid, action text, note_text text default '', lesson_ref uuid default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  actor_role public.app_role := public.current_app_role();
  row_data public.mistakes;
  next_status text;
  clean_note text := btrim(coalesce(note_text, ''));
begin
  select * into strict row_data from public.mistakes where id = target
    and ((actor_role = 'student' and student_id = actor) or (actor_role = 'instructor' and instructor_id = actor)) for update;
  if lesson_ref is not null and (actor_role <> 'instructor' or not exists (
    select 1 from public.weekly_lessons where id = lesson_ref and student_id = row_data.student_id
      and instructor_id = actor and status = 'completed'
  )) then raise exception 'invalid lesson'; end if;
  next_status := case
    when actor_role = 'student' and action = 'started' and row_data.status = 'unresolved' then 'in_progress'
    when actor_role = 'student' and action = 'requested' and row_data.status = 'in_progress' then 'awaiting_review'
    when actor_role = 'instructor' and action = 'returned' and row_data.status = 'awaiting_review' then 'in_progress'
    when actor_role = 'instructor' and action = 'resolved' and
      (row_data.status = 'awaiting_review' or (row_data.status in ('unresolved','in_progress') and lesson_ref is not null)) then 'resolved'
    when actor_role = 'instructor' and action = 'reopened' and row_data.status = 'resolved' then 'unresolved'
    when actor_role = 'instructor' and action = 'instruction' and clean_note <> '' then row_data.status
  end;
  if next_status is null or length(clean_note) > 1000 then raise exception 'invalid transition or note'; end if;
  update public.mistakes set status = next_status,
    resolved_at = case when action = 'resolved' then now() when next_status = 'resolved' then row_data.resolved_at end,
    instruction = case when actor_role = 'instructor' and clean_note <> '' and action in ('instruction','returned','reopened')
      then clean_note else row_data.instruction end
    where id = target;
  insert into public.mistake_events (mistake_id, student_id, instructor_id, actor_id, event_type, note, lesson_id)
    values (target, row_data.student_id, row_data.instructor_id, actor, action, clean_note, lesson_ref);
end;
$$;

create function public.save_corrective_exercise(target uuid, library_id uuid, seconds integer, technical_note text, new_title text, new_category public.practice_category)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  problem public.mistakes;
  exercise public.instructor_exercises;
  result uuid;
begin
  if public.current_app_role() is distinct from 'instructor'::public.app_role then raise exception 'instructor required'; end if;
  select * into strict problem from public.mistakes where id = target and instructor_id = actor and student_id = public.active_student_id();
  if library_id is null then
    insert into public.instructor_exercises (instructor_id, title, category, instructions)
      values (actor, btrim(new_title), new_category, btrim(coalesce(technical_note, ''))) returning * into exercise;
  else
    select * into strict exercise from public.instructor_exercises where id = library_id and instructor_id = actor;
  end if;
  insert into public.corrective_exercises (mistake_id, student_id, instructor_id, instructor_exercise_id, title, category, recommended_seconds, instructions)
    values (target, problem.student_id, actor, library_id, exercise.title, exercise.category, seconds,
      coalesce(nullif(btrim(technical_note), ''), exercise.instructions)) returning id into result;
  return result;
end;
$$;

create function public.save_weekly_lesson(target uuid, expected_version timestamptz, week_key date, lesson_day date,
  next_state text, overall numeric, priority text, technical_notes text, criticisms jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  student uuid;
  lesson public.weekly_lessons;
  problem public.mistakes;
  exercise public.instructor_exercises;
  entry jsonb;
  criticism_title text;
  criticism_detail text;
  instruction_text text;
  category_value public.practice_category;
  new_problem boolean;
  observed_id uuid;
begin
  if public.current_app_role() is distinct from 'instructor'::public.app_role then raise exception 'instructor required'; end if;
  student := public.active_student_id();
  if student is null or next_state is null or next_state not in ('scheduled','draft','completed','canceled')
    or week_key is null or lesson_day is null or coalesce(jsonb_typeof(criticisms), '') <> 'array' then raise exception 'invalid lesson'; end if;
  if jsonb_array_length(criticisms) > 30 or octet_length(criticisms::text) > 150000 then raise exception 'too many criticisms'; end if;
  if next_state in ('draft','completed') and exists (
    select 1 from jsonb_array_elements(criticisms) as entries(value)
    where jsonb_typeof(value) <> 'object'
      or coalesce(jsonb_typeof(value->'title'), '') <> 'string'
      or coalesce(jsonb_typeof(value->'explanation'), '') <> 'string'
      or coalesce(jsonb_typeof(value->'instruction'), '') <> 'string'
      or coalesce(jsonb_typeof(value->'mistake_id'), '') <> 'string'
      or coalesce(jsonb_typeof(value->'library_id'), '') <> 'string'
      or coalesce(jsonb_typeof(value->'minutes'), '') <> 'number'
      or coalesce(value->>'category', '') not in ('bowing','touch','without_bow','general')
      or length(value->>'title') > 120 or length(value->>'explanation') > 2000 or length(value->>'instruction') > 1000
  ) then raise exception 'invalid criticism'; end if;
  if next_state = 'completed' and (overall is null or jsonb_array_length(criticisms) = 0 or
       lesson_day > (now() at time zone 'Asia/Tehran')::date or coalesce(btrim(priority), '') = '') then
    raise exception 'score, focus and criticism are required for a lesson already held';
  end if;
  if target is not null then
    select * into strict lesson from public.weekly_lessons where id = target and student_id = student and instructor_id = actor for update;
    if lesson.status = 'completed' or lesson.updated_at is distinct from expected_version then raise exception 'lesson changed'; end if;
    if lesson.session_week <> week_key then raise exception 'weekly slot cannot change'; end if;
  else
    insert into public.weekly_lessons (student_id, instructor_id, session_week, lesson_date, status)
      values (student, actor, week_key, lesson_day, 'scheduled') returning * into lesson;
  end if;

  if next_state = 'completed' then
    for entry in select value from jsonb_array_elements(criticisms) loop
      criticism_title := btrim(coalesce(entry->>'title',''));
      criticism_detail := btrim(coalesce(entry->>'explanation',''));
      instruction_text := btrim(coalesce(entry->>'instruction',''));
      category_value := (entry->>'category')::public.practice_category;
      new_problem := nullif(entry->>'mistake_id','') is null;
      if new_problem then
        insert into public.mistakes (student_id, instructor_id, title, description, category, instruction, first_observed, last_observed)
          values (student, actor, criticism_title, criticism_detail, category_value, instruction_text, lesson_day, lesson_day)
          returning * into problem;
      else
        select * into strict problem from public.mistakes
          where id = (entry->>'mistake_id')::uuid and student_id = student and instructor_id = actor for update;
      end if;
      insert into public.lesson_criticisms (lesson_id, mistake_id, student_id, instructor_id, title, explanation, category, instruction)
        values (lesson.id, problem.id, student, actor, criticism_title, criticism_detail, category_value, instruction_text);
      observed_id := null;
      insert into public.mistake_observations (mistake_id, lesson_id, student_id, instructor_id)
        values (problem.id, lesson.id, student, actor)
        on conflict (mistake_id, lesson_id) do nothing returning id into observed_id;
      if observed_id is not null then
        update public.mistakes set first_observed = least(first_observed, lesson_day), last_observed = greatest(last_observed, lesson_day)
          where id = problem.id;
        insert into public.mistake_events (mistake_id, student_id, instructor_id, actor_id, event_type, note, lesson_id)
          values (problem.id, student, actor, actor, case when new_problem then 'created' else 'observed' end, instruction_text, lesson.id);
      end if;
      if instruction_text <> '' and not new_problem then
        update public.mistakes set instruction = instruction_text where id = problem.id;
      end if;
      if nullif(entry->>'library_id','') is not null then
        select * into strict exercise from public.instructor_exercises
          where id = (entry->>'library_id')::uuid and instructor_id = actor;
        insert into public.corrective_exercises (mistake_id, student_id, instructor_id, instructor_exercise_id, lesson_id, title, category, recommended_seconds, instructions)
          values (problem.id, student, actor, exercise.id, lesson.id, exercise.title, exercise.category,
            (entry->>'minutes')::integer * 60, coalesce(nullif(instruction_text, ''), exercise.instructions));
      end if;
    end loop;
    insert into public.instructor_weekly_plans as week_plan (student_id, instructor_id, week_start, focus)
      values (student, actor, week_key + 1, btrim(priority))
      on conflict (student_id, week_start) do update set focus = excluded.focus
      where week_plan.instructor_id = actor;
    if not found then raise exception 'weekly plan has a different instructor'; end if;
  end if;

  update public.weekly_lessons set lesson_date = lesson_day, status = next_state,
    score = case when next_state in ('draft','completed') then overall end,
    focus = case when next_state in ('draft','completed') then btrim(coalesce(priority,'')) else '' end,
    notes = case when next_state in ('draft','completed') then coalesce(technical_notes,'') else '' end,
    draft_criticisms = case when next_state = 'draft' then criticisms else '[]'::jsonb end,
    finalized_at = case when next_state = 'completed' then now() end,
    updated_at = clock_timestamp()
    where id = lesson.id;
  return lesson.id;
end;
$$;

revoke all on function public.capture_practice_mistake() from public, anon, authenticated;
revoke all on function public.add_corrective_practice(uuid), public.change_mistake(uuid,text,text,uuid),
  public.save_corrective_exercise(uuid,uuid,integer,text,text,public.practice_category),
  public.save_weekly_lesson(uuid,timestamptz,date,date,text,numeric,text,text,jsonb) from public, anon, authenticated;
grant execute on function public.add_corrective_practice(uuid), public.change_mistake(uuid,text,text,uuid),
  public.save_corrective_exercise(uuid,uuid,integer,text,text,public.practice_category),
  public.save_weekly_lesson(uuid,timestamptz,date,date,text,numeric,text,text,jsonb) to authenticated;

commit;
