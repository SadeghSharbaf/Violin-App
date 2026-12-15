begin;

-- Keep authorized_profiles self-only. Expose just the active peer's name.
create function public.conversation_name() returns text
language sql stable security definer set search_path = '' as $$
  select peer.display_name
  from public.communication_pair() as pair
  join public.authorized_profiles as peer
    on peer.id = case when auth.uid() = pair.student_id
      then pair.instructor_id else pair.student_id end
  where peer.is_active and peer.id <> auth.uid();
$$;

revoke all on function public.conversation_name() from public, anon, authenticated;
grant execute on function public.conversation_name() to authenticated;

commit;
