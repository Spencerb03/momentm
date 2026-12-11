// A small per-device settings store: a cached copy in localStorage, shared
// with components through a hook that re-renders when the settings change
// (here or in another tab). Used for layout and general preferences.

import { useSyncExternalStore } from "react";

export function createSettingsStore<T>(
  key: string,
  clean: (raw: unknown) => T,
  fallback: T,
  onApply?: (v: T) => void,
) {
  const EVENT = `${key}:change`;
  let cacheRaw: string | null | undefined;
  let cacheValue = fallback;

  function get(): T {
    const raw =
      typeof window !== "undefined" ? localStorage.getItem(key) : null;
    if (raw !== cacheRaw) {
      cacheRaw = raw;
      try {
        cacheValue = raw ? clean(JSON.parse(raw)) : fallback;
      } catch {
        cacheValue = fallback;
      }
    }
    return cacheValue;
  }

  /** Saves on this device, runs side effects (e.g. page attributes), tells components. */
  function apply(v: T) {
    localStorage.setItem(key, JSON.stringify(v));
    onApply?.(v);
    window.dispatchEvent(new Event(EVENT));
  }

  function subscribe(onChange: () => void) {
    window.addEventListener(EVENT, onChange);
    window.addEventListener("storage", onChange); // other tabs
    return () => {
      window.removeEventListener(EVENT, onChange);
      window.removeEventListener("storage", onChange);
    };
  }

  function use(): T {
    return useSyncExternalStore(subscribe, get, () => fallback);
  }

  return { get, apply, use };
}
