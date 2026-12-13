# Crescendo · Phase 05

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

## Phase 04 · Growth and monthly goals

Open **روند رشد** for the week, Persian month, or current and two preceding Persian months. The week begins on Saturday in Tehran. The overview shows actual practice, plan adherence, and the most recent finalized score in the selected period. Expanded reports add category totals, score history, mistake recurrence and confirmed resolutions, monthly goal outcomes, and the existing practice-log editor.

Practice analytics use Phase 02 plans, active plan items, and recorded sessions. Home and growth share the item-level adherence rule. A session must link to the planned item on its practice date and credit is capped at that item's planned duration. Unplanned practice counts toward actual time. Practice-day averages use days with recorded practice. Reports reflect intentional corrections to session logs. Phase 04 prevents client writes to past plans and does not reconstruct missing history. Evaluation reports use completed lessons only. Mistake status totals describe current states, while recurrence streaks and confirmed resolution events are limited to the selected report period.

In the Supabase SQL Editor, after applying Phases 01–03, run `supabase/migrations/202612110004_growth_goals.sql` once before serving the Phase 04 frontend. This adds monthly goals and protects historic plans. Goals have a maximum of two concurrent active slots per Persian month. The database calendar covers goal dates from Nowruz 2020 up to Nowruz 2101. Instructors edit drafts, publish goals with success criteria, and record final outcomes. Students can suggest goals and request review. Student suggestions and published history remain available to their authors, and instructor drafts are private. Numeric goal progress measures logged time in the selected category and date span. It does not confirm achievement.

### Finish official Liquid Glass setup

The inspected workspace has React 19.3.1 and Tailwind 4.3.5. Phase 04 supplies the Vite and TypeScript `@/` aliases and shadcn registry configuration. The official GlassTabs component also requires `@ui-sdk/core` and `@ui-sdk/react`, neither of which was installed during source editing. From the repository root, run the pinned upstream registry command manually:

```sh
pnpm dlx shadcn@4.24.1 add https://liquidglass.onemorethink.dev/r/tabs.json
```

