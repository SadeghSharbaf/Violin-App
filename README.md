# Crescendo · Phase 03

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

## Phase 03 · Lessons and the Mistake Bank

- **کلاس‌ها** records scheduled, draft, completed, and canceled lessons. The Sunday date is the unique weekly slot. Save a rescheduled date in the same slot instead of creating a second lesson. Dates use Tehran boundaries and display in the Persian calendar.
- The instructor saves incomplete drafts privately and publishes immutable evaluations with an explicitly chosen score from 0 to 10 in half-point steps, at least one structured criticism, and a weekly practice priority. Finalization writes the evaluation, observations, and any corrective recommendations in one transaction. Focus is published to the existing weekly plan for the Monday after the slot, and the dashboard displays the latest applicable focus.
- **دفتر رشد** opens the Mistake Bank. An instructor can associate an existing library exercise or create a new library exercise from a mistake. The student can add a recommendation to today's plan, change the planned duration, and log it manually from its exercise row or with the existing timer. Recorded practice keeps its mistake link when exercises or plans are edited or archived.
- The student may start work on an unresolved mistake and request review once it is in progress. The instructor can return it to practice, add instructions, confirm resolution, or reopen a resolved mistake. Direct confirmation before a review request requires a related completed lesson. Transition events preserve previous resolutions.
- Recurrence follows completed weekly slots in chronological order. Each mistake counts once per completed lesson. A completed lesson without that mistake resets the current streak. Drafts, scheduled lessons, and cancellations are skipped. Absence and practice time do not resolve mistakes.

### Apply the migration manually

In the Supabase project dashboard, open **SQL Editor → New query**. Ensure `202612060001_authorized_profiles.sql` and `202612090002_daily_practice.sql` have already succeeded in that project. Copy the full contents of `supabase/migrations/202612110003_teaching_feedback.sql` into the query and run it once. Keep the existing active student and instructor profiles. After verifying the migration and permission checks in a disposable project, apply it to the target project before deploying the matching frontend. Use the existing GitHub Pages workflow above.

### Permission boundaries

Active instructors can manage lesson drafts, publish evaluations, assign correction work, and control resolution. Active students can read their scheduled, canceled and completed lessons, finalized criticisms, and mistake history. They can write their own Phase 02 practice records and invoke only the allowed student mistake transitions. Drafts are instructor-only. Finalized evaluations and mistake events have no client update or delete grants. Instructor access to student practice logs is read-only. Anonymous, inactive, and unprovisioned accounts cannot read teaching records or execute teaching changes successfully.

### Manual verification checklist

1. As instructor, schedule a Sunday lesson, move its actual date to another day, and check that a second lesson in the same Sunday slot is rejected.
2. Save an incomplete draft. Confirm the student cannot read it. Try finalizing without an explicit score, without a criticism, or with an unrelated reference. Confirm no evaluation, observation, or focus update was partially saved.
3. Finalize scores of 6.5 and 0 in separate lessons. Check the student sees both exact values and criticism details, and neither role can overwrite a finalized evaluation. A canceled lesson has no score.
4. Select the same mistake across three completed lessons, with a canceled lesson between them. Add two criticisms about the mistake in one completed lesson and confirm it counts only once. Finalize a lesson without the mistake and confirm current streak resets while longest streak remains.
5. Associate corrective exercises from the library and from a new library definition. Add one to today's plan, adjust duration, recover and complete its timer after reload, and add an item-linked manual log. Confirm linked practice totals remain after editing or archiving the plan item. Verify the default 40-minute plan still works.
6. As student, start corrective work and request review. As instructor, return one request and confirm another. Confirm the mistake leaves the active dashboard when resolved. Reopen after recurrence and confirm the timeline retains the earlier resolution.
7. With student, instructor, anonymous, inactive, and unprovisioned sessions, verify grants and RLS directly through the Data API. Check denied draft reads, student score/resolution/ownership writes, and instructor practice log mutations.
8. Verify Persian dates, desktop and narrow mobile RTL layouts, modal keyboard focus, the current weekly priority on home, and direct hash links to classes and the Mistake Bank.
