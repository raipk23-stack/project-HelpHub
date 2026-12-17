# HelpHub

HelpHub is a training prototype for remote clinical teleguidance. Use mannequins
and made-up data only. Do not use it with real patients.

## Local setup

1. Install Node.js and dependencies:

   ```bash
   npm install
   ```

2. Set `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the root `.env.local` file. Do not
   use or expose a Supabase `service_role` key in this app.

3. In the Supabase Dashboard, open **SQL Editor** and run
   `supabase/migrations/20261216161000_helphub_initial_schema.sql`. This creates
   the HelpHub tables, RLS policies, session functions, and a private photo
   bucket. The migration is not applied automatically by Next.js.

4. In Supabase **Authentication → URL Configuration**, add the local callback
   `http://localhost:3000/auth/confirm` to the allowed redirect URLs. Add the
   matching callback URL for each deployed environment too.

5. Start the app:

   ```bash
   npm run dev
   ```

6. Create an account at `/login`. New accounts are clinicians by default. To
   assign a test account as a specialist, run this as a project administrator
   in the Supabase SQL Editor, replacing the example address:

   ```sql
   update public.profiles
   set role = 'specialist'
   where id = (
     select id
     from auth.users
     where lower(email) = lower('specialist@example.test')
   );
   ```

   Users cannot change their own role through the app or the public API.

## Current scope

Supabase Auth, profile lookup, session creation and joining, private session
reads, access audit entries, and session closure are connected. Photo upload,
drawing sync, chat, and WebRTC are not implemented yet. Do not use real patient
information or use the prototype for clinical care.