Include the registry files under `src/components/liquid-glass/` and the real package and pnpm lockfile updates produced by the CLI before deploying. The period selector discovers the official `glass-tabs.tsx` source at build time from that directory. The native radio group covers uninstalled source and reduced motion. The official component provides its own CSS fallback without WebGL2. The bottom navigation keeps four hash links, as the upstream documentation specifies links for page navigation. The existing shared React controls and Crescendo CSS tokens remain the structural UI foundation. [Official GlassTabs documentation](https://liquidglass.onemorethink.dev/docs/tabs.md)

### Manual verification

1. Confirm a week crossing a Gregorian month, a Persian month boundary, and the three-month view filter practice and scores correctly in Tehran.
2. Compare planned time, recorded time, category totals, and adherence with daily records. Verify an unplanned or overrun exercise cannot raise adherence beyond its linked item. Verify a planned day with no practice shows zero adherence and a period with no plan shows no percentage.
3. Edit today's plan and an old practice log separately. Confirm today's edits leave past plans unchanged, past plan writes are denied, and correcting a session updates the matching report.
4. Verify zero-valued finalized scores, exclusion of draft and canceled lessons, distinct confirmed resolutions, and corrective durations from associated sessions only.
5. Suggest a goal as the student, edit and publish it as the instructor, then request review as the student and record a final outcome as the instructor. Confirm a third concurrent active goal is rejected and historical outcomes remain readable.
6. Verify anonymous and inactive reads fail, students cannot publish goals or record outcomes, and instructors cannot mutate student sessions.
7. Verify narrow RTL layout and keyboard selection with the native controls and official GlassTabs after setup. Cover browsers with and without WebGL2 and reduced-motion mode. Run the normal pnpm production build and check hash navigation through the existing GitHub Pages workflow.

## Phase 05 · Installation and offline use

- **اندروید و رایانه:** نسخهٔ HTTPS کرسندو را باز کنید. اگر دکمهٔ «نصب کرسندو» ظاهر شد، آن را بزنید. در مرورگرهای پشتیبانی‌شده، گزینهٔ نصب در منوی مرورگر هم در دسترس است.
- **آیفون و آیپد:** سایت را در Safari باز کنید. از دکمهٔ اشتراک‌گذاری، **Add to Home Screen / افزودن به صفحهٔ اصلی** را انتخاب کنید.
- **به‌روزرسانی:** پس از ظاهر شدن اعلان، کار باز خود را ذخیره کنید و «به‌روزرسانی و بارگذاری دوباره» را بزنید. برگه‌های قدیمی دیگر را هم تازه‌سازی کنید.
- **آفلاین:** پس از بارگذاری موفق و آماده شدن نسخه، پوستهٔ برنامه باز می‌شود. ورود، تأیید دسترسی و خواندن یا نوشتن داده‌ها به اتصال نیاز دارند. اگر هنگام پایان یک زمان‌سنج باز اتصال قطع شود، شناسهٔ زمان‌سنج، مدت و زمان پایان روی همان دستگاه نگه داشته می‌شوند. پس از اتصال، به همان حساب برگردید و ثبت را دوباره بزنید. داده فقط پس از تأیید سرور ثبت‌شده است. پاک کردن داده‌های مرورگر یا استفاده از دستگاهی دیگر درخواست محلی را منتقل نمی‌کند. اگر ذخیرهٔ مرورگر در دسترس نیست، صفحه را تا زمان اتصال باز نگه دارید.

The existing GitHub Pages workflow still builds with `VITE_BASE_PATH=./`. Deploy the full `dist/` directory, including `sw.js`, the manifest, and `icons/`. The manifest and worker scope are relative to the repository directory. Routes still use hashes, including after a refresh. Service worker registration is production-only.

The service worker has a build-specific allowlist and precaches the entry shell and static assets. Other fingerprinted JavaScript chunks are cached only when requested. Navigation tries the network first and can fall back to the public HTML shell. Updates wait for approval and only remove this app scope's older caches. API and authentication calls, tokens, private data responses, and arbitrary navigation responses are excluded. There is no background synchronization.

### Performance and browser support

Authentication loads before the journal bundle. Growth, class feedback, the Mistake Bank, and export code load on demand. Home reads a compact teaching summary from the most recent eight completed lessons and loads full practice history only when requested. Vazirmatn keeps Arabic/Persian and Latin coverage. Only the Arabic/Persian font is preloaded. Cormorant retains the Latin italic wordmark and all included font faces use swap. Existing WebGL Liquid Glass and reduced-motion behavior are retained. The official component remains scoped to the Growth period control.

The original 1,839,007-byte violin photograph is still used because an installed WebP encoder was unavailable within the file-only workflow. With Google's `cwebp` already available, convert it locally from the repository root:

```sh
cwebp -q 82 -m 6 src/assets/violin-studio.png -o src/assets/violin-studio.webp
```

Compare texture and composition at mobile and desktop sizes. Adjust quality as needed toward 150–250 KB, then update the `--violin-photo` URL in `src/crescendo.css` to `violin-studio.webp` and remove the original PNG from the shipped source. Keep a copy of the original outside the deployment. Historical bundle measurements are comparison points only. Record fresh Vite output sizes after the production build.

### Personal export and owner backup

از منوی حساب، «دریافت داده‌ها» را باز کنید. بایگانی JSON یا فایل CSV تمرین، ارزیابی نهایی یا هدف‌ها را انتخاب کنید. فایل در مرورگر ساخته می‌شود. آن را همانند یک سند خصوصی نگهداری کنید.

JSON contains the role-visible records and includes format version, app version, export timestamp, role, and timezone. CSV carries the same metadata and neutralizes spreadsheet formulas in text fields. Student exports exclude lesson drafts and instructor goal drafts. Instructor exports can include their own lesson and goal drafts and authorized student practice history. The export does not contain authentication data or privileged database credentials. It is a personal archive, separate from a database backup.

For database backups, the project owner should open **Database → Backups** in Supabase and confirm the facilities available to the project. On plans without managed backups, follow Supabase's documented CLI `db dump` workflow for logical backups. Keep backup files in protected owner storage and verify restoration in a separate project. See [Supabase database backups](https://supabase.com/docs/guides/platform/backups).

### Source security review

- Phase 01 limits provisioning to one active profile per role at a time and uses the active profile to gate protected routes and RLS. Confirm the deployed project disables new-user and anonymous sign-up and that the two intended UUIDs are the ones provisioned.
- Phase 02 filters student data by owner and grants the instructor read access to authorized practice records. Phase 04 limits plan writes to the current Tehran date. Older sessions can still be corrected by the student through the journal.
- Phase 03 hides draft evaluations from the student and restricts finalization and mistake transitions to the existing RPCs. Phase 04 enforces the goal roles and two active slots. Reviewed privileged functions use fixed search paths and restricted grants. Existing migrations are unchanged.
- The frontend accepts a publishable key or an anon-role JWT. `.env.local` is ignored and was absent from the workspace Git index when inspected. The browser export performs a final active-profile check before downloading. Source inspection does not establish the deployed configuration or historical Git contents.

### Manual production verification

1. Run `pnpm run typecheck` and `pnpm run build` with the production configuration. Confirm the emitted worker references existing hashed assets, the four PNGs and manifest appear in `dist/`, and all four hash routes work under the repository path.
2. Install on Android or desktop and add to Home Screen on iOS Safari. Check icon cropping, standalone launch, subpath scope and the update prompt across two deployed build versions. Inspect Cache Storage and confirm it holds static files only.
3. Disconnect with a timer open, choose finish, reload, reconnect and retry. Confirm the original duration and timestamp are written once. Repeat with failed storage and an already-saved session. Check that offline sign-in and private-data access give clear states.
4. Sign in as each authorized role and check the JSON and all CSV options. Use an instructor draft and text beginning with a spreadsheet formula to confirm safe handling. Verify that anonymous, inactive, and unprovisioned sessions are denied and that student and instructor write boundaries hold in the deployed database.
5. Check 320, 375, 390 and 430 px, tablet and desktop. Test Persian labels, keyboard focus and the account/download dialog, safe areas, alerts, reduced motion and a browser without WebGL2. Verify the supported and fallback GlassTabs render paths.

## Communication, instructor tasks and exercise analytics

The existing **کلاس‌ها** route now contains **جلسه‌ها، گفتگو، پرسش و پاسخ، یادداشت‌های استاد** and **تمرین‌های اختصاصی**. There are still four main navigation destinations.

- **گفتگو:** Send private messages of up to 5,000 characters to the other account. Load older messages from the top of the conversation. Sent messages remain in Supabase and recipient receipts show when they were read.
- **پرسش و پاسخ:** Either participant can start a thread and reply. Optionally reference a finalized lesson, a library exercise, or a mistake. The instructor can mark a thread answered or closed. The student can reopen an answered thread. Closed threads remain readable.
- **یادداشت‌های استاد:** Instructors may edit drafts, publish them to the student, and archive published notes. Archived published content remains readable. Existing finalized lesson notes and criticisms stay with their lessons, corrective instructions stay in the Mistake Bank, and weekly focus and recommendations stay in the practice view. Exercise descriptions are available from the Classes library disclosure.
- **تمرین‌های اختصاصی:** The instructor assigns a task and can attach an existing library or corrective exercise. The student starts it and submits a completion note. The instructor can approve it, request revisions, or cancel it. Terminal tasks may be archived, with their timeline retained. Titles, instructions, due dates and estimates can be edited before completion or cancellation. The original exercise and mistake links are fixed at assignment to preserve attribution. Library exercises referenced by notes, questions or tasks are protected against deletion by foreign keys.
- Use **افزودن به برنامهٔ امروز** from a task to copy its linked exercise into the student's existing plan. Repeating the operation reuses its active plan item. Personal plan changes do not modify the source exercise. Timer and manual logs inherit the task and mistake links from the plan item. Archived plan items and retained practice logs keep their links. Practice does not complete the task or resolve the mistake. A library exercise with no estimate uses a 10-minute personal plan entry, which the student can adjust.
- The Classes badge combines unread chat, Q&A, published notes, and task events including review feedback. The app polls in a visible tab every eight seconds and refreshes on focus and reconnection. There is no Realtime publication for these tables in the checked-in migrations. This means a new assignment is visible automatically on the next foreground poll. There are no push notifications.

### Exercise analytics

Use the chart selector inside **روند رشد** to switch between total practice, a category, and an individual exercise. Exercise charts compare recorded and planned time when a plan exists. Exercise identity uses the assignment or personal exercise ID where available. Older entries without a stable ID are grouped by category and title. Durations come from saved practice sessions. Open **هفته** for daily distribution and choose the current or a completed week. Average minutes per calendar day uses total seconds divided by 60 and then by the number of included calendar days. Tehran weeks start Saturday. Completed weeks use seven days and the current week includes Saturday through today. Zero-practice days count, and future days and pending timer finishes do not. The separate active-day average is labeled accordingly.

### Back up and apply the additive migration

1. Before opening the production SQL Editor, take and retain an owner database backup. Use the existing **Database → Backups** guidance above or the documented Supabase logical backup procedure. Verify the backup can be restored in a separate project.
2. Verify the migration order below. In an existing database, skip each migration already recorded as applied. In staging, paste the corrected 005 file into **SQL Editor → New query** and run it once over the Phase 04 schema. Run the checklist below with both roles.
   1. `202612060001_authorized_profiles.sql`
   2. `202612090002_daily_practice.sql`
   3. `202612110003_teaching_feedback.sql`
   4. `202612110004_growth_goals.sql`
   5. `202612130005_communication_tasks.sql`
3. After successful staging verification, run the same file once in the backed-up production project. Then publish the matching frontend through the existing GitHub Pages workflow. The new migration creates six communication and task tables and adds nullable task links to three existing practice tables. It contains no drops, truncation, historical backfill, or data deletion. It leaves prior migrations and profile UUIDs intact.

### Security and manual verification

- RLS limits reads to active authorized participants. Tables grant client read access only. Scoped functions derive identities from the active pair and handle writes, transitions and recipient receipts. Students cannot publish instructor notes, change task instructions or approve task completion. Instructors retain read-only access to student practice logs.
- With both roles, send and read messages, reconnect, paginate, and confirm receipts and unread badges. Create threads in both directions, answer, reopen and close them. Confirm drafts are invisible to the student, and published and archived notes render with their intended links.
- Assign an existing library exercise and a corrective exercise to separate tasks. Verify the student sees assignments without reloading. Submit, request revision, resubmit, approve, cancel and archive as applicable. Retry submission or creation after a connection failure and check for duplicate records.
- Before visiting the practice dashboard on a Tehran day with no plan, add a task exercise. Try from two tabs at once. Expect one plan with the three default exercises and one active item per task. Check that an existing custom plan stays intact.
- Edit the assignment's general fields, then verify the API rejects attempts to change or remove its exercise, corrective exercise, or mistake links. Check that library edits leave the stored assignment snapshot intact.
- Edit a task plan item's duration, log manually, complete a timer, and archive the item. Check that history retains task and mistake references. Try changing the linked exercise or moving a task-linked record to another plan item. Confirm the API rejects both. Submit a session with a mismatched or unavailable timer and check that it is rejected. Retry a completed timer and confirm just one session exists.
- Check completed and current weeks across a Tehran Saturday boundary. Compare raw logs with all totals, zero-practice days, and the exercise planned/actual chart. Verify unlinked and renamed legacy exercises are grouped as documented.
- In staging, compare counts and sample rows from the pre-migration backup. Test anonymous and inactive reads, another participant's receipt writes, student task approval, and instructor practice writes. Then check typing, production build, keyboard navigation, and narrow RTL layout.
