import type { Session } from "@supabase/supabase-js";
import { createContext, type ReactNode, use, useCallback, useEffect, useState } from "react";

import { getProfileById, type Profile } from "@/lib/profiles";
import { supabase } from "@/lib/supabase";

type SessionState = {
  session: Session | null;
  profile: Profile | null;
  isLoading: boolean;
  loadError: string | null;
  refreshProfile: () => Promise<void>;
};

const SessionContext = createContext<SessionState | null>(null);

export function useSession(): SessionState {
  const value = use(SessionContext);
  if (!value) {
    throw new Error("useSession must be used inside <SessionProvider>");
  }
  return value;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  /** Loads the profile for a user. Returns false, changing nothing, if a newer sign in change came first. */
  const loadProfile = useCallback(async (userId: string | undefined, isCurrent: () => boolean = () => true) => {
    if (!userId) {
      setProfile(null);
      return true;
    }
    const result = await getProfileById(userId);
    if (!isCurrent()) {
      return false;
    }
    if (!result.ok) {
      setLoadError("We couldn't load your account. Check your connection and try again.");
      return true;
    }
    setLoadError(null);
    setProfile(result.value);
    return true;
  }, []);

  useEffect(() => {
    // Counts sign in changes, so a slow profile load can't overwrite a newer one.
    let latest = 0;
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      const change = ++latest;
      // Supabase advises against awaiting other Supabase calls inside this callback. The session and its profile
      // are shown together, so an account that has a profile never flashes the finish your profile screen.
      setTimeout(async () => {
        if (await loadProfile(nextSession?.user.id, () => change === latest)) {
          setSession(nextSession);
          setIsLoading(false);
        }
      }, 0);
    });
    return () => subscription.subscription.unsubscribe();
  }, [loadProfile]);

  const refreshProfile = useCallback(async () => {
    await loadProfile(session?.user.id);
  }, [loadProfile, session]);

  return (
    <SessionContext value={{ session, profile, isLoading, loadError, refreshProfile }}>
      {children}
    </SessionContext>
  );
}
