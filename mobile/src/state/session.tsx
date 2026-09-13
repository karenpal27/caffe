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
  /** Passwordless guest session — used on boot, and as a retry on the auth
   * screen if the guest endpoint was briefly unreachable. */
  continueAsGuest: () => Promise<void>;
  completeOnboarding: () => void;
  /** Re-opens the taste quiz (Settings → "Retake taste quiz"). */
  editPreferences: () => void;
  /** Forces onboarding with no cancel — for a user whose token is valid but
   * who has no saved preferences yet (server answers 409 onboarding_required). */
  requireOnboarding: () => void;
  /** True when the quiz was re-opened from Settings — a retake can be
   * cancelled with a back button; first-time onboarding cannot. */
  isRetake: boolean;
  setLocation: (loc: Coordinates, label?: string) => void;
  /** Human-readable place name for the current location, when known. */
  locationLabel: string | null;
  /** Clears the resolved location so the LocationGate shows again. */
  clearLocation: () => void;
  /** Aborts a "change area" and restores the previous location, so the gate
   * is never a dead-end when reached from the feed. */
  cancelLocationChange: () => void;
  /** True when there is a previous location to fall back to (the gate can
   * show a Back button). False on first launch, when there's nowhere to go. */
  canCancelLocation: boolean;
  /** True when the user explicitly asked to change area — the gate must
   * show the picker instead of silently re-resolving GPS. */
  locationPickerRequested: boolean;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<SessionPhase>("loading");
  const [location, setLocationState] = useState<Coordinates | null>(null);
  const [locationLabel, setLocationLabel] = useState<string | null>(null);
  const [prevLocation, setPrevLocation] = useState<{
    coords: Coordinates;
    label: string | null;
  } | null>(null);
  const [locationPickerRequested, setLocationPickerRequested] = useState(false);
  const [isRetake, setIsRetake] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const token = await getAccessToken();
      if (!active) return;
      // Returning device with a token → assume onboarded (Discover routes back
      // to onboarding if the server says otherwise). No token → boot straight
      // in as a guest so there's no sign-in wall; fall back to the auth screen
      // only if the guest endpoint is unavailable (e.g. server down / disabled).
      if (token) {
        setPhase("ready");
        return;
      }
      try {
        const res = await api.guest();
        await setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
        if (active) setPhase("needsOnboarding");
      } catch {
        if (active) setPhase("signedOut");
      }
    })();
    return () => {
      active = false;
    };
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

  const continueAsGuest = useCallback(async () => {
    const res = await api.guest();
    await setTokens({ accessToken: res.accessToken, refreshToken: res.refreshToken });
    setPhase("needsOnboarding");
  }, []);

  const completeOnboarding = useCallback(() => {
    setIsRetake(false);
    setPhase("ready");
  }, []);
  const editPreferences = useCallback(() => {
    setIsRetake(true);
    setPhase("needsOnboarding");
  }, []);
  const requireOnboarding = useCallback(() => {
    setIsRetake(false);
    setPhase("needsOnboarding");
  }, []);

  const setLocation = useCallback((loc: Coordinates, label?: string) => {
    setLocationState(loc);
    setLocationLabel(label ?? null);
    setLocationPickerRequested(false);
  }, []);
  const clearLocation = useCallback(() => {
    // Stash the current location so a "change area" can be cancelled.
    if (location) setPrevLocation({ coords: location, label: locationLabel });
    setLocationState(null);
    setLocationLabel(null);
    setLocationPickerRequested(true);
  }, [location, locationLabel]);
  const cancelLocationChange = useCallback(() => {
    if (!prevLocation) return;
    setLocationState(prevLocation.coords);
    setLocationLabel(prevLocation.label);
    setLocationPickerRequested(false);
  }, [prevLocation]);

  const signOut = useCallback(async () => {
    await clearTokens();
    setLocationState(null);
    setLocationLabel(null);
    setPrevLocation(null);
    setLocationPickerRequested(false);
    setPhase("signedOut");
  }, []);

  const value = useMemo(
    () => ({
      phase,
      location,
      signIn,
      continueAsGuest,
      completeOnboarding,
      editPreferences,
      requireOnboarding,
      isRetake,
      setLocation,
      locationLabel,
      clearLocation,
      cancelLocationChange,
      canCancelLocation: prevLocation !== null,
      locationPickerRequested,
      signOut,
    }),
    [
      phase,
      location,
      signIn,
      continueAsGuest,
      completeOnboarding,
      editPreferences,
      requireOnboarding,
      isRetake,
      setLocation,
      locationLabel,
      clearLocation,
      cancelLocationChange,
      prevLocation,
      locationPickerRequested,
      signOut,
    ],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}
