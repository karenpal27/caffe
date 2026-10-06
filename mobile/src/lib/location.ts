/**
 * Caffe — cross-platform dynamic location (AGENTS.md §10.2).
 *
 * One module, both platforms: expo-location abstracts CoreLocation and the
 * Android fused location provider. Foreground permission only — Caffe never
 * requests background location.
 *
 * Callers pass the resolved coordinates to `GET /recommendations`; on
 * "denied"/"blocked" the UI shows the manual neighborhood picker and may
 * deep-link to system settings via `openSystemSettings()` when blocked.
 */
import * as Location from "expo-location";
import { Linking } from "react-native";

/** Occidental College — the ranking fallback center (AGENTS.md §7). */
export const OXY_FALLBACK = { lat: 34.1278, lng: -118.2117 } as const;

export interface Coordinates {
  lat: number;
  lng: number;
}

/** Device GPS fix obtained after the user granted foreground permission. */
export interface GpsLocation {
  kind: "gps";
  lat: number;
  lng: number;
}

/** User declined this time; the OS may allow asking again. */
export interface DeniedLocation {
  kind: "denied";
  fallback: Coordinates;
}

/**
 * Permanently blocked ("Don't ask again" / permission disabled in Settings):
 * re-requesting is futile — the UI should offer `openSystemSettings()`.
 */
export interface BlockedLocation {
  kind: "blocked";
  fallback: Coordinates;
}

export type ResolvedLocation = GpsLocation | DeniedLocation | BlockedLocation;

/**
 * Requests foreground location permission and resolves the device position,
 * falling back to the Oxy campus coordinates when unavailable.
 *
 * - granted  → `{ kind: "gps", lat, lng }`
 * - denied   → `{ kind: "denied",  fallback: OXY }` (can re-prompt later)
 * - blocked  → `{ kind: "blocked", fallback: OXY }` (canAskAgain === false;
 *              only system settings can unblock)
 *
 * A GPS read failure after a grant (airplane mode, sensors off, timeout)
 * degrades to `"denied"` so callers always get usable coordinates.
 */
/**
 * Silent launch-time resolve: only succeeds if permission was ALREADY
 * granted — never shows a dialog. Lets a returning user land straight on
 * the home feed without re-tapping through the location gate. Coordinates
 * still live only in memory; nothing is persisted (AGENTS.md §8).
 * Prefers the OS's cached last-known fix for a fast launch.
 */
export async function resolveLocationIfGranted(): Promise<Coordinates | null> {
  const permission = await Location.getForegroundPermissionsAsync();
  if (permission.status !== Location.PermissionStatus.GRANTED) return null;
  try {
    const last = await Location.getLastKnownPositionAsync();
    const position =
      last ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return { lat: position.coords.latitude, lng: position.coords.longitude };
  } catch {
    return null; // fall through to the normal gate
  }
}

/**
 * Human-readable name for coordinates ("Eagle Rock, Los Angeles") via the
 * OS reverse geocoder — no API key, no network call to our server, and
 * the coordinates still never leave the device except for scoring.
 */
export async function placeLabelFor(coords: Coordinates): Promise<string | null> {
  try {
    const [p] = await Location.reverseGeocodeAsync({
      latitude: coords.lat,
      longitude: coords.lng,
    });
    if (!p) return null;
    const locality = p.city ?? p.subregion ?? null;
    const neighborhood = p.district ?? null;
    if (neighborhood && locality && neighborhood !== locality) {
      return `${neighborhood}, ${locality}`;
    }
    return locality ?? p.region ?? null;
  } catch {
    return null;
  }
}

export async function resolveLocationOrFallback(): Promise<ResolvedLocation> {
  const permission = await Location.requestForegroundPermissionsAsync();

  if (permission.status !== Location.PermissionStatus.GRANTED) {
    if (!permission.canAskAgain) {
      return { kind: "blocked", fallback: { ...OXY_FALLBACK } };
    }
    return { kind: "denied", fallback: { ...OXY_FALLBACK } };
  }

  try {
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    return {
      kind: "gps",
      lat: position.coords.latitude,
      lng: position.coords.longitude,
    };
  } catch {
    // Permission granted but no fix available — degrade to the fallback.
    return { kind: "denied", fallback: { ...OXY_FALLBACK } };
  }
}

/**
 * Deep-links to the app's system settings page (iOS Settings / Android app
 * info) so a "blocked" user can re-enable location. Cross-platform via
 * React Native's Linking.
 */
export async function openSystemSettings(): Promise<void> {
  await Linking.openSettings();
}
