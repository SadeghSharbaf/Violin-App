# Crescendo · Phase 02

Crescendo is a private Persian violin practice journal for Sadegh and instructor Mahdi Azizi. The React frontend builds to static files. Supabase provides authentication, PostgreSQL, and database authorization.

## Configure Supabase

1. In a Supabase project, enable the Email provider for password sign-in. Under the general **Authentication** settings, turn off **Allow new users to sign up** and **Allow anonymous sign-ins**. Leave additional sign-in providers disabled. [Supabase authentication configuration](https://supabase.com/docs/guides/auth/general-configuration)
2. In **SQL Editor**, apply `supabase/migrations/202612060001_authorized_profiles.sql` first if Phase 01 is not already installed. Then open and run `supabase/migrations/202612090002_daily_practice.sql` once. The Phase 02 migration is additive; do not rerun it after it has succeeded. Keep the Data API enabled with the `public` schema exposed.
3. In **Authentication → Users**, create one confirmed email/password user for each person. Use their real email addresses and unique passwords, and copy each Auth UUID. In the SQL Editor, replace both placeholders and insert the profiles as an administrator.

   ```sql
   insert into public.authorized_profiles (id, display_name, role)
   values
     ('<Sadegh Auth UUID>', 'صادق', 'student'),
     ('<Mahdi Auth UUID>', 'مهدی عزیزی', 'instructor');
   ```

4. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` to the project URL and `VITE_SUPABASE_PUBLIC_KEY` to the publishable key or legacy `anon` key. Vite embeds these values in the public frontend build. Keep service-role keys, secret keys, and database passwords out of frontend files and build settings. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)

## Verify and publish manually

Use Node.js 22.12 or newer with pnpm 10. Install the dependencies with `pnpm install --frozen-lockfile`, then use `pnpm run dev` for local checks or `pnpm run build` for the static output in `dist/`.

Verify that each account sees its own dashboard, refresh restores the session, password errors appear in Persian, and logout protects direct links. Verify with a controlled account that an unprovisioned or inactive user receives no authorized profile. For the Phase 01 profile table, anonymous reads and authenticated writes are refused, and each active user can read only their own row. Remove any temporary Auth user used for verification.

For Phase 02, also confirm the student receives the 40-minute default plan, can edit and restore today's plan, use and recover a timer after refresh or navigation, log and edit manual sessions, and see Persian calendar history and missed-day reasons. Confirm the instructor can create/edit reusable exercises and weekly recommendations, view the student's practice history, and cannot edit student plans or logs. Verify the migration's RLS behavior with student, instructor, anonymous, and inactive accounts.

## Deploy with GitHub Actions

The workflow at `.github/workflows/deploy.yml` builds and deploys the static site whenever a commit is pushed to `main`. It installs the checked-in `pnpm-lock.yaml` with frozen lockfile enforcement, caches pnpm dependencies, and publishes `dist/` using the official GitHub Pages Actions.

Before the first deployment:

1. In the GitHub repository, open **Settings → Secrets and variables → Actions → Variables** and add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLIC_KEY` with the Supabase project URL and publishable key. These are public frontend configuration values. Never add a Supabase service-role key, secret key, or database password to repository variables or the frontend build.
2. Open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
3. Ensure the workflow has the repository's default **Read and write permissions** where GitHub requires them for Pages deployment. The workflow declares only `contents: read`, `pages: write`, and `id-token: write`.
4. Push a commit to `main`, then follow the workflow in the **Actions** tab. The deployed address appears on the completed `github-pages` environment.

The build keeps Vite's relative asset URLs, which support a repository subpath, and the app keeps hash-based routes such as `/<repository>/#/lessons`. The workflow sets `VITE_BASE_PATH=./`. GitHub Actions reads the two Supabase values from repository variables at build time. Browser builds expose both values, so only the public Supabase URL and publishable key belong there. [Vite static deployment guidance](https://vite.dev/guide/static-deploy)

## Daily practice migration

The additive Phase 02 migration creates ownership-protected personal exercises, instructor exercise definitions and weekly recommendations, per-day plan snapshots, manual and timer practice records, and missed-practice reasons. Student rows are limited to the active student account. Instructor reads are limited to the provisioned student, and instructor write access is limited to instructor-authored exercises and recommendations. Practice records and active timers remain in Supabase. Apply the migration before using the practice pages.

The default 40-minute plan is created when the student first opens today's practice page: 10 minutes of touch practice, 20 minutes of focused practice, and 10 minutes of melody practice. Past dates are read-only in the daily plan view; manual logs can be entered for past dates. Editing or removing an item archives the plan row, while each session also keeps its own title, category, and duration snapshot. Restoring the default archives today's active list and inserts the three original exercises. Timer session identifiers prevent duplicate completion records.

Daily adherence is calculated per planned item and capped at that item's duration. Extra time in one exercise cannot compensate for another exercise that was skipped. Unplanned sessions count toward actual practice time but not planned adherence. A day with practice cannot also be marked missed; the database clears a missed-day marker when a practice session is recorded for that day. Planned rest is shown separately from other missed reasons and unrecorded days.

## Authorization for future modules

The profile table reserves one slot per role. Administrators manage the UUID, role, and active status. An active user can read their own profile, and the invoker-rights `public.current_app_role()` function returns their role under that same policy. Deactivating a row removes access at the database on the next request.

For future RLS policies, combine `(select public.current_app_role())` with ownership checks against `(select auth.uid())`. Give the student ownership of their practice records and the instructor read access. Give the instructor ownership and write access for evaluations and criticism, with student read access limited to evaluations about them. Reserve confirmed mistake resolution for the instructor, with separate enforcement for that transition if the student can edit other fields. These policies belong in the future feature migrations.
