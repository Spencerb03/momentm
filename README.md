# MOMENTM

**Build momentum. Every day.**

A personal habit-tracking, fitness-planning, and lifestyle-challenge web app (MIS 325, Washington State University).

## Run it

```bash
npm install     # first time only
npm run dev     # http://localhost:3000 (or add -- --port 3200)
```

Other commands: `npm run build` (production build check), `npm run lint`.

## Stack

- **Next.js (App Router) + React + TypeScript**: each folder in `app/` is a page/URL.
- **Plain CSS** with variables in `app/globals.css` (palette and dark mode will be swapped there).
- **Supabase** for accounts (email/password) and the database.

## First-time setup

1. Copy `.env.example` to `.env.local` and fill in your Supabase project URL and publishable key.
2. In Supabase → SQL Editor, run `supabase/schema.sql` (safe to re-run).
3. Optional for personal use: Supabase → Authentication → Sign In / Providers → Email → turn off "Confirm email".

## Project structure

```
app/
  layout.tsx        Root layout: wraps every page in <AppShell>
  globals.css       Design tokens (CSS variables) + all shared styles
  page.tsx          "/" → redirects to the default landing page (Settings)
  today/            Today dashboard
  habits/           Habits
  workouts/         Workouts
  challenge/        Challenge (optional)
  progress/         Progress
  profile/          Profile & settings (opened from header icon)
  login/            Sign in / create account (no navigation)
components/
  auth/             AuthProvider (who is signed in), AuthGate (login redirect), LoginForm, AccountCard
  habits/           HabitsManager (Habits page logic), HabitForm
  today/            TodayHabits (logging section), HabitLogRow, DateSwitcher
  workouts/         WorkoutsManager (log + history), WorkoutForm, WorkoutGenerator, GeneratedOption (edit before logging)
  settings/         SettingsView (search + tabs), one card per settings section, ImportExportCard
  progress/         ProgressDashboard (streaks, completion rates, workout totals)
  challenge/        ChallengeManager, ChallengeStartForm, ChallengeChecklist
  ui/               SegmentedControl, ConfirmButton (inline "are you sure?")
  AppShell.tsx      Header + navigation + content frame
  MainNav.tsx       Main nav (sidebar on desktop, bottom bar on mobile)
  PageHeader.tsx    Page title + description
  Card.tsx          Content container; `placeholder` prop = "Coming soon"
  Icon.tsx          Inline SVG icons
lib/
  navigation.ts     Nav items, app name, tagline (single source of truth)
  supabase.ts       The Supabase client
  types.ts          Shared data shapes (mirror the database tables)
  habits.ts         Habit presets, validation, goal wording
  dates.ts          Local-date helpers ("YYYY-MM-DD" keys, weeks from the chosen week start)
  progress.ts       Habit progress/status (goal met, within/over limit, ...)
  data/habits.ts    All habit database reads/writes (pages never call Supabase directly)
  data/logs.ts      Habit log reads/writes (one entry per habit per day)
  workouts.ts       Workout activities, validation, display helpers
  data/workouts.ts  Workout reads/writes
  generator.ts      Template-based swim/strength workout generator (no AI, no database)
  stats.ts          Progress statistics (streaks, completion rates, workout summaries)
  challenges.ts     Challenge presets and rules (day counting, missed days, linked goals)
  workoutCredit.ts  How logged workouts count toward habits (time, distance, or done)
  profile.ts        Profile defaults, unit conversions, preferred units, greeting
  theme.ts          Applies appearance (mode + theme CSS), cached per device
  journal.ts        Journal moods, daily prompt, "Last edited" note
  schedule.ts       Workout schedule rules (repeating/one-time, done/missed)
  review.ts         End-of-day review rules (when it shows, habit summary)
  chartData.ts      Progress chart builder (measure × grouping → points)
  weight.ts         Weigh-in rules (lb/kg conversion, validation, change)
  themeColors.ts    Theme presets, custom colors → CSS variables, readable contrast
  layout.ts         Dashboard & layout rules (sections, habit order, density, landing)
  preferences.ts    General preferences (units, week start, workout defaults, motion)
  settingsStore.ts  Per-device settings cache + hook (layoutStore.ts, prefsStore.ts)
  settingsIndex.ts  Settings tabs and the searchable list of settings
  csv.ts            CSV read/write (quotes, spreadsheet-formula guard)
  csvImport.ts      CSV import checks (habit check-ins, workouts, weigh-ins, journal) + export
  data/csvData.ts   Saves checked CSV rows to the database
  workoutEdit.ts    Editing a generated workout (lines → fields, recalculated totals)
  calendarFeed.ts   Planned workouts → iCalendar (.ics) feed for phone calendars
sample-data/        Example CSVs (4 weeks) for Settings → Data → Import
supabase/
  schema.sql        Database tables + Row Level Security rules
```

## Status

