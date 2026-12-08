import type { Session } from "@supabase/supabase-js";
import { createContext, type ReactNode, use, useCallback, useEffect, useState } from "react";

import { supabase } from "@/lib/supabase";

type SessionState = {
  session: Session | null;
  hasProfile: boolean;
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
  const [hasProfile, setHasProfile] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setHasProfile(false);
      return;
    }
    const { data, error } = await supabase.from("profiles").select("id").eq("id", userId).maybeSingle();
    if (error) {
      console.error("Loading profile failed", error);
      setLoadError("We couldn't load your account. Check your connection and try again.");
      return;
    }
    setLoadError(null);
    setHasProfile(data !== null);
  }, []);

  useEffect(() => {
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      // Supabase advises against awaiting other Supabase calls inside this callback.
      setTimeout(() => {
        loadProfile(nextSession?.user.id).finally(() => setIsLoading(false));
      }, 0);
    });
    return () => subscription.subscription.unsubscribe();
  }, [loadProfile]);

  const refreshProfile = useCallback(() => loadProfile(session?.user.id), [loadProfile, session]);

  return (
    <SessionContext value={{ session, hasProfile, isLoading, loadError, refreshProfile }}>
      {children}
    </SessionContext>
  );
}
