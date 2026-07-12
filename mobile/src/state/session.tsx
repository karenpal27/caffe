import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api } from "../api/client";
import { clearTokens, getAccessToken, setTokens } from "../lib/secureStore";
import type { Coordinates } from "../lib/location";

type SessionPhase = "loading" | "signedOut" | "needsOnboarding" | "ready";

interface SessionState {
  phase: SessionPhase;
  location: Coordinates | null;
  signIn: (email: string, password: string, mode: "login" | "register") => Promise<void>;
  completeOnboarding: () => void;
  /** Re-opens the taste quiz (Settings → "Retake taste quiz"). */
  editPreferences: () => void;
  /** True when the quiz was re-opened from Settings — a retake can be
   * cancelled with a back button; first-time onboarding cannot. */
  isRetake: boolean;
  setLocation: (loc: Coordinates, label?: string) => void;
  /** Human-readable place name for the current location, when known. */
  locationLabel: string | null;
  /** Clears the resolved location so the LocationGate shows again. */
  clearLocation: () => void;
  /** True when the user explicitly asked to change area — the gate must
   * show the picker instead of silently re-resolving GPS. */
  locationPickerRequested: boolean;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<SessionPhase>("loading");
  const [location, setLocationState] = useState<Coordinates | null>(null);

  useEffect(() => {
    // Restore: token present → assume onboarded (server 409s if not; the
    // Discover screen routes back to onboarding on that error).
    getAccessToken().then((token) => {
      setPhase(token ? "ready" : "signedOut");
    });
  }, []);

  const signIn = useCallback(
    async (email: string, password: string, mode: "login" | "register") => {
      const res =
        mode === "login" ? await api.login(email, password) : await api.register(email, password);
      await setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
      setPhase(mode === "register" ? "needsOnboarding" : "ready");
    },
    [],
  );

  const [isRetake, setIsRetake] = useState(false);
  const completeOnboarding = useCallback(() => {
    setIsRetake(false);
    setPhase("ready");
  }, []);
  const editPreferences = useCallback(() => {
    setIsRetake(true);
    setPhase("needsOnboarding");
  }, []);
  const [locationLabel, setLocationLabel] = useState<string | null>(null);
  const [locationPickerRequested, setLocationPickerRequested] = useState(false);
  const setLocation = useCallback((loc: Coordinates, label?: string) => {
    setLocationState(loc);
    setLocationLabel(label ?? null);
    setLocationPickerRequested(false);
  }, []);
  const clearLocation = useCallback(() => {
    setLocationState(null);
    setLocationLabel(null);
    setLocationPickerRequested(true);
  }, []);

  const signOut = useCallback(async () => {
    await clearTokens();
    setLocationState(null);
    setPhase("signedOut");
  }, []);

  const value = useMemo(
    () => ({
      phase,
      location,
      signIn,
      completeOnboarding,
      editPreferences,
      isRetake,
      setLocation,
      locationLabel,
      clearLocation,
      locationPickerRequested,
      signOut,
    }),
    [phase, location, signIn, completeOnboarding, editPreferences, isRetake, setLocation, locationLabel, clearLocation, locationPickerRequested, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}
