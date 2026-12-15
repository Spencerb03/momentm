// The calendar subscription feed: GET /api/calendar/<token>.ics
// Phone calendars fetch this without signing in. The token (made in
// Settings → Data → Calendar sync) is the only key: the database function
// calendar_feed(token) returns just that user's planned workouts, using the
// public (publishable) key, so this route holds no secrets.

import { createClient } from "@supabase/supabase-js";
import { buildCalendar, type FeedPlan, type FeedSkip } from "@/lib/calendarFeed";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/i, "");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!UUID.test(token)) return new Response("Calendar not found.", { status: 404 });
  if (!url || !key) return new Response("Calendar is not available.", { status: 503 });

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc("calendar_feed", { feed_token: token });
  if (error) return new Response("Calendar is not available right now.", { status: 503 });
  if (!data) return new Response("Calendar not found. The link may have been reset.", { status: 404 });

  const feed = data as { plans: FeedPlan[]; skips: FeedSkip[] };
  return new Response(buildCalendar(feed.plans ?? [], feed.skips ?? []), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="momentm-workouts.ics"',
      "Cache-Control": "private, max-age=300",
    },
  });
}
