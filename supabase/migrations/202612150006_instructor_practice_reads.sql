begin;

grant select on public.corrective_plan_items to authenticated;

create policy "Instructor reads active student exercise definitions"
  on public.student_exercises for select to authenticated
  using (student_id = (select public.active_student_id()));

create policy "Instructor reads active student corrective plan links"
  on public.corrective_plan_items for select to authenticated
  using (student_id = (select public.active_student_id()));

commit;
