begin;

create table public.direct_messages (
  id uuid primary key,
  sender_id uuid not null references public.authorized_profiles(id),
  recipient_id uuid not null references public.authorized_profiles(id),
  body text not null check (length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  check (sender_id <> recipient_id)
);
create index direct_messages_history on public.direct_messages(created_at desc,id desc);
create index direct_messages_unread on public.direct_messages(recipient_id) where read_at is null;

create table public.question_threads (
  id uuid primary key,
  student_id uuid not null references public.authorized_profiles(id),
  instructor_id uuid not null references public.authorized_profiles(id),
  author_id uuid not null references public.authorized_profiles(id),
  subject text not null check (length(btrim(subject)) between 1 and 160),
  body text not null check (length(btrim(body)) between 1 and 5000),
  lesson_id uuid references public.weekly_lessons(id),
  exercise_id uuid references public.instructor_exercises(id),
  mistake_id uuid references public.mistakes(id),
  status text not null default 'open' check (status in ('open','answered','closed')),
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  check (student_id <> instructor_id and author_id in (student_id,instructor_id))
);
create table public.question_replies (
  id uuid primary key,
  thread_id uuid not null references public.question_threads(id),
  author_id uuid not null references public.authorized_profiles(id),
  body text not null check (length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz
);
create index question_replies_history on public.question_replies(thread_id,created_at,id);

create table public.instructor_notes (
  id uuid primary key,
  student_id uuid not null references public.authorized_profiles(id),
  instructor_id uuid not null references public.authorized_profiles(id),
  title text not null check (length(btrim(title)) between 1 and 160),
  body text not null check (length(btrim(body)) between 1 and 5000),
  lesson_id uuid references public.weekly_lessons(id),
  exercise_id uuid references public.instructor_exercises(id),
  mistake_id uuid references public.mistakes(id),
  status text not null default 'draft' check (status in ('draft','published','archived')),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  published_at timestamptz,
  read_at timestamptz,
  check ((status = 'draft') = (published_at is null))
);
create index instructor_notes_student on public.instructor_notes(student_id,created_at desc);

create table public.instructor_tasks (
  id uuid primary key,
  student_id uuid not null references public.authorized_profiles(id),
  instructor_id uuid not null references public.authorized_profiles(id),
  title text not null check (length(btrim(title)) between 1 and 120),
  description text not null check (length(description) <= 5000),
  instructions text not null check (length(instructions) <= 5000),
  due_on date,
  estimated_minutes integer check (estimated_minutes between 1 and 480),
  category public.practice_category,
  exercise_id uuid references public.instructor_exercises(id),
  corrective_id uuid references public.corrective_exercises(id),
  mistake_id uuid references public.mistakes(id),
  exercise_title text,
  exercise_category public.practice_category,
  exercise_instructions text,
  exercise_seconds integer check (exercise_seconds between 60 and 28800),
  status text not null default 'assigned' check (status in ('assigned','in_progress','submitted','needs_revision','completed','cancelled')),
  submission text not null default '' check (length(submission) <= 4000),
  feedback text not null default '' check (length(feedback) <= 4000),
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  archived_at timestamptz,
  check (num_nonnulls(exercise_id,corrective_id) <= 1),
  unique (id,student_id)
);
create index instructor_tasks_student on public.instructor_tasks(student_id,created_at desc);
create table public.instructor_task_events (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.instructor_tasks(id),
  actor_id uuid not null references public.authorized_profiles(id),
  action text not null check (action in ('assigned','in_progress','submitted','needs_revision','completed','cancelled','edited','archived')),
  note text not null default '' check (length(note) <= 4000),
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz
);
create index instructor_task_events_history on public.instructor_task_events(task_id,created_at,id);

alter table public.daily_practice_items add column task_id uuid;
alter table public.practice_timers add column task_id uuid;
alter table public.practice_sessions add column task_id uuid;
alter table public.daily_practice_items add foreign key (task_id,student_id) references public.instructor_tasks(id,student_id);
alter table public.practice_timers add foreign key (task_id,student_id) references public.instructor_tasks(id,student_id);
alter table public.practice_sessions add foreign key (task_id,student_id) references public.instructor_tasks(id,student_id);
create index daily_practice_task on public.daily_practice_items(task_id) where task_id is not null;
create index practice_timer_task on public.practice_timers(task_id) where task_id is not null;
create index practice_session_task on public.practice_sessions(task_id) where task_id is not null;

do $$
declare relation text;
begin
  foreach relation in array array['direct_messages','question_threads','question_replies','instructor_notes','instructor_tasks','instructor_task_events'] loop
    execute format('alter table public.%I enable row level security',relation);
    execute format('revoke all on public.%I from public, anon, authenticated',relation);
    execute format('grant select on public.%I to authenticated',relation);
  end loop;
end;
$$;

create policy messages_read on public.direct_messages for select to authenticated using (
  (select public.current_app_role()) is not null and (select auth.uid()) in (sender_id,recipient_id)
);
create policy threads_read on public.question_threads for select to authenticated using (
  ((select public.current_app_role()) = 'student' and student_id = (select auth.uid()))
  or ((select public.current_app_role()) = 'instructor' and instructor_id = (select auth.uid()))
);
create policy replies_read on public.question_replies for select to authenticated using (
  exists (select 1 from public.question_threads q where q.id = thread_id)
);
create policy notes_read on public.instructor_notes for select to authenticated using (
  ((select public.current_app_role()) = 'student' and student_id = (select auth.uid()) and published_at is not null)
  or ((select public.current_app_role()) = 'instructor' and instructor_id = (select auth.uid()))
);
create policy tasks_read on public.instructor_tasks for select to authenticated using (
  ((select public.current_app_role()) = 'student' and student_id = (select auth.uid()))
  or ((select public.current_app_role()) = 'instructor' and instructor_id = (select auth.uid()))
);
create policy task_events_read on public.instructor_task_events for select to authenticated using (
  exists (select 1 from public.instructor_tasks t where t.id = task_id)
);

create function public.communication_pair() returns table (student_id uuid,instructor_id uuid)
language sql stable security definer set search_path = '' as $$
  select s.id,i.id from public.authorized_profiles s cross join public.authorized_profiles i
  where s.role = 'student' and i.role = 'instructor' and s.is_active and i.is_active
    and auth.uid() in (s.id,i.id)
$$;

create function public.validate_communication_links(learner uuid, teacher uuid, lesson_ref uuid, exercise_ref uuid, mistake_ref uuid)
returns void language plpgsql set search_path = '' as $$
begin
  if lesson_ref is not null and not exists (select 1 from public.weekly_lessons
    where id = lesson_ref and student_id = learner and instructor_id = teacher and status = 'completed')
  then raise exception 'invalid lesson link'; end if;
  if exercise_ref is not null and not exists (select 1 from public.instructor_exercises
    where id = exercise_ref and instructor_id = teacher)
  then raise exception 'invalid exercise link'; end if;
  if mistake_ref is not null and not exists (select 1 from public.mistakes
    where id = mistake_ref and student_id = learner and instructor_id = teacher)
  then raise exception 'invalid mistake link'; end if;
end;
$$;

create function public.send_direct_message(record_id uuid, message_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare pair record; actor uuid := auth.uid();
begin
  select * into strict pair from public.communication_pair();
  insert into public.direct_messages(id,sender_id,recipient_id,body) values
    (record_id,actor,case when actor = pair.student_id then pair.instructor_id else pair.student_id end,btrim(message_body))
  on conflict (id) do nothing;
  if not found and not exists (select 1 from public.direct_messages
    where id = record_id and sender_id = actor and body = btrim(message_body))
  then raise exception 'message identity conflict'; end if;
end;
$$;

create function public.write_question(record_id uuid, thread_ref uuid, subject_text text, message_body text,
  lesson_ref uuid, exercise_ref uuid, mistake_ref uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare pair record; actor uuid := auth.uid(); thread public.question_threads;
begin
  select * into strict pair from public.communication_pair();
  if thread_ref is null then
    perform public.validate_communication_links(pair.student_id,pair.instructor_id,lesson_ref,exercise_ref,mistake_ref);
    insert into public.question_threads(id,student_id,instructor_id,author_id,subject,body,lesson_id,exercise_id,mistake_id)
      values(record_id,pair.student_id,pair.instructor_id,actor,btrim(subject_text),btrim(message_body),lesson_ref,exercise_ref,mistake_ref)
      on conflict (id) do nothing;
    if not found and not exists (select 1 from public.question_threads
      where id = record_id and author_id = actor and subject = btrim(subject_text) and body = btrim(message_body))
    then raise exception 'question identity conflict'; end if;
  else
    select * into strict thread from public.question_threads where id = thread_ref
      and student_id = pair.student_id and instructor_id = pair.instructor_id for update;
    if thread.status = 'closed' then raise exception 'question closed'; end if;
    insert into public.question_replies(id,thread_id,author_id,body)
      values(record_id,thread_ref,actor,btrim(message_body)) on conflict (id) do nothing;
    if not found and not exists (select 1 from public.question_replies
      where id = record_id and thread_id = thread_ref and author_id = actor and body = btrim(message_body))
    then raise exception 'reply identity conflict'; end if;
  end if;
end;
$$;

create function public.set_question_status(target uuid, next_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare pair record; actor uuid := auth.uid();
begin
  select * into strict pair from public.communication_pair();
  update public.question_threads set status = next_status where id = target
    and student_id = pair.student_id and instructor_id = pair.instructor_id
    and ((actor = instructor_id and status <> 'closed' and next_status in ('answered','closed'))
      or (actor = student_id and status = 'answered' and next_status = 'open'));
  if not found then raise exception 'invalid question transition'; end if;
end;
$$;

create function public.save_instructor_note(target uuid, version_at timestamptz, operation text, title_text text,
  message_body text, lesson_ref uuid, exercise_ref uuid, mistake_ref uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare pair record; actor uuid := auth.uid();
begin
  select * into strict pair from public.communication_pair();
  if actor <> pair.instructor_id then raise exception 'instructor required'; end if;
  if version_at is null and operation in ('draft','publish') then
    perform public.validate_communication_links(pair.student_id,pair.instructor_id,lesson_ref,exercise_ref,mistake_ref);
    insert into public.instructor_notes(id,student_id,instructor_id,title,body,lesson_id,exercise_id,mistake_id,status,published_at)
      values(target,pair.student_id,actor,btrim(title_text),btrim(message_body),lesson_ref,exercise_ref,mistake_ref,
        case when operation='publish' then 'published' else 'draft' end,case when operation='publish' then clock_timestamp() end)
      on conflict (id) do nothing;
    if not found and not exists(select 1 from public.instructor_notes where id=target and instructor_id=actor)
      then raise exception 'note identity conflict'; end if;
  elsif operation in ('draft','publish') then
    perform public.validate_communication_links(pair.student_id,pair.instructor_id,lesson_ref,exercise_ref,mistake_ref);
    update public.instructor_notes set title=btrim(title_text),body=btrim(message_body),lesson_id=lesson_ref,exercise_id=exercise_ref,
      mistake_id=mistake_ref, status=case when operation='publish' then 'published' else 'draft' end,
      published_at=case when operation='publish' then clock_timestamp() end, updated_at=clock_timestamp()
      where id=target and instructor_id=actor and student_id=pair.student_id and updated_at=version_at and status='draft';
    if not found then raise exception 'note changed'; end if;
  elsif operation='archive' then
    update public.instructor_notes set status='archived',updated_at=clock_timestamp()
      where id=target and instructor_id=actor and student_id=pair.student_id and updated_at=version_at and status='published';
    if not found then raise exception 'note changed'; end if;
  else raise exception 'invalid note operation';
  end if;
end;
$$;

create function public.save_instructor_task(target uuid, version_at timestamptz, title_text text, description_text text,
  instructions_text text, due_date date, minutes integer, category_value public.practice_category,
  exercise_ref uuid, corrective_ref uuid, mistake_ref uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  pair record; actor uuid := auth.uid();
  exercise public.instructor_exercises; correction public.corrective_exercises;
  task public.instructor_tasks;
  linked_mistake uuid := mistake_ref; action_name text;
begin
  select * into strict pair from public.communication_pair();
  if actor <> pair.instructor_id then raise exception 'instructor required'; end if;
  if version_at is null then
    if exercise_ref is not null and corrective_ref is not null then raise exception 'one exercise source required'; end if;
    perform public.validate_communication_links(pair.student_id,pair.instructor_id,null,exercise_ref,mistake_ref);
    if corrective_ref is not null then
      select * into strict correction from public.corrective_exercises where id=corrective_ref
        and student_id=pair.student_id and instructor_id=actor;
      if mistake_ref is not null and mistake_ref <> correction.mistake_id then raise exception 'inconsistent mistake link'; end if;
      linked_mistake := correction.mistake_id;
    elsif exercise_ref is not null then
      select * into strict exercise from public.instructor_exercises where id=exercise_ref and instructor_id=actor;
    end if;
    insert into public.instructor_tasks(id,student_id,instructor_id,title,description,instructions,due_on,estimated_minutes,category,
      exercise_id,corrective_id,mistake_id,exercise_title,exercise_category,exercise_instructions,exercise_seconds)
    values(target,pair.student_id,actor,btrim(title_text),btrim(description_text),btrim(instructions_text),due_date,minutes,category_value,
      exercise_ref,corrective_ref,linked_mistake,coalesce(correction.title,exercise.title),coalesce(correction.category,exercise.category),
      coalesce(correction.instructions,exercise.instructions),correction.recommended_seconds)
    on conflict (id) do nothing;
    if not found then
      if exists(select 1 from public.instructor_tasks where id=target and student_id=pair.student_id and instructor_id=actor
        and (exercise_id,corrective_id,mistake_id) is not distinct from (exercise_ref,corrective_ref,linked_mistake))
      then return; end if;
      raise exception 'task identity conflict';
    end if;
    action_name := 'assigned';
  else
    select * into task from public.instructor_tasks
      where id=target and student_id=pair.student_id and instructor_id=actor and updated_at=version_at
      and status not in ('completed','cancelled') and archived_at is null for update;
    if not found then raise exception 'task changed'; end if;
    if (exercise_ref,corrective_ref,mistake_ref) is distinct from (task.exercise_id,task.corrective_id,task.mistake_id)
    then raise exception 'task exercise and mistake links are immutable'; end if;

    -- Keep the original exercise snapshot with its assignment.
    update public.instructor_tasks set title=btrim(title_text),description=btrim(description_text),instructions=btrim(instructions_text),
      due_on=due_date,estimated_minutes=minutes,category=category_value,updated_at=clock_timestamp()
      where id=task.id;
    action_name := 'edited';
  end if;
  insert into public.instructor_task_events(task_id,actor_id,action) values(target,actor,action_name);
end;
$$;

create function public.act_on_instructor_task(target uuid, version_at timestamptz, next_status text, message_body text)
returns void language plpgsql security definer set search_path = '' as $$
declare pair record; actor uuid := auth.uid(); task public.instructor_tasks; clean text := btrim(coalesce(message_body,''));
begin
  select * into strict pair from public.communication_pair();
  select * into strict task from public.instructor_tasks where id=target and student_id=pair.student_id
    and instructor_id=pair.instructor_id and updated_at=version_at and archived_at is null for update;
  if actor=task.student_id and ((next_status='in_progress' and task.status in ('assigned','needs_revision'))
    or (next_status='submitted' and task.status='in_progress')) then
    update public.instructor_tasks set status=next_status,updated_at=clock_timestamp(),
      submission=case when next_status='submitted' then clean else submission end where id=target;
  elsif actor=task.instructor_id and ((next_status in ('completed','needs_revision') and task.status='submitted')
    or (next_status='cancelled' and task.status not in ('completed','cancelled'))) then
    update public.instructor_tasks set status=next_status,updated_at=clock_timestamp(),feedback=clean where id=target;
  elsif actor=task.instructor_id and next_status='archived' and task.status in ('completed','cancelled') then
    update public.instructor_tasks set archived_at=clock_timestamp(),updated_at=clock_timestamp() where id=target;
  else raise exception 'invalid task transition';
  end if;
  insert into public.instructor_task_events(task_id,actor_id,action,note) values(target,actor,next_status,clean);
end;
$$;

-- Authenticated writes may edit the student's plan, but only the assignment RPC can attach a task.
create function public.protect_daily_task_link() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op='INSERT' and current_user in ('authenticated','anon') and new.task_id is not null
  then raise exception 'use assignment function'; end if;
  if tg_op='UPDATE' then
    if new.task_id is distinct from old.task_id or (old.task_id is not null
      and (new.student_id,new.plan_id,new.exercise_id) is distinct from (old.student_id,old.plan_id,old.exercise_id))
    then raise exception 'immutable task plan link'; end if;
  end if;
  return new;
end;
$$;
create trigger protect_daily_task_link before insert or update on public.daily_practice_items
for each row execute function public.protect_daily_task_link();

create function public.ensure_today_practice_plan(expected_date date) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  student uuid := auth.uid();
  today date := (now() at time zone 'Asia/Tehran')::date;
  plan uuid;
begin
  if public.current_app_role() is distinct from 'student'::public.app_role
  then raise exception 'student required'; end if;
  if expected_date is distinct from today then raise exception 'only today can be initialized'; end if;

  insert into public.daily_practice_plans(student_id,practice_date) values(student,today)
    on conflict (student_id,practice_date) do nothing returning id into plan;
  if found then
    perform public.restore_default_daily_plan(plan);
  else
    select id into strict plan from public.daily_practice_plans where student_id=student and practice_date=today;
  end if;
  return plan;
end;
$$;

create function public.add_task_practice(target uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  pair record; actor uuid := auth.uid(); task public.instructor_tasks;
  today date := (now() at time zone 'Asia/Tehran')::date; plan uuid; item uuid;
begin
  select * into strict pair from public.communication_pair();
  if actor <> pair.student_id then raise exception 'student required'; end if;
  select * into strict task from public.instructor_tasks where id=target and student_id=actor and instructor_id=pair.instructor_id
    and status in ('assigned','in_progress','needs_revision') and exercise_title is not null for share;
  plan := public.ensure_today_practice_plan(today);
  perform 1 from public.daily_practice_plans where id=plan and student_id=actor for update;
  if not found then raise exception 'daily plan unavailable'; end if;
  if exists(select 1 from public.practice_timers where student_id=actor) then raise exception 'timer active'; end if;
  select id into item from public.daily_practice_items where plan_id=plan and task_id=target and is_active limit 1;
  if item is not null then return item; end if;
  insert into public.daily_practice_items(plan_id,student_id,title,category,planned_seconds,description,position,task_id)
  values(plan,actor,task.exercise_title,coalesce(task.exercise_category,task.category,'general'),
    coalesce(task.estimated_minutes*60,task.exercise_seconds,600),left(concat_ws(E'\n\n',nullif(task.exercise_instructions,''),nullif(task.instructions,'')),1000),
    (select coalesce(max(position)+1,0) from public.daily_practice_items where plan_id=plan),target)
  returning id into item;
  if task.corrective_id is not null then
    insert into public.corrective_plan_items(plan_item_id,student_id,corrective_id) values(item,actor,task.corrective_id);
  end if;
  return item;
end;
$$;

-- Keep Phase 03 mistake capture in place. Timer completions inherit the timer snapshot.
create function public.capture_practice_task() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  timer public.practice_timers;
  item public.daily_practice_items;
begin
  if tg_op='UPDATE' then
    if new.task_id is distinct from old.task_id then raise exception 'immutable practice task link'; end if;
    if tg_table_name='practice_sessions' then
      if new.timer_id is distinct from old.timer_id then raise exception 'immutable session timer link'; end if;
    end if;
    if (new.student_id,new.plan_item_id,new.exercise_id) is distinct from (old.student_id,old.plan_item_id,old.exercise_id) then
      if old.task_id is not null or exists(select 1 from public.daily_practice_items p
        where p.id=new.plan_item_id and p.student_id=new.student_id and p.task_id is not null)
      then raise exception 'immutable practice task link'; end if;
    end if;
    new.task_id := old.task_id;
    return new;
  end if;

  new.task_id := null;
  if tg_table_name='practice_sessions' then
    if new.timer_id is not null then
      select * into timer from public.practice_timers t where t.id=new.timer_id and t.student_id=new.student_id for share;
      if not found then raise exception 'practice timer unavailable'; end if;
      if (new.plan_item_id,new.exercise_id) is distinct from (timer.plan_item_id,timer.exercise_id)
      then raise exception 'practice session must match its timer'; end if;
      new.task_id := timer.task_id;
      if timer.mistake_id is not null then new.mistake_id := timer.mistake_id; end if;
      return new;
    end if;
  end if;

  select * into item from public.daily_practice_items p where p.id=new.plan_item_id and p.student_id=new.student_id;
  if item.task_id is not null then
    if new.exercise_id is distinct from item.exercise_id then raise exception 'practice exercise must match its task plan item'; end if;
    new.task_id := item.task_id;
    if new.mistake_id is null then
      select t.mistake_id into new.mistake_id from public.instructor_tasks t where t.id=item.task_id and t.student_id=new.student_id;
    end if;
  end if;
  return new;
end;
$$;
create trigger zz_capture_practice_task before insert or update on public.practice_timers for each row execute function public.capture_practice_task();
create trigger zz_capture_practice_task before insert or update on public.practice_sessions for each row execute function public.capture_practice_task();

create function public.read_communication(section text, ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare pair record; actor uuid := auth.uid();
begin
  select * into strict pair from public.communication_pair();
  if coalesce(cardinality(ids),0)>250 then raise exception 'too many read receipts'; end if;
  if section='chat' then
    update public.direct_messages set read_at=clock_timestamp()
      where id=any(ids) and recipient_id=actor and read_at is null;
  elsif section='questions' then
    update public.question_threads set read_at=clock_timestamp() where id=any(ids) and author_id<>actor
      and student_id=pair.student_id and instructor_id=pair.instructor_id and read_at is null;
    update public.question_replies r set read_at=clock_timestamp() where r.id=any(ids) and r.author_id<>actor and r.read_at is null
      and exists(select 1 from public.question_threads t where t.id=r.thread_id and t.student_id=pair.student_id and t.instructor_id=pair.instructor_id);
  elsif section='notes' and actor=pair.student_id then
    update public.instructor_notes set read_at=clock_timestamp()
      where id=any(ids) and student_id=actor and instructor_id=pair.instructor_id and published_at is not null and read_at is null;
  elsif section='tasks' then
    update public.instructor_task_events e set read_at=clock_timestamp() where e.id=any(ids) and e.actor_id<>actor and e.read_at is null
      and exists(select 1 from public.instructor_tasks t where t.id=e.task_id and t.student_id=pair.student_id and t.instructor_id=pair.instructor_id);
  else raise exception 'invalid receipt';
  end if;
end;
$$;

create function public.communication_unread()
returns table(chat integer,questions integer,notes integer,tasks integer)
language sql stable security invoker set search_path = '' as $$
  select
    (select count(*)::integer from public.direct_messages where recipient_id=auth.uid() and read_at is null),
    (select count(*)::integer from public.question_threads where author_id<>auth.uid() and read_at is null)
      +(select count(*)::integer from public.question_replies where author_id<>auth.uid() and read_at is null),
    (select count(*)::integer from public.instructor_notes where student_id=auth.uid() and published_at is not null and read_at is null),
    (select count(*)::integer from public.instructor_task_events where actor_id<>auth.uid() and read_at is null)
$$;

revoke all on function public.communication_pair(),public.validate_communication_links(uuid,uuid,uuid,uuid,uuid),
  public.protect_daily_task_link(),public.capture_practice_task() from public,anon,authenticated;
revoke all on function public.send_direct_message(uuid,text),public.write_question(uuid,uuid,text,text,uuid,uuid,uuid),
  public.set_question_status(uuid,text),public.save_instructor_note(uuid,timestamptz,text,text,text,uuid,uuid,uuid),
  public.save_instructor_task(uuid,timestamptz,text,text,text,date,integer,public.practice_category,uuid,uuid,uuid),
  public.act_on_instructor_task(uuid,timestamptz,text,text),public.ensure_today_practice_plan(date),public.add_task_practice(uuid),
  public.read_communication(text,uuid[]),public.communication_unread() from public,anon,authenticated;
grant execute on function public.send_direct_message(uuid,text),public.write_question(uuid,uuid,text,text,uuid,uuid,uuid),
  public.set_question_status(uuid,text),public.save_instructor_note(uuid,timestamptz,text,text,text,uuid,uuid,uuid),
  public.save_instructor_task(uuid,timestamptz,text,text,text,date,integer,public.practice_category,uuid,uuid,uuid),
  public.act_on_instructor_task(uuid,timestamptz,text,text),public.ensure_today_practice_plan(date),public.add_task_practice(uuid),
  public.read_communication(text,uuid[]),public.communication_unread() to authenticated;

commit;
