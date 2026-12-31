# MOMENTM notification decisions

Preview only. Settings → Notifications is the central control. The existing one-shot local alert checks device permissions and presentation. It does not verify closed-app push. No server subscriptions or jobs exist yet.

## Next milestone

Test a real background Web Push on one enrolled Dev device before adding categories. Keep VAPID private keys server-side, store one subscription per account/device with RLS, support revocation and expiry, and restrict sends to authorized subscriptions. Verify delivery with the app closed and tap through to the relevant action. Preserve unsaved work. Stay within free quotas and stop before any paid change.

Use Supabase Cron and a scheduled Edge Function if project quotas permit. One dispatcher per minute for all users is at most 44,640 scheduled calls in a 31-day month before retries. Deduplicate each scheduled occurrence per device, handle time zones and daylight saving, suppress completed tasks before sending, skip stale alerts and respect OS Focus. Vercel Hobby cron cannot provide this cadence.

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
