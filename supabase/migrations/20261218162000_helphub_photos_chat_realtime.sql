do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'messages'
  ) then
    execute 'alter publication supabase_realtime add table public.messages';
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'snapshots'
  ) then
    execute 'alter publication supabase_realtime add table public.snapshots';
  end if;
end;
$$;

create policy "session members can delete active session photos"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'helphub-session-photos'
    and exists (
      select 1
      from public.sessions s
      where s.id::text = (storage.foldername(name))[1]
        and s.status = 'active'
        and (
          s.clinician_id = (select auth.uid())
          or s.specialist_id = (select auth.uid())
        )
    )
  );
