/**
 * Typed fetch wrapper. Attaches the access token, transparently refreshes
 * once on 401, and never logs tokens or coordinates.
 */

import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setTokens,
} from "../lib/secureStore";

// Simulators/emulators reach the dev machine on localhost; override with
// EXPO_PUBLIC_API_URL for a device on your LAN.
const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`API ${status}: ${code}`);
  }
}

async function refreshTokens(): Promise<boolean> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return false;
  const res = await fetch(`${BASE_URL}/auth/refresh`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });
  if (!res.ok) {
    await clearTokens();
    return false;
  }
  const data = (await res.json()) as { accessToken: string; refreshToken: string };
  await setTokens(data);
  return true;
}

async function request<T>(
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: unknown,
  retried = false,
): Promise<T> {
  const token = await getAccessToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (res.status === 401 && !retried && (await refreshTokens())) {
    return request<T>(method, path, body, true);
  }
  if (!res.ok) {
    const payload = (await res.json().catch(() => ({ error: "unknown" }))) as {
      error?: string;
    };
    throw new ApiError(res.status, payload.error ?? "unknown");
  }
  return (await res.json()) as T;
}

// ---------- API surface ----------

export interface AuthResponse {
  userId: string;
  accessToken: string;
  refreshToken: string;
}

export interface Shop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  rating: string | number;
  rating_count: number;
  price: "$" | "$$" | "$$$";
  attrs: string[];
}

export interface GooglePhoto {
  /** Short-lived image URL from Google. Not stored anywhere. */
  photoUri: string;
  authorName: string | null;
  authorUri: string | null;
}

export interface Recommendation {
  shop: Shop & { rating: number; ratingCount: number };
  score: number;
  distanceMi: number;
  reason: string;
  confidence: "getting_to_know_you" | "high";
  contributions: {
    content: number;
    collab: number;
    quality: number;
    context: number;
    distanceGate: number;
  };
}

export interface PreferencesInput {
  // Onboarding v2. matcha_tea / cold_brew are v1 values the server still accepts.
  brewPref:
    | "espresso"
    | "pour_over_filter"
    | "milk_based"
    | "matcha"
    | "tea"
    | "non_caffeinated"
    | "matcha_tea"
    | "cold_brew";
  primaryUse: "focus_work" | "social" | "quick_grab";
  priceTolerance: "$" | "$$" | "$$$";
  maxDistanceMi: number;
  dietary: ("oat" | "almond" | "soy" | "decaf")[];
  needsWifiOutlets: boolean;
  noisePref?: "quiet" | "some_buzz" | "lively" | "any";
  workNeed?: "none" | "wifi" | "wifi_outlets";
  transport?: "walk" | "bike" | "drive" | "transit";
  foodPref?: "coffee_only" | "pastries" | "meal" | "any";
  sweetness?: "not_sweet" | "a_little" | "sweet";
  /** false = only recommend places the user hasn't been to. */
  showVisited?: boolean;
  parkingNeed?: "yes" | "sometimes" | "no";
}

/** "Recommend me" answers for one request — never saved to your preferences. */
export interface OneTimeAnswers {
  primaryUse?: PreferencesInput["primaryUse"];
  maxDistanceMi?: number;
  noisePref?: NonNullable<PreferencesInput["noisePref"]>;
  workNeed?: NonNullable<PreferencesInput["workNeed"]>;
  /** true = parking matters for this trip. */
  driving?: boolean;
}

export interface ReviewInput {
  shopId: string;
  rating: number; // 1–10, matches the prototype's slider
  orderText?: string;
  note?: string;
  visitedAt?: string; // YYYY-MM-DD
  photoUrl?: string; // from api.uploadReviewPhoto
}

export interface MyReview {
  shop_id: string;
  shop_name: string;
  rating: number;
  order_text: string | null;
  note: string | null;
  visited_at: string | null;
  photo_url: string | null;
  updated_at: string;
}

export interface FeedReview extends Omit<MyReview, "shop_id"> {
  shop_id: string;
  reviewer: string;
  /** Example review from a sample account (npm run seed:samples), labeled in the feed. */
  is_sample?: boolean;
}

