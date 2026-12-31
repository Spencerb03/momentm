# MOMENTM notifications

## Dev deployment

The iPhone preview uses the Dev project only. Settings → Notifications → Prepare iPhone → Register this iPhone replaces the old disposable subscription. Send push in 30 seconds creates a durable job. Close the app after confirmation. Reopen Settings to check Apple acceptance. A successful send does not prove the operating system presented a banner. Remove device revokes a subscription and deletes its queued jobs. Signing out attempts to revoke this device.

The Next route forwards the signed-in user’s JWT to the Dev RPC. No service key is needed on Vercel. Internal tables are inaccessible to client roles. The RPC uses auth.uid() for ownership. Registration is idempotent by endpoint. Tests use a unique occurrence ID, an account-owned device and a one-minute cooldown. The client never receives another device’s endpoint or encryption keys. User-supplied text cannot become a notification.

The deployed Dev Edge Function source is supabase/functions/momentm-push/index.ts. JWT verification stays enabled. Dev Vault holds the legacy public anon JWT as momentm_anon_gateway and the automatically generated permanent VAPID pair as momentm_vapid_v1. Do not rotate the latter during app upgrades. Never log Vault values. The Dev-only supabase/push-dev.sql was applied once in the dashboard. Do not rerun on existing installations or production. Configure the gateway credential in Vault before a new install.

Cron checks every ten seconds, with an HTTP call only for initialization or due jobs. A one-use ticket expires in 45 seconds. The service-role-only claim RPC atomically moves at most 20 due jobs to sending. Delivery uses a test or scheduled payload, Apple HTTPS endpoint validation, no redirects, and a per-job Web Push topic. Unclaimed jobs expire after two minutes. Ambiguous sends are not retried to avoid duplicates. Apple 404/410 removes the device. Jobs are retained seven days and frequent Cron history one day. Pause the momentm-push job in Dev Cron to stop dispatch.

## Scheduled delivery

Apply workout-reminders-dev.sql after deploying the payload-aware worker to Dev. Cron checks timed plans and calendar events once per minute. The worker rechecks eligible jobs at claim. Only profiles with a saved notification time zone and the master switch on participate. Re-save settings after changing time zones. Workout timing precedence runs from date to series to activity to account. Starting pauses alerts for that occurrence and opens the log form. Logging follows the same activity/day count as This Week. Timed, pending workouts can appear in a morning overview. Challenge reminders are opt-in under Workouts and combine within ten minutes of a workout alert. Events only appear on the external calendar if explicitly published.

For a quick phone test, enable Workouts, save settings and choose Plan a workout → Quick reminder test → Use test timing. Save and close the app. Expect alerts about two and seven minutes later. Tap the first and start to suppress the second. Delete the test plan afterward. Also verify a regular timed plan with 60/15 defaults. Check Friday to Saturday rollover, Focus and in-app deep links on iPhone.

## Preferences

Independent on/off controls, times, weekdays, frequency and conditions. Default tone encouraging, with straightforward and personalized options. Default badge unread, with incomplete habits, outstanding tasks or off as alternatives. Prefer direct actions and snooze when supported, otherwise deep-link to the action.

1. Morning overview
2. Incomplete habit summary and per-habit reminders
3. Workouts, prioritizing multiple configurable pre-start offsets and optional start-time alerts per workout
4. Water at intervals or behind pace, starting no earlier than 6 a.m.
5. Unlogged meals near the end of each meal window
6. Challenge reminders
7. End-of-day review
8. Streaks and milestones
9. Weekly progress summary
10. Weight logging

Build one category at a time after the background test, starting with workout pre-reminders.

## Settings preview

