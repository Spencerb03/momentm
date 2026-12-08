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
- **Planned:** Supabase for accounts and database (not connected yet).

## Project structure

```
app/
  layout.tsx        Root layout: wraps every page in <AppShell>
  globals.css       Design tokens (CSS variables) + all shared styles
  page.tsx          "/" → redirects to /today
  today/            Today dashboard
  habits/           Habits
  workouts/         Workouts
  challenge/        Challenge (optional)
  progress/         Progress
  profile/          Profile & settings (opened from header icon)
components/
  AppShell.tsx      Header + navigation + content frame
  MainNav.tsx       Main nav (sidebar on desktop, bottom bar on mobile)
  PageHeader.tsx    Page title + description
  Card.tsx          Content container; `placeholder` prop = "Coming soon"
  Icon.tsx          Inline SVG icons
lib/
  navigation.ts     Nav items, app name, tagline (single source of truth)
```

Planned additions (not created yet):

- `lib/types.ts`: shared data shapes (Habit, HabitLog, Workout, ...)
- `lib/supabase.ts`: Supabase client
- `lib/data/`: functions that read/write data, so pages never talk to the database directly

## Status

Stage 1 (foundation): layout, navigation, and placeholder pages only.
Cards with a dashed border and a **Coming soon** badge are visual placeholders, not working features.
