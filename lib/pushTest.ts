import type { PushSubscription } from "web-push";

// Only an Apple Web Push endpoint can receive this fixed test message.
// Reconstruct the object rather than forwarding arbitrary client options.
export function appleSubscription(value: unknown): PushSubscription | null {
  if (!value || typeof value !== "object") return null;
  const { endpoint, keys } = value as Partial<PushSubscription>;
  if (typeof endpoint !== "string" || endpoint.length > 2048 ||
      !/^https:\/\/web\.push\.apple\.com\/[A-Za-z0-9_./~%+=-]+$/.test(endpoint) ||
      typeof keys?.auth !== "string" || !/^[\w-]{22}$/.test(keys.auth) ||
      typeof keys.p256dh !== "string" || !/^[\w-]{87}$/.test(keys.p256dh)) return null;
  return { endpoint, keys: { auth: keys.auth, p256dh: keys.p256dh } };
}
