/**
 * Caffe — auth token storage (AGENTS.md §3, §8).
 *
 * Tokens live ONLY in expo-secure-store — Keychain on iOS,
 * Keystore/EncryptedSharedPreferences on Android. Never AsyncStorage.
 */
import * as SecureStore from "expo-secure-store";

const ACCESS_TOKEN_KEY = "caffe.accessToken";
const REFRESH_TOKEN_KEY = "caffe.refreshToken";

export async function getAccessToken(): Promise<string | null> {
  return SecureStore.getItemAsync(ACCESS_TOKEN_KEY);
}

export async function setAccessToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(ACCESS_TOKEN_KEY, token);
}

export async function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
}

export async function setRefreshToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token);
}

/** Persists both tokens from an auth (login/refresh) response. */
export async function setTokens(tokens: {
  accessToken: string;
  refreshToken: string;
}): Promise<void> {
  await Promise.all([
    setAccessToken(tokens.accessToken),
    setRefreshToken(tokens.refreshToken),
  ]);
}

/** Removes both tokens (logout / irrecoverable auth failure). */
export async function clearTokens(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
    SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
  ]);
}
