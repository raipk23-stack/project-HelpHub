create type public.app_role as enum ('clinician', 'specialist');
create type public.session_status as enum ('waiting', 'active', 'closed');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  role public.app_role not null default 'clinician',
  created_at timestamptz not null default now()
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-F0-9]{6}$'),
  clinician_id uuid not null references public.profiles (id),
  specialist_id uuid references public.profiles (id),
  status public.session_status not null default 'waiting',
  consent_at timestamptz not null,
  notes text,
  created_at timestamptz not null default now(),
  check (specialist_id is null or specialist_id <> clinician_id)
);

create table public.snapshots (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  file_path text not null unique,
  drawings jsonb not null default '[]'::jsonb check (jsonb_typeof(drawings) = 'array'),
  created_at timestamptz not null default now()
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  sender_id uuid not null references public.profiles (id),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  opened_at timestamptz not null default now()
);

create index sessions_clinician_created_idx
  on public.sessions (clinician_id, created_at desc);
create index sessions_specialist_created_idx
  on public.sessions (specialist_id, created_at desc);
create index snapshots_session_created_idx
  on public.snapshots (session_id, created_at);
create index messages_session_created_idx
  on public.messages (session_id, created_at);
create index audit_log_session_opened_idx
  on public.audit_log (session_id, opened_at desc);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    nullif(left(btrim(new.raw_user_meta_data ->> 'full_name'), 100), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.profiles (id, full_name)
select
  id,
  nullif(left(btrim(raw_user_meta_data ->> 'full_name'), 100), '')
from auth.users
on conflict (id) do nothing;

alter table public.profiles enable row level security;
alter table public.sessions enable row level security;
alter table public.snapshots enable row level security;
alter table public.messages enable row level security;
alter table public.audit_log enable row level security;

create policy "users can read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "users can update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

revoke update on public.profiles from anon, authenticated;
grant update (full_name) on public.profiles to authenticated;

create policy "session members can read their sessions"
  on public.sessions for select to authenticated
  using (
    clinician_id = (select auth.uid())
    or specialist_id = (select auth.uid())
  );

create policy "session members can read snapshots"
  on public.snapshots for select to authenticated
  using (
    exists (
      select 1
      from public.sessions s
      where s.id = snapshots.session_id
        and (
          s.clinician_id = (select auth.uid())
          or s.specialist_id = (select auth.uid())
        )
    )
  );

create policy "clinicians can add snapshots to active sessions"
  on public.snapshots for insert to authenticated
  with check (
    exists (
      select 1
      from public.sessions s
      where s.id = snapshots.session_id
        and s.clinician_id = (select auth.uid())
        and s.specialist_id is not null
        and s.status = 'active'
    )
  );

create policy "specialists can annotate active session snapshots"
  on public.snapshots for update to authenticated
  using (
    exists (
      select 1
      from public.sessions s
      where s.id = snapshots.session_id
        and s.specialist_id = (select auth.uid())
        and s.status = 'active'
    )
  )
  with check (
    exists (
      select 1
      from public.sessions s
      where s.id = snapshots.session_id
        and s.specialist_id = (select auth.uid())
        and s.status = 'active'
    )
  );

create policy "session members can read messages"
  on public.messages for select to authenticated
  using (
    exists (
      select 1
      from public.sessions s
      where s.id = messages.session_id
        and (
          s.clinician_id = (select auth.uid())
          or s.specialist_id = (select auth.uid())
        )
    )
  );

create policy "session members can send messages"
  on public.messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and exists (
      select 1
      from public.sessions s
      where s.id = messages.session_id
        and s.status = 'active'
        and (
          s.clinician_id = (select auth.uid())
          or s.specialist_id = (select auth.uid())
        )
    )
  );

create policy "session members can read audit entries"
  on public.audit_log for select to authenticated
  using (
    exists (
      select 1
      from public.sessions s
      where s.id = audit_log.session_id
        and (
          s.clinician_id = (select auth.uid())
          or s.specialist_id = (select auth.uid())
        )
    )
  );

