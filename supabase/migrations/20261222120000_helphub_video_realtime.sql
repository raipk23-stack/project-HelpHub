drop policy if exists "session members can use video broadcasts" on realtime.messages;

create policy "session members can use video broadcasts"
  on realtime.messages
  for all
  to authenticated
  using (
    realtime.topic() like 'session-video:%'
    and exists (
      select 1
      from public.sessions s
      where s.id::text = split_part(realtime.topic(), ':', 2)
        and (
          s.clinician_id = (select auth.uid())
          or s.specialist_id = (select auth.uid())
        )
    )
  )
  with check (
    realtime.topic() like 'session-video:%'
    and exists (
      select 1
      from public.sessions s
      where s.id::text = split_part(realtime.topic(), ':', 2)
        and (
          s.clinician_id = (select auth.uid())
          or s.specialist_id = (select auth.uid())
        )
    )
  );
