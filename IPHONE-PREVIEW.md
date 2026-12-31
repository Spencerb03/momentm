# MOMENTM iPhone preview

Use the [branch preview](https://momentm-git-feat-iphone-pwa-momentm1.vercel.app/) in Safari. Keep the existing production installation. The branch URL stays the same as preview builds change. A URL for an individual deployment stays on that build.

1. Complete Vercel access verification if asked. Wait until you see MOMENTM at the preview address. Installing a Vercel sign-in screen will save the wrong site.
2. Tap Share, then Add to Home Screen. Enable Open as Web App if available. Name it MOMENTM Preview and tap Add.
3. Open the blue M icon while online. Sign in inside the installed app if requested. Vercel access and MOMENTM account sessions are separate. Wait for Today to load.
4. Use a test account for writes. Preview hosting alone does not guarantee a separate Supabase database. Check that the preview has the expected account and data before logging anything.

## On-device acceptance checks

- [ ] Cold launch in portrait. Confirm the icon and splash, preferred landing page and no Safari toolbar. Older shortcuts may retain their original install settings.
- [ ] Visit all seven tabs, Profile and links from Today. Return from the background and relaunch after locking the phone. Confirm the session and navigation still work. External websites, Apple Calendar and Vercel authentication may open outside the app.
- [ ] Try both navigation positions, custom theme, dark mode and Reduce Motion. Rotate the phone. Check the Dynamic Island, status bar, home indicator and the last item on each page.
- [ ] Open a workout, challenge date picker, food search, barcode camera and journal. Check pinch zoom, keyboard dismissal, focus, scroll, cancel and save. Verify the keyboard doesn't cover the active input.
- [ ] With Today loaded, turn on Airplane Mode and disable Wi-Fi. Check a test habit and enter one water total. Tap Offline to review the pending entries. Restore connectivity, keep the app open and verify each synced once after reopening Today.
- [ ] With another test habit pending, edit that same day on another device before reconnecting. Confirm the pending total is retained and the server value is unchanged. Record the pending number before discarding it if you want to merge it manually.
- [ ] After an online signed-in launch, close the app and reopen offline. Expect the reconnect page. Restore service and check that sign-in resumes.
- [ ] On the next branch update, leave an entry open for five minutes or background and return. Check that Update appears without a forced reload. Save the entry first, then confirm Reload. Reopen and verify the entry.

## Operational limits

The service worker runs in production builds including previews. It caches only a public reconnect page. Private data stays in the mounted view. One outstanding total per daily habit on Today can be saved offline. Pending habit names, dates and totals are stored in account-specific browser storage on the device. Sync runs in the foreground on reconnect, resume, manual retry and periodic checks. Keep the app installed and avoid clearing website data until everything syncs. Other changes, including deletions, require connectivity. A failed request while the browser still reports online can require manual retry.

Updates use the Git SHA exposed by Vercel and the response header on /sw.js. The app never deliberately reloads an active form. iOS can still evict an app under memory pressure. No autosave of arbitrary drafts is implied. Vercel authentication may expire and its redirects can interrupt PWA testing. No preview protection changes are required by the code.

## Scheduled reminders proposal

[WebKit’s Home Screen web push guide](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) covers iOS 16.4 and later. No Apple developer membership is needed. Request permission only from an explicit Enable reminders action. Save one subscription per device with account access controls, quiet hours, local time zone, weekdays and reminder types. Keep VAPID private keys server-side. Use a scheduled server job to send only due reminders, suppress completed tasks, deduplicate by subscription and time slot, and remove expired subscriptions. Verify existing Supabase scheduling and function quotas before opting in. Background timers in the page cannot reliably schedule closed-app delivery. Focus, network conditions and system policies can delay alerts. The preview can request permission for device tests. See NOTIFICATIONS.md for the Dev dispatcher and remaining work.