/** Passport auto-collection: one card per city. */
export interface CityCollection {
  city: string;
  total_shops: number;
  visited: number;
  saved: number;
}

export interface CityShop extends Shop {
  my_rating: number | null;
  saved: boolean;
}

/** Absolute URL for a server-hosted photo path. */
export function photoUri(photoPath: string): string {
  return `${BASE_URL}${photoPath}`;
}

export const api = {
  register: (email: string, password: string) =>
    request<AuthResponse>("POST", "/auth/register", { email, password }),
  login: (email: string, password: string) =>
    request<AuthResponse>("POST", "/auth/login", { email, password }),
  savePreferences: (prefs: PreferencesInput) =>
    request<{ ok: true }>("PUT", "/preferences", prefs),
  /** Saved answers, used to pre-fill the quiz on a retake. 404 before onboarding. */
  getPreferences: () => request<{ preferences: PreferencesInput }>("GET", "/preferences"),
  getRecommendations: (
    coords?: { lat: number; lng: number },
    opts: { variant?: string; oneTime?: OneTimeAnswers } = {},
  ) =>
    request<{ variant: string; recommendations: Recommendation[] }>("POST", "/recommendations", {
      ...(coords ?? {}),
      ...(opts.variant ? { variant: opts.variant } : {}),
      ...(opts.oneTime ? { oneTime: opts.oneTime } : {}),
    }),
  getShop: (id: string) => request<{ shop: Shop }>("GET", `/shops/${id}`),
  /** Live Google photo + the credit that must be shown with it (404 = none). */
  getShopPhoto: (id: string) => request<GooglePhoto>("GET", `/shops/${id}/photo`),
  logInteraction: (
    shopId: string,
    type: "view" | "tap" | "save" | "dismiss",
    variant?: string,
    oneTime?: OneTimeAnswers,
  ) =>
    request<{ ok: true }>("POST", "/interactions", {
      shopId,
      type,
      variant,
      ...(oneTime ? { context: { oneTime } } : {}),
    }),
  /** User testing: "How well do these picks fit?" for the feed on screen. */
  rateFeed: (body: {
    variant: string;
    rating: number;
    comment?: string;
    shopIds: string[];
    oneTime?: OneTimeAnswers;
  }) => request<{ ok: true }>("POST", "/feedback/feed-rating", body),
  getSavedShops: () => request<{ shops: Shop[] }>("GET", "/interactions/saved"),
  submitReview: (review: ReviewInput) => request<{ ok: true }>("POST", "/reviews", review),
  getMyReviews: () => request<{ reviews: MyReview[] }>("GET", "/reviews/mine"),
  getRecentReviews: () => request<{ reviews: FeedReview[] }>("GET", "/reviews/recent"),
  getMe: () =>
    request<{ email: string; username: string; createdAt: string }>("GET", "/auth/me"),
  getCollections: () =>
    request<{ collections: CityCollection[] }>("GET", "/collections"),
  getCityShops: (city: string) =>
    request<{ city: string; shops: CityShop[] }>(
      "GET",
      `/collections/${encodeURIComponent(city)}`,
    ),
  sendFeedback: (message: string) =>
    request<{ ok: true }>("POST", "/feedback", { message }),
  /** Multipart photo upload; returns the server path for ReviewInput.photoUrl. */
  uploadReviewPhoto: async (localUri: string): Promise<string> => {
    const token = await getAccessToken();
    const form = new FormData();
    const name = localUri.split("/").pop() ?? "photo.jpg";
    const ext = name.split(".").pop()?.toLowerCase();
    const type = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
    // React Native FormData file part
    form.append("photo", { uri: localUri, name, type } as unknown as Blob);
    const res = await fetch(`${BASE_URL}/reviews/photo`, {
      method: "POST",
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: form,
    });
    if (!res.ok) throw new ApiError(res.status, "upload_failed");
    const data = (await res.json()) as { photoUrl: string };
    return data.photoUrl;
  },
};