- Stage 1: layout, navigation, placeholder pages.
- Stage 2: email/password login; Habits page (create, edit, archive, restore, delete).
- Stage 3: Today page habit logging (checkbox, amounts, weekly totals, min/max goals), past-day arrows.
- Stage 4: workout logging (swim/walk/run/cycle/strength) with history, edit, delete; "Made for MIS325" footer.
- Stage 5: workout generator (swim/strength, duration, focus, level, equipment, avoid list, 1–3 options, log in one tap); collapsible desktop sidebar.
- Stage 6: Progress page (7 days / 30 days / all time): completion %, current/best streaks, workout totals by activity.
- Stage 7: Challenges: 75 Hard/Medium/Soft-style presets or custom; Hardcore (restart on a missed day) and Flexible (cheat days) modes; requirements can link to daily habits and complete together, with a challenge goal that overrides the habit's goal while active; Today card; history. Inline confirmations replace browser popups.
- Stage 8: habits can count logged workouts (by activity; minutes/hours add time, mi/km/yd/m add converted distance, checkbox habits complete), calculated live on Today, Progress, and linked challenge items; workout favorites with "Log again".
- Stage 9: Profile & Settings: System/Light/Dark appearance (no flash on load); display name and Today greeting; height/weight; fitness profile (levels, equipment, exercises to avoid) that pre-fills the generator; units (mi/km, yd/m) used by new workouts.
- Stage 10: daily journal on Today (optional mood, daily writing prompt, edit past days with a "Last edited" note, drafts kept in the browser, delete); Progress shows entries one Monday–Sunday week at a time with arrows and a date picker.
- Stage 11: weekly workout schedule: repeating plans on chosen weekdays or one-time dates (no days = one time), optional duration/note or start from a favorite; Done/Missed/Planned calculated from logged workouts; Skip a day, Log it (pre-filled), Today card. Header stays fixed while scrolling.
- Stage 12: challenge pausing (both modes): the day counter freezes, paused days are never missed, and the end date moves later; Resume restarts counting.
- Stage 13: Settings tab under Progress (blank System settings page for future development); challenge exemptions: excuse one requirement for one day (counts as done, Undo, count shown), highlighted "Excused" label.
- Stage 14: end-of-day review: a button beside the greeting/date on Today (from 6 PM for today, any time for past days; highlighted until finished) opening a dropdown with the daily-habit summary, "Stayed within limit" for at-most habits, challenge and scheduled-workout status, and Finish day / Reopen.
- Stage 15: Progress chart builder: pick a measure (daily completion, workout minutes/count, journal mood, or any habit) and a grouping (day, week, day of week, activity), drawn as columns, line, or area; follows the period switch, hover tooltip, table view, choice remembered per device.
- Stage 16: weight: Weight card on Progress (log/update one weigh-in per day in lb or kg following the profile's units, latest + change since previous, recent list with delete); Weight as a chart measure (line connects weigh-ins, axis fits the data).
- Stage 17: Settings, in three phases, all saved to the account (profiles.theme / layout / preferences) with a per-device copy applied before paint:
  - Appearance: System/Light/Dark, 7 preset themes, primary and secondary colors (swatches, picker, typed hex), optional background/card colors per mode, live preview, saved custom themes, reset. Colors are nudged for readable contrast; success/danger colors never change.
  - Dashboard & layout: show/hide and reorder Today sections, end-of-day review toggle, habit order, comfortable/compact, completed habits stay or move to bottom, default landing page, reset.
  - General: Imperial/Metric switch plus separate weight, height, distance, swimming, and hydration units (moved from Profile); pool length with a Laps box on swims; week starts Sunday or Monday everywhere; default workout duration and intensity; motivational messages, completion animations, and reduced motion.
- Stage 18: Reset data (Settings): permanently erases all tracked data and history (habits and logs, workouts, plans, challenges, journal, reviews, weigh-ins) after typing RESET; keeps the account, profile, and settings.
- Stage 19: polish pass: Profile page renamed (settings live on /settings); workout schedule shows "Nothing planned" with a Rest day button (rest_days table, Undo); end-of-day review isn't highlighted when there's nothing to review; "Add your name" link in the Today greeting; Progress chart choice saved per account, with empty-chart messages that say what to log; Profile weight linked to weigh-ins (Profile shows the newest weigh-in; changing it there logs today's weigh-in).
- Stage 20: theme fixes (Cougar uses WSU's official crimson #A60F2D and gray #4D4D4D; every preset has its own backgrounds and cards in light and dark; buttons and charts use the exact chosen color while text is adjusted only as much as needed to stay readable); CSV import/export in Settings → Data (habit check-ins, workouts, weigh-ins, journal & mood; preview with problems and an overwrite warning before anything is saved; sample files in sample-data/); Settings reorganized into Customize / Preferences / Data tabs with a search bar that jumps to a setting, and the General card split into Units, Tracking & workouts, and Motivation & motion.
- Stage 21: edit a generated workout before logging it: change reps, distances, exercises, sets and descriptions (swim section and total yardage update as you type), add or remove lines, and set the title, duration, difficulty and enjoyment. Generate again asks before replacing an edited workout (can be turned off in Settings → Tracking & workouts).
- Stage 22: habit check-in import can create habits the file names that don't exist yet (setup guessed from the values: amount habit with a typical goal, or check-off daily / N× a week), shown in the preview with a checkbox to turn it off.
- Stage 23: demo polish: the generator says when settings changed since the shown workout (and fades it) until you generate again; planning from a future week starts on that week's first day; selected choice buttons (activity, one time/repeats, weekdays, moods, settings choices) are filled with a Selection color, a third theme color with its own value in every preset (Cougar: silver) and a picker in Appearance; saving a theme with a name that's taken offers to replace it (your own theme's colors are updated, or a built-in theme is swapped for yours until you delete it).
- Stage 24: goal history: changing a habit's goal only applies from today on; past days keep the goal they had (habits.goal_history, run the latest schema.sql). Today, Progress stats and charts, the end-of-day review, and challenge checklists all judge each day by that day's goal. Switching daily/weekly or check-off/amount starts the history over.
- Stage 25 (dev branch, after submission): main navigation position in Settings → Dashboard & layout (sidebar left/right on computers and tablets, tab bar bottom/top on phones, applied before paint); removed the "Made for MIS325" footer.
- Stage 26: optional start times for planned workouts (listed by time; no time = any time that day) and calendar sync: Settings → Data gives a private subscription link (/api/calendar/<token>.ics) that phone calendars follow; only timed plans are included. Needs the latest supabase/schema.sql (start_time column, calendar_feeds table, calendar_feed function).
- Stage 27: Nutrition preview with a weekly calendar, calorie and macro summary, collapsible sample meals, optional workout calories, and a two-category logging streak in the end-of-day review. Sample changes reset on reload.
- Stage 28: account-backed Nutrition replaces the preview. Set daily calories and macro grams from Nutrition or Settings → Preferences. Targets take effect today. Two distinct meal categories earn a streak day. Workouts stay separate. Scan a barcode over HTTPS or enter it manually, then check serving sizes and nutrition before saving. Barcode lookup checks private saved facts first, then [Open Food Facts](https://world.openfoodfacts.org/) (ODbL). Camera frames stay on-device. Requires the Stage 28 tables and trigger in supabase/schema.sql.
- Stage 29: Today’s quick food log selects Breakfast (5:00–11:29 AM), Lunch (11:30 AM–3:30 PM), Dinner (5:30–10:00 PM), or Snacks at all other local times. Move or hide it in Dashboard & layout.
- Stage 30: Optional sodium (mg), total sugars, fiber, saturated fat and added sugars (g) per serving. Nutrition details shows known totals for the selected day. Requires the Stage 30 schema update.
- Stage 31: Full-screen barcode scanner with a targeting frame, on-device ZXing WebAssembly decoding, retry guidance, photo scanning and manual entry. Only barcode digits are sent for lookup.
- Stage 32: Preview calories, macros and other nutrition facts as you adjust serving size and quantity. Edit the food label separately. Logged portions are stored as equivalent label servings.
- Stage 33: Log food opens My foods and Relog meal on Nutrition and Today. Search earlier entries and saved barcodes, including complete barcode lookups saved before logging. Copy a previous meal, adjust servings, add or remove items, then log the draft in one insert. Earlier entries stay unchanged.
- Stage 34: Log food searches saved foods and a local catalog of 7,793 [USDA FoodData Central SR Legacy](https://fdc.nal.usda.gov/download-datasets/) records (April 2018). USDA portions use gram weights and nutrient amounts per 100 g. Missing values stay blank. Rebuild the static catalog with `python3 scripts/usda_catalog.py /path/to/FoodData_Central_sr_legacy_food_csv_2018-04.zip`.

Cards with a dashed border and a **Coming soon** badge are visual placeholders, not working features.

## Branded food and restaurant search

The grocery index uses the [October 2026 USDA branded food CSV](https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_branded_food_csv_2026-10-29.zip). The importer filters U.S. labels to products with known serving weights or volumes and calories, protein, carbohydrate and fat. It converts the amounts per 100 g or ml to one label serving. The app server searches a compressed copy. It receives the search text and pagination offset. No external food search credentials are required.

Restaurant data is adapted from [Snackly’s 2026 US Restaurant Chains Nutrition dataset](https://caloaiapp.com/coach-score-index), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Use the [item CSV](https://huggingface.co/datasets/snacklyapp/us-restaurant-nutrition-coach-score-2026/resolve/main/coach-score-items.csv). The importer keeps guide and curated entries, omits scores and tags, and flags curated entries as estimates. A menu serving may be a single ingredient, side, slice or entrée. Selected estimates were updated against [McDonald’s US](https://www.mcdonalds.com/us/en-us/product/big-mac.html), [McDonald’s US nutrition table](https://nutritioncalculatorus.com/mcdonalds-menu-nutrition/) and [Crunchwrap Supreme nutrition](https://fastfoodnutritioncalc.com/calories/taco-bell-crunchwrap-supreme/).

These are snapshots. To refresh, review the source formats and spot corrections in scripts/search_foods.py, then run `python3 scripts/search_foods.py coach-score-items.csv FoodData_Central_branded_food_csv_2026-10-29.zip`. Omit the ZIP to refresh menus alone. Update the filenames and displayed years for a new release. Run `node --test tests/*.test.mjs` before deploying the regenerated files.
