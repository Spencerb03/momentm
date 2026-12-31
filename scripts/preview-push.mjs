// One signing identity per preview build, shared by all its function instances.
// Recurring delivery will need a stable secret instead of this disposable key.
import { writeFileSync } from "node:fs";
import * as webpush from "web-push";

if (process.env.VERCEL_ENV === "preview" &&
    process.env.VERCEL_GIT_COMMIT_REF === "feat/iphone-pwa" &&
    process.env.NEXT_PUBLIC_SUPABASE_URL === "https://nnyjgksukpklobtmcqwt.supabase.co") {
  writeFileSync(".preview-vapid.json", JSON.stringify(webpush.generateVAPIDKeys()), {mode: 0o600});
}