Settings → Notifications saves preferences by account in profiles.preferences.notifications. The master switch pauses reminders while preserving category choices. The setup flow is opt-in. Support daily, split weekday/weekend and custom weekday schedules, plus category tone overrides including personalized encouragement. Manage devices remains separate. Use iPhone Focus without extra quiet hours. Defaults are eight grouped alerts per day, ten-minute grouping, workout alerts exempt, 15-minute snooze, unread badge and encouraging tone. The bell currently offers an interactive sample. Actual 30-day history, badge updates, snoozes, individual habit overrides, delivery limits and non-workout category scheduling remain to be connected. Manual device tests are independent of reminder preferences.

## Habit delivery on Dev

Apply habit-reminders-dev.sql after workout-reminders-dev.sql. The existing minute job calls the combined scheduler, and claim rechecks eligibility. No extra worker, cron job or push key is needed. The shared schedule uses the saved account time zone. Habits default to summary inclusion at 18:00, with individual times off. Active minimum goals use manual entries plus workout credit and applicable challenge targets. Weekly pace compares progress with the share of the week through today. Grouping uses fixed time windows and waits for the last due time in each window. Separate alerts, snooze and quick tests bypass grouping.

In the preview enable Habits with Individual and summary. Edit an unfinished habit, expand Reminders and Quick reminder test, check Test after saving and save. Alerts are due two and five minutes after saving, with up to one additional minute for polling. Complete the habit through the first notification to cancel the second. Snooze is inside Today and must end before local midnight. Only synced logs affect server decisions. Water and meal category delivery and cross-category daily caps remain pending.

Run node --test tests/*.mjs for the app tests. For database checks, install @electric-sql/pglite in a temporary directory, copy both test-*-reminders.mjs scripts there, then run the copied test-habit-reminders.mjs from the repository root. It uses synthetic data only.

## Expanded notification preview

Run supabase/notifications-dev.sql in momentm-dev only after the habit migration. It checks the existing Dev tick function and extends the same minute job. The client activates new categories when settings are saved. Quick notification tests use fixed sample text, bypass schedules and pause, and are limited to one per minute. Notifications in the account inbox reflect scheduled dispatch, not confirmation of presentation by iOS. Hidden history is excluded immediately and purged at 30 days.

Inactivity is measured from the later of the daily start or the last water log update. Water follows the linked habit and challenge unless the separate goal option is set. Snacks have a 9 PM cutoff. Weekly comparisons use the last seven days and the previous seven days, with averages over logged days. Weight appears only inside the app. Personal records compare workout duration by activity. Badge counts refresh on push, opening the app and inbox interaction. Snooze controls are in the app. The Dev SQL is not a production migration.

## Production release from 47e3476

The production project is ccsmcwzkebypdcyscupc. The private schema momentm_backup_47e3476 contains the 21 previous app tables and the previous calendar_feed definition. It is an in-project snapshot, not a full backup of auth or a disaster recovery export. Keep it access-restricted. The production public anon JWT was stored in production Vault as momentm_anon_gateway. Do not place the service key or signing identity in Vercel.

For the initial release, deploy supabase/functions/momentm-push/index.ts to that project's momentm-push with JWT verification enabled. Run the output of node scripts/production-push.mjs in that project's SQL editor once. The generated script installs all four migrations in one transaction. It rejects a missing snapshot, mismatched gateway or existing notification schema. Check that the sender has a public key, the VAPID Vault entry exists, and Cron has three active MOMENTM jobs. Never display the decrypted keys. If initialization fails, pause the jobs and investigate before releasing. Do not rerun the initial install.

Only publish main with approval. Verify the deployment SHA and the existing production URL. Production devices must register separately. Check the 30-second closed-app test and opt in to desired schedules. Keep previews on feat/iphone-pwa and Dev. Plan a separate upgrade of the legacy gateway credential before Supabase retires legacy keys.

If needed, roll the website back to the last good Vercel deployment. Pause momentm-push and momentm-workout-reminders in Cron to halt delivery. Keep the additive tables and existing records. Do not restore snapshots over newer activity. The former calendar function definition is in momentm_backup_47e3476.baseline.