grant usage on schema public to authenticated;
grant select on public.profiles, public.sessions, public.snapshots, public.messages, public.audit_log
  to authenticated;
grant insert on public.snapshots, public.messages to authenticated;
grant update (drawings) on public.snapshots to authenticated;

create function public.create_guidance_session(p_consent_confirmed boolean)
returns table (session_id uuid, code text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_role public.app_role;
  v_code text;
  v_session_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_consent_confirmed is distinct from true then
    raise exception 'Consent confirmation required';
  end if;

  select p.role into v_role
  from public.profiles p
  where p.id = v_user_id;

  if v_role is distinct from 'clinician'::public.app_role then
    raise exception 'Clinician role required';
  end if;

  loop
    v_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    begin
      insert into public.sessions (code, clinician_id, status, consent_at)
      values (v_code, v_user_id, 'waiting', now())
      returning id into v_session_id;

      return query select v_session_id, v_code;
      return;
    exception when unique_violation then
      continue;
    end;
  end loop;
end;
$$;

create function public.join_guidance_session(p_code text)
returns table (session_id uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_role public.app_role;
  v_session public.sessions%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select p.role into v_role
  from public.profiles p
  where p.id = v_user_id;

  if v_role is distinct from 'specialist'::public.app_role then
    raise exception 'Specialist role required';
  end if;

  if p_code is null or upper(btrim(p_code)) !~ '^[A-F0-9]{6}$' then
    raise exception 'Session is unavailable';
  end if;

  select s.* into v_session
  from public.sessions s
  where s.code = upper(btrim(p_code))
  for update;

  if not found
    or v_session.status <> 'waiting'
    or v_session.specialist_id is not null
  then
    raise exception 'Session is unavailable';
  end if;

  if v_session.clinician_id = v_user_id then
    raise exception 'Session is unavailable';
  end if;

  update public.sessions
  set specialist_id = v_user_id, status = 'active'
  where id = v_session.id;

  return query select v_session.id;
end;
$$;

create function public.record_session_open(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null or not exists (
    select 1
    from public.sessions s
    where s.id = p_session_id
      and (
        s.clinician_id = v_user_id
        or s.specialist_id = v_user_id
      )
  ) then
    raise exception 'Session is unavailable';
  end if;

  insert into public.audit_log (session_id, user_id)
  values (p_session_id, v_user_id);
end;
$$;

create function public.close_guidance_session(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  update public.sessions
  set status = 'closed'
  where id = p_session_id
    and status <> 'closed'
    and (
      clinician_id = v_user_id
      or specialist_id = v_user_id
    );

  if not found then
    raise exception 'Session is unavailable';
  end if;
end;
$$;

revoke all on function public.create_guidance_session(boolean) from public, anon;
revoke all on function public.join_guidance_session(text) from public, anon;
revoke all on function public.record_session_open(uuid) from public, anon;
revoke all on function public.close_guidance_session(uuid) from public, anon;
grant execute on function public.create_guidance_session(boolean) to authenticated;
grant execute on function public.join_guidance_session(text) to authenticated;
grant execute on function public.record_session_open(uuid) to authenticated;
grant execute on function public.close_guidance_session(uuid) to authenticated;

insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'helphub-session-photos',
  'helphub-session-photos',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "session members can read session photos"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'helphub-session-photos'
    and exists (
      select 1
      from public.sessions s
      where s.id::text = (storage.foldername(name))[1]
        and (
          s.clinician_id = (select auth.uid())
          or s.specialist_id = (select auth.uid())
        )
    )
  );

create policy "clinicians can upload photos to active sessions"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'helphub-session-photos'
    and exists (
      select 1
      from public.sessions s
      where s.id::text = (storage.foldername(name))[1]
        and s.clinician_id = (select auth.uid())
        and s.specialist_id is not null
        and s.status = 'active'
    )
  );
