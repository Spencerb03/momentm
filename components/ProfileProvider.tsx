"use client";
// Shares the signed-in user's profile (fitness profile + preferences) with
// every page. Until it loads (or if the table is missing) the defaults are used.

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getProfile, saveProfile } from "@/lib/data/profile";
import { DEFAULT_PROFILE } from "@/lib/profile";
import type { Profile } from "@/lib/types";

type ProfileState = {
  profile: Profile;
  loaded: boolean;
  error: string;
  save: (p: Profile) => Promise<void>;
  /** Re-reads the profile (e.g. after a weigh-in updated its weight). */
  reload: () => Promise<void>;
};

const ProfileContext = createContext<ProfileState>({
  profile: DEFAULT_PROFILE,
  loaded: false,
  error: "",
  save: async () => {},
  reload: async () => {},
});

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getProfile()
      .then(setProfile)
      .catch((err: Error) =>
        setError(
          err.message.includes("profiles")
            ? "The profiles table doesn't exist yet. Run supabase/schema.sql in the Supabase SQL Editor, then reload."
            : err.message,
        ),
      )
      .finally(() => setLoaded(true));
  }, []);

  const save = useCallback(async (p: Profile) => {
    setProfile(await saveProfile(p));
    setError("");
  }, []);

  const reload = useCallback(async () => {
    setProfile(await getProfile());
  }, []);

  return (
    <ProfileContext.Provider value={{ profile, loaded, error, save, reload }}>{children}</ProfileContext.Provider>
  );
}

export const useProfile = () => useContext(ProfileContext);
