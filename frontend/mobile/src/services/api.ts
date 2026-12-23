/**
 * Mobile API Client & Session Guard (React Native)
 *
 * Security Compliance:
 * - Never writes JWTs to unencrypted AsyncStorage.
 * - Persists encrypted access and refresh tokens in OS Keychain / Keystore via expo-secure-store and caches them in memory.
 * - Automatically attaches Roadmap Step 0 headers:
 *   X-Platform, X-Device, X-App-Version, X-Request-Id
 * - Masks PII before displaying user emails.
 */

import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as ExpoLinking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { Directory, File, Paths } from 'expo-file-system';

WebBrowser.maybeCompleteAuthSession();

if (Platform.OS !== 'web') {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Ignore notification handler init errors on unsupported runtimes
  }
}

const SECURE_STORE_TOKEN_KEY = 'quran_room_access_token';
const SECURE_STORE_REFRESH_TOKEN_KEY = 'quran_room_refresh_token';
const SECURE_STORE_CACHED_USER_KEY = 'quran_room_cached_user';
const SECURE_STORE_LAST_USER_KEY = 'quran_room_last_offline_user';

let mobileAccessToken: string | null = null;
let mobileRefreshToken: string | null = null;
// The token that `mobileAccessToken` renewed, for requests that were already sent.
let replacedAccessToken: string | null = null;
// Who the queued action logs belong to.
let mobileActionUserId: number | null = null;

const SECURE_STORE_DEVICE_ID_KEY = 'quran_room_device_id';
const MOBILE_APP_VERSION = '1.0.0';

function createDeviceId(): string {
  // Identifies an install in the backend logs. Not a secret, so Math.random is enough.
  const part = () => Math.random().toString(36).slice(2, 12).padEnd(10, '0');
  return `rn-${part()}${part()}`;
}

let mobileDeviceId = createDeviceId();

/** Resolves once the ID saved by a previous launch (if any) is loaded. */
const mobileDeviceIdReady: Promise<void> = (async () => {
  if (Platform.OS === 'web') return;
  try {
    const saved = await SecureStore.getItemAsync(SECURE_STORE_DEVICE_ID_KEY);
    if (saved) {
      mobileDeviceId = saved;
    } else {
      await SecureStore.setItemAsync(SECURE_STORE_DEVICE_ID_KEY, mobileDeviceId);
    }
  } catch {
    // Keep the in-memory ID if the keystore is unavailable
  }
})();

function getMobileClientInfo() {
  return {
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    device: mobileDeviceId,
    app_version: MOBILE_APP_VERSION,
  };
}

export function setMobileAuthToken(token: string | null): void {
  mobileAccessToken = token;
}

interface MobileTokens {
  access_token: string;
  refresh_token: string;
}

function isMobileTokens(data: unknown): data is MobileTokens {
  const tokens = data as Partial<MobileTokens> | null;
  return (
    typeof tokens?.access_token === 'string' &&
    typeof tokens.refresh_token === 'string'
  );
}

async function persistMobileTokens(tokens: MobileTokens): Promise<void> {
  mobileAccessToken = tokens.access_token;
  mobileRefreshToken = tokens.refresh_token;
  if (Platform.OS === 'web') return;
  try {
    // The refresh token first: the old one no longer works.
    await SecureStore.setItemAsync(
      SECURE_STORE_REFRESH_TOKEN_KEY,
      tokens.refresh_token
    );
    await SecureStore.setItemAsync(SECURE_STORE_TOKEN_KEY, tokens.access_token);
  } catch {
    // Keep in-memory state if hardware keystore is unavailable
  }
}

export function getMobileAuthToken(): string | null {
  return mobileAccessToken;
}

export async function persistMobileCachedUser(
  user: MobileCurrentUser | null
): Promise<void> {
  if (user) {
    mobileActionUserId = user.id;
    scheduleActionFlush();
  }
  if (Platform.OS === 'web') return;
  try {
    if (user && Number.isInteger(user.id) && user.id > 0) {
      const safeDownloadCount =
        typeof user.download_count === 'number' &&
        Number.isInteger(user.download_count) &&
        user.download_count >= 0
          ? user.download_count
          : 0;
      const payload = JSON.stringify({
        id: user.id,
        username: String(user.username || ''),
        maskedEmail: maskEmailMobile(String(user.email || '')),
        downloadCount: safeDownloadCount,
        isPro: Boolean(
          user.is_pro ||
            user.plan === 'pro' ||
            user.plan === 'premium'
        ),
      });
      await SecureStore.setItemAsync(SECURE_STORE_CACHED_USER_KEY, payload);
      await SecureStore.setItemAsync(SECURE_STORE_LAST_USER_KEY, payload);
    } else {
      await SecureStore.deleteItemAsync(SECURE_STORE_CACHED_USER_KEY);
    }
  } catch {
    // Ignore hardware keystore unavailability
  }
}

export async function readLastKnownOfflineUser(): Promise<MobileCurrentUser | null> {
  if (Platform.OS === 'web') return null;
  try {
    const raw =
      (await SecureStore.getItemAsync(SECURE_STORE_CACHED_USER_KEY)) ||
      (await SecureStore.getItemAsync(SECURE_STORE_LAST_USER_KEY));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      id?: unknown;
      username?: unknown;
      maskedEmail?: unknown;
      isPro?: unknown;
      downloadCount?: unknown;
    } | null;
    if (
      !parsed ||
      typeof parsed.id !== 'number' ||
      !Number.isInteger(parsed.id) ||
      parsed.id <= 0 ||
      typeof parsed.username !== 'string' ||
      !parsed.username
    ) {
      return null;
    }
    return {
      id: parsed.id,
      username: parsed.username,
      email:
        typeof parsed.maskedEmail === 'string' ? parsed.maskedEmail : '***@***',
      is_pro: Boolean(parsed.isPro),
      download_count:
        typeof parsed.downloadCount === 'number' &&
        Number.isInteger(parsed.downloadCount) &&
        parsed.downloadCount >= 0
          ? parsed.downloadCount
          : 0,
      plan: parsed.isPro ? 'premium' : 'free',
    };
  } catch {
    return null;
  }
}

async function readMobileCachedUser(): Promise<MobileCurrentUser | null> {
  if (Platform.OS === 'web') return null;
  try {
    const raw = await SecureStore.getItemAsync(SECURE_STORE_CACHED_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      id?: unknown;
      username?: unknown;
      maskedEmail?: unknown;
      isPro?: unknown;
      downloadCount?: unknown;
    } | null;
    if (
      !parsed ||
      typeof parsed.id !== 'number' ||
      !Number.isInteger(parsed.id) ||
      parsed.id <= 0 ||
      typeof parsed.username !== 'string' ||
      !parsed.username
    ) {
      return null;
    }
    return {
      id: parsed.id,
      username: parsed.username,
      email:
        typeof parsed.maskedEmail === 'string' ? parsed.maskedEmail : '***@***',
      is_pro: Boolean(parsed.isPro),
      download_count:
        typeof parsed.downloadCount === 'number' &&
        Number.isInteger(parsed.downloadCount) &&
        parsed.downloadCount >= 0
          ? parsed.downloadCount
          : 0,
      plan: parsed.isPro ? 'premium' : 'free',
    };
  } catch {
    return null;
  }
}

export function clearMobileSession(): void {
  mobileAccessToken = null;
  mobileRefreshToken = null;
  replacedAccessToken = null;
  mobileActionUserId = null;
  if (Platform.OS !== 'web') {
    void SecureStore.deleteItemAsync(SECURE_STORE_TOKEN_KEY).catch(() => {
      // Ignore deletion failure when key does not exist
    });
    void SecureStore.deleteItemAsync(SECURE_STORE_REFRESH_TOKEN_KEY).catch(() => {
      // Ignore deletion failure when key does not exist
    });
    void SecureStore.deleteItemAsync(SECURE_STORE_CACHED_USER_KEY).catch(() => {
      // Ignore deletion failure when key does not exist
    });
  }
}

/**
 * Signs out: ends the session on the backend, so a copied token stops working,
 * then forgets it here. Offline, the token stays valid until it expires.
 */
export async function logoutMobile(): Promise<void> {
  const token = mobileAccessToken;
  const refreshToken = mobileRefreshToken;
  if (!token) {
    clearMobileSession();
    return;
  }
  const headers = buildMobileHeaders();
  // Taken before clearing: the last actions still belong to this session.
  const pendingActions = flushMobileActions(headers);
  clearMobileSession();
  await pendingActions;
  const endSession = (authorization: string) =>
    mobileFetch(`${getMobileApiBaseUrl()}/auth/logout`, {
      method: 'POST',
      headers: { ...headers, Authorization: authorization },
    });
  try {
    const res = await endSession(`Bearer ${token}`);
    if (res.status === 401 && refreshToken) {
      // The access token had expired, but the session itself is still open.
      const renewed = await requestNewTokens(refreshToken);
      if (typeof renewed === 'object') {
        await endSession(`Bearer ${renewed.access_token}`);
      }
    }
  } catch {
    // Already signed out on this device
  }
}

export function maskEmailMobile(email: string): string {
  const clean = email.trim();
  const atIndex = clean.indexOf('@');
  if (atIndex <= 0) return '***@***';
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex + 1);
  return `${local.charAt(0)}***@${domain.charAt(0)}***`;
}

export function buildMobileHeaders(
  platform: 'ios' | 'android' = Platform.OS === 'ios' ? 'ios' : 'android'
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Platform': platform,
    'X-Device': mobileDeviceId,
    'X-App-Version': MOBILE_APP_VERSION,
    'X-Request-Id': `rn-req-${Date.now()}`,
  };
  if (mobileAccessToken) {
    headers['Authorization'] = `Bearer ${mobileAccessToken}`;
  }
  return headers;
}


/**
 * Resolves the backend API base URL (always ending in /api/v1).
 * Falls back to the Android emulator / iOS simulator loopback addresses.
 */
export function getMobileApiBaseUrl(): string {
  const rawBaseUrl = (
    process.env.EXPO_PUBLIC_API_URL ||
    (Platform.OS === 'android' ? 'http://10.0.2.2:8000' : 'http://127.0.0.1:8000')
  ).replace(/\/+$/, '');
  return rawBaseUrl.endsWith('/api/v1') ? rawBaseUrl : `${rawBaseUrl}/api/v1`;
}

/**
 * Extracts a human-readable message from a FastAPI error payload.
 */
export function extractMobileApiError(data: unknown, fallback: string): string {
  const detail = (data as { detail?: unknown } | null)?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && typeof detail[0]?.msg === 'string') return detail[0].msg;
  return fallback;
}

export interface MobileCurrentUser {
  id: number;
  username: string;
  email: string;
  picture_url?: string | null;
  plan?: 'free' | 'pro' | 'premium' | string;
  is_pro?: boolean;
  download_count?: number;
  city?: MobileCity | null;
}

/** Mirrors the backend's `City` enum; `Global` means not set. */
export const MOBILE_CITIES = [
  'Global',
  'Casablanca',
  'Rabat',
  'Marrakech',
  'Sidi_Slimane',
  'BenGuerir',
  'Guercif',
  'Taoujdate',
  'Sidi_Bibi',
  'Khmissate',
  'Berlin',
] as const;

export type MobileCity = (typeof MOBILE_CITIES)[number];

export function fetchMobileCity(): Promise<MobileCity> {
  return mobilePlaylistRequest<MobileCurrentUser>('GET', '/users/me').then(
    (user) => user.city ?? 'Global'
  );
}

export function updateMobileCity(city: MobileCity): Promise<MobileCurrentUser> {
  return mobilePlaylistRequest<MobileCurrentUser>('PATCH', '/users/me', { city });
}

export interface ApiDownloadResponse {
  download_count: number;
  remaining: number | null;
}

/**
 * Safely reads the `"plan"` claim (`"premium" | "free"`) embedded in `/app`'s JWT payload.
 */
export function readMobileJwtPlanClaim(
  rawToken: string | null = mobileAccessToken
): 'premium' | 'free' | null {
  if (!rawToken) return null;
  try {
    const parts = rawToken.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (base64.length % 4)) % 4;
    const padded = base64 + '='.repeat(padLen);
    if (typeof globalThis.atob !== 'function') return null;
    const jsonStr = globalThis.atob(padded);
    const payload = JSON.parse(jsonStr) as { plan?: unknown } | null;
    if (payload?.plan === 'premium') return 'premium';
    if (payload?.plan === 'free') return 'free';
  } catch {
    // Ignore malformed base64 payload
  }
  return null;
}

/**
 * Exchanges username/password for an access token, verifies the user profile,
 * and persists the JWT in expo-secure-store.
 */
export async function loginMobile(
  username: string,
  password: string
): Promise<MobileCurrentUser> {
  const apiBaseUrl = getMobileApiBaseUrl();
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const formBody = new URLSearchParams();
  formBody.append('username', username);
  formBody.append('password', password);

  const tokenRes = await mobileFetch(`${apiBaseUrl}/auth/mobile/token`, {
    method: 'POST',
    headers: {
      ...buildMobileHeaders(platform),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formBody.toString(),
  });
  const tokenData = await tokenRes.json().catch(() => null);
  if (!tokenRes.ok || !isMobileTokens(tokenData)) {
    throw new Error(
      extractMobileApiError(tokenData, `Login failed (HTTP ${tokenRes.status})`)
    );
  }

  setMobileAuthToken(tokenData.access_token);

  const meRes = await mobileFetch(`${apiBaseUrl}/users/me`, {
    method: 'GET',
    headers: buildMobileHeaders(platform),
  });
  const currentUser = await meRes.json().catch(() => null);
  if (!meRes.ok || !currentUser) {
    setMobileAuthToken(null);
    throw new Error(
      extractMobileApiError(
        currentUser,
        `Failed to fetch user profile (HTTP ${meRes.status})`
      )
    );
  }

  await persistMobileTokens(tokenData);
  await persistMobileCachedUser(currentUser as MobileCurrentUser);
  return currentUser as MobileCurrentUser;
}

/**
 * Validates new tokens against GET /users/me and persists them in expo-secure-store.
 */
async function loginWithTokensMobile(
  tokens: MobileTokens
): Promise<MobileCurrentUser> {
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  setMobileAuthToken(tokens.access_token);

  const meRes = await mobileFetch(`${getMobileApiBaseUrl()}/users/me`, {
    method: 'GET',
    headers: buildMobileHeaders(platform),
  });
  const currentUser = await meRes.json().catch(() => null);
  if (!meRes.ok || !currentUser) {
    setMobileAuthToken(null);
    throw new Error(
      extractMobileApiError(
        currentUser,
        `Google sign-in verification failed (HTTP ${meRes.status})`
      )
    );
  }

  await persistMobileTokens(tokens);
  await persistMobileCachedUser(currentUser as MobileCurrentUser);
  return currentUser as MobileCurrentUser;
}

/** Must match MOBILE_GOOGLE_REDIRECT in the backend. */
const GOOGLE_REDIRECT_URL = 'quranroom://auth/google';

/**
 * Signs in with Google in an in-app browser (PKCE). The link back to the app only
 * carries a one-time code: another app could read that link, but it cannot use the
 * code without `verifier`, which never leaves this function except to the backend.
 */
export async function signInWithGoogleMobile(): Promise<MobileCurrentUser | null> {
  const rawOAuthBase = (
    process.env.EXPO_PUBLIC_OAUTH_URL || getMobileApiBaseUrl()
  ).replace(/\/+$/, '');
  const oauthApiBase = rawOAuthBase.endsWith('/api/v1')
    ? rawOAuthBase
    : `${rawOAuthBase}/api/v1`;

  const verifier = Array.from(Crypto.getRandomBytes(32), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    verifier,
    { encoding: Crypto.CryptoEncoding.BASE64 }
  );
  const challenge = hash.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  const authUrl =
    `${oauthApiBase}/auth/google?redirect_to=${encodeURIComponent(GOOGLE_REDIRECT_URL)}` +
    `&code_challenge=${challenge}`;
  const result = await WebBrowser.openAuthSessionAsync(authUrl, GOOGLE_REDIRECT_URL);
  if (result.type !== 'success' || !result.url) {
    return null;
  }

  const params = ExpoLinking.parse(result.url).queryParams ?? {};
  if (typeof params.oauth_error === 'string') {
    throw new Error(params.oauth_error);
  }
  if (typeof params.code !== 'string') {
    throw new Error('Google sign-in did not return a login code.');
  }

  const res = await mobileFetch(`${oauthApiBase}/auth/google/exchange`, {
    method: 'POST',
    headers: buildMobileHeaders(),
    body: JSON.stringify({ code: params.code, code_verifier: verifier }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !isMobileTokens(data)) {
    throw new Error(
      extractMobileApiError(data, `Google sign-in failed (HTTP ${res.status})`)
    );
  }
  return loginWithTokensMobile(data);
}

/**
 * Restores a previously saved JWT from expo-secure-store on app launch
 * and validates it against GET /users/me. Purges expired/invalid tokens.
 */
export async function restoreMobileSession(): Promise<MobileCurrentUser | null> {
  if (Platform.OS === 'web') return null;
  try {
    const storedToken = await SecureStore.getItemAsync(SECURE_STORE_TOKEN_KEY);
    if (!storedToken) {
      mobileAccessToken = null;
      return null;
    }

    setMobileAuthToken(storedToken);
    mobileRefreshToken = await SecureStore.getItemAsync(
      SECURE_STORE_REFRESH_TOKEN_KEY
    );
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
      const meRes = await mobileFetch(`${getMobileApiBaseUrl()}/users/me`, {
        method: 'GET',
        headers: buildMobileHeaders(platform),
      });

    // A 401 that kept the token means it could not be renewed yet, not a sign-out.
    if (meRes.status === 403 || !mobileAccessToken) {
      clearMobileSession();
      return null;
    }

    const currentUser = await meRes.json().catch(() => null);
    if (!meRes.ok || !currentUser) {
      const cached = await readMobileCachedUser();
      if (cached) {
        return cached;
      }
      setMobileAuthToken(null);
      return null;
    }

    await persistMobileCachedUser(currentUser as MobileCurrentUser);
    return currentUser as MobileCurrentUser;
  } catch {
    reportMobileConnectionState(false);
    const cached = await readMobileCachedUser();
    if (cached) {
      return cached;
    }
    setMobileAuthToken(null);
    return null;
  }
}

/** Verification codes generated by the backend are 8 digits. */
export const VERIFICATION_CODE_LENGTH = 8;

/**
 * Submits the email verification code received after signup via POST body
 * so verification codes never appear in URL query strings or proxy logs.
 */
export async function verifyEmailMobile(userId: number, code: string): Promise<void> {
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new Error('Invalid user.');
  }
  if (!new RegExp(`^\\d{${VERIFICATION_CODE_LENGTH}}$`).test(code)) {
    throw new Error('Invalid verification code format.');
  }

  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const res = await mobileFetch(
    `${getMobileApiBaseUrl()}/users/${encodeURIComponent(String(userId))}/verify`,
    {
      method: 'POST',
      headers: buildMobileHeaders(platform),
      body: JSON.stringify({ code }),
    }
  );
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      extractMobileApiError(data, `Verification failed (HTTP ${res.status})`)
    );
  }
}


// ============================================================================
// Playlists REST API & WebSocket URL Helpers
// ============================================================================

export type PlaylistVisibility = 'public' | 'private';
export type PlaylistEditLicense = 'everyone' | 'invited';

export interface ApiPlaylistSummary {
  id: number;
  owner_id: number;
  name: string;
  visibility: PlaylistVisibility;
  edit_license: PlaylistEditLicense;
  version: number;
  is_member: boolean;
  member_count: number;
}

export interface ApiTrackOut {
  id: number;
  reciter_id: number;
  moshaf_id: number;
  surah_number: number;
  title: string;
  reciter_name: string;
  audio_url: string;
  position: number;
  added_by: number | null;
  added_by_username: string | null;
}

export interface ApiPlaylistDetail extends ApiPlaylistSummary {
  is_owner: boolean;
  can_edit: boolean;
  tracks: ApiTrackOut[];
}

export interface ApiInviteOut {
  user_id: number;
  username: string | null;
  can_edit: boolean;
}

export class MobileApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getMobileWsRoomsUrl(): string {
  const httpBase = getMobileApiBaseUrl();
  const wsBase = httpBase.startsWith('https://')
    ? `wss://${httpBase.slice('https://'.length)}`
    : httpBase.startsWith('http://')
      ? `ws://${httpBase.slice('http://'.length)}`
      : httpBase;
  return `${wsBase}/ws/rooms`;
}

async function mobilePlaylistRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown
): Promise<T> {
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const headers = buildMobileHeaders(platform);
  if (body === undefined) {
    delete headers['Content-Type'];
  }

  const res = await mobileFetch(`${getMobileApiBaseUrl()}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new MobileApiError(
      res.status,
      extractMobileApiError(data, `Request failed (HTTP ${res.status})`)
    );
  }
  return data as T;
}

export function listPlaylistsMobile(): Promise<ApiPlaylistSummary[]> {
  return mobilePlaylistRequest<ApiPlaylistSummary[]>('GET', '/playlists');
}

export function getPlaylistMobile(playlistId: number): Promise<ApiPlaylistDetail> {
  return mobilePlaylistRequest<ApiPlaylistDetail>(
    'GET',
    `/playlists/${encodeURIComponent(String(playlistId))}`
  );
}

export function createPlaylistMobile(payload: {
  name: string;
  visibility: PlaylistVisibility;
  edit_license: PlaylistEditLicense;
}): Promise<ApiPlaylistDetail> {
  return mobilePlaylistRequest<ApiPlaylistDetail>('POST', '/playlists', payload);
}

export function updatePlaylistMobile(
  playlistId: number,
  payload: {
    name?: string;
    visibility?: PlaylistVisibility;
    edit_license?: PlaylistEditLicense;
  }
): Promise<ApiPlaylistDetail> {
  return mobilePlaylistRequest<ApiPlaylistDetail>(
    'PATCH',
    `/playlists/${encodeURIComponent(String(playlistId))}`,
    payload
  );
}

export function deletePlaylistMobile(playlistId: number): Promise<void> {
  return mobilePlaylistRequest<void>(
    'DELETE',
    `/playlists/${encodeURIComponent(String(playlistId))}`
  );
}

export function joinPlaylistMobile(playlistId: number): Promise<ApiPlaylistDetail> {
  return mobilePlaylistRequest<ApiPlaylistDetail>(
    'PUT',
    `/playlists/${encodeURIComponent(String(playlistId))}/join`
  );
}

export function leavePlaylistMobile(playlistId: number): Promise<void> {
  return mobilePlaylistRequest<void>(
    'DELETE',
    `/playlists/${encodeURIComponent(String(playlistId))}/join`
  );
}

export function listPlaylistInvitesMobile(playlistId: number): Promise<ApiInviteOut[]> {
  return mobilePlaylistRequest<ApiInviteOut[]>(
    'GET',
    `/playlists/${encodeURIComponent(String(playlistId))}/invites`
  );
}

export function setPlaylistInviteMobile(
  playlistId: number,
  payload: { username: string; can_edit: boolean }
): Promise<ApiInviteOut> {
  return mobilePlaylistRequest<ApiInviteOut>(
    'PUT',
    `/playlists/${encodeURIComponent(String(playlistId))}/invites`,
    payload
  );
}

export function removePlaylistInviteMobile(
  playlistId: number,
  guestId: number
): Promise<void> {
  return mobilePlaylistRequest<void>(
    'DELETE',
    `/playlists/${encodeURIComponent(String(playlistId))}/invites/${encodeURIComponent(String(guestId))}`
  );
}

export function addPlaylistTrackMobile(
  playlistId: number,
  payload: { reciter_id: number; moshaf_id: number; surah_number: number }
): Promise<ApiPlaylistDetail> {
  return mobilePlaylistRequest<ApiPlaylistDetail>(
    'POST',
    `/playlists/${encodeURIComponent(String(playlistId))}/tracks`,
    payload
  );
}

export function removePlaylistTrackMobile(
  playlistId: number,
  trackId: number
): Promise<ApiPlaylistDetail> {
  return mobilePlaylistRequest<ApiPlaylistDetail>(
    'DELETE',
    `/playlists/${encodeURIComponent(String(playlistId))}/tracks/${encodeURIComponent(String(trackId))}`
  );
}

export function movePlaylistTrackMobile(
  playlistId: number,
  trackId: number,
  afterTrackId: number | null
): Promise<ApiPlaylistDetail> {
  return mobilePlaylistRequest<ApiPlaylistDetail>(
    'POST',
    `/playlists/${encodeURIComponent(String(playlistId))}/tracks/${encodeURIComponent(String(trackId))}/move`,
    { after_track_id: afterTrackId }
  );
}

/**
 * Fetches the visible playlist summaries in server order (owned & joined first)
 * and hydrates each item via GET /playlists/{id} so cards have full track lists,
 * track counts, is_owner, and can_edit immediately.
 */
export async function listPlaylistDetailsMobile(): Promise<ApiPlaylistDetail[]> {
  const summaries = await listPlaylistsMobile();
  const details = await Promise.all(
    summaries.map(async (summary) => {
      try {
        return await getPlaylistMobile(summary.id);
      } catch {
        return {
          ...summary,
          is_owner: false,
          can_edit: summary.edit_license === 'everyone',
          tracks: [],
        } satisfies ApiPlaylistDetail;
      }
    })
  );
  return details;
}

// ============================================================================
// Playlists Real-time WebSocket Room Client (/api/v1/ws/rooms)
// ============================================================================

export interface PlaylistUpdatedEvent {
  playlistId: number;
  version: number;
  action: string;
}

export interface PlaylistRealtimeCallbacks {
  onPlaylistUpdated?: (event: PlaylistUpdatedEvent) => void;
  onAccessRevoked?: (playlistId: number) => void;
  onReconnected?: () => void;
}

const WS_HEARTBEAT_INTERVAL_MS = 25_000;
const WS_RECONNECT_DELAYS_MS = [2_000, 5_000, 10_000, 20_000, 40_000];

function parsePlaylistRoom(room: unknown): number | null {
  if (typeof room !== 'string' || !room.startsWith('playlist:')) return null;
  const rawId = room.slice('playlist:'.length);
  if (!/^\d+$/.test(rawId)) return null;
  const parsed = Number(rawId);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function formatPlaylistRoom(playlistId: number): string {
  return `playlist:${playlistId}`;
}

export class PlaylistRealtimeClient {
  private ws: WebSocket | null = null;
  private sentToken = '';
  private isAuthenticated = false;
  private disposed = false;
  private activePlaylistId: number | null = null;
  private reconnectAttempt = 0;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private callbacks: PlaylistRealtimeCallbacks;
  private hasConnectedOnce = false;

  constructor(callbacks: PlaylistRealtimeCallbacks) {
    this.callbacks = callbacks;
  }

  connect(): void {
    if (this.disposed) return;
    const token = getMobileAuthToken();
    if (!token) return;

    this.cleanupSocketOnly();

    let socket: WebSocket;
    try {
      socket = new WebSocket(getMobileWsRoomsUrl());
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;

    socket.onopen = () => {
      if (this.disposed || this.ws !== socket) return;
      const currentToken = getMobileAuthToken();
      if (!currentToken) {
        this.dispose();
        return;
      }
      this.sentToken = currentToken;
      this.sendRaw({
        type: 'auth',
        token: currentToken,
        client: getMobileClientInfo(),
      });
    };

    socket.onmessage = (event) => {
      if (this.disposed || this.ws !== socket || typeof event.data !== 'string') {
        return;
      }
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(event.data) as Record<string, unknown>;
      } catch {
        return;
      }
      this.handleMessage(msg);
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      this.stopHeartbeat();
      this.isAuthenticated = false;
      this.ws = null;
      if (!this.disposed) {
        this.scheduleReconnect();
      }
    };

    socket.onerror = () => {
      // onclose handles reconnect backoff.
    };
  }

  watchPlaylist(playlistId: number | null): void {
    const prevId = this.activePlaylistId;
    if (prevId === playlistId) return;

    if (prevId !== null && this.isAuthenticated) {
      this.sendRaw({ type: 'leave', room: formatPlaylistRoom(prevId) });
    }

    this.activePlaylistId = playlistId;

    if (playlistId !== null && this.isAuthenticated) {
      this.sendRaw({ type: 'join', room: formatPlaylistRoom(playlistId) });
    }
  }

  dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.cleanupSocketOnly();
  }

  private handleMessage(msg: Record<string, unknown>): void {
    const type = msg.type;
    if (type === 'error' && msg.detail === 'invalid or expired token') {
      // Renewed before the next reconnect.
      void recoverMobileSession(this.sentToken);
      return;
    }

    if (type === 'authenticated') {
      this.isAuthenticated = true;
      this.reconnectAttempt = 0;
      this.startHeartbeat();

      if (this.activePlaylistId !== null) {
        this.sendRaw({
          type: 'join',
          room: formatPlaylistRoom(this.activePlaylistId),
        });
      }

      if (this.hasConnectedOnce) {
        this.callbacks.onReconnected?.();
      }
      this.hasConnectedOnce = true;
      return;
    }

    if (type === 'ping') {
      this.sendRaw({ type: 'heartbeat' });
      return;
    }

    if (type === 'playlist.updated') {
      const playlistId = parsePlaylistRoom(msg.room);
      if (playlistId === null) return;
      const version = typeof msg.version === 'number' ? msg.version : 0;
      const data = (msg.data as Record<string, unknown> | undefined) || {};
      const action = typeof data.action === 'string' ? data.action : 'updated';
      this.callbacks.onPlaylistUpdated?.({ playlistId, version, action });
      return;
    }

    if (type === 'access_revoked') {
      const playlistId = parsePlaylistRoom(msg.room);
      if (playlistId === null) return;
      if (this.activePlaylistId === playlistId) {
        this.activePlaylistId = null;
      }
      this.callbacks.onAccessRevoked?.(playlistId);
    }
  }

  private sendRaw(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch {
        // Socket close handler will recover.
      }
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      this.sendRaw({ type: 'heartbeat' });
    }, WS_HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer) return;
    const delay =
      WS_RECONNECT_DELAYS_MS[
        Math.min(this.reconnectAttempt, WS_RECONNECT_DELAYS_MS.length - 1)
      ];
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private cleanupSocketOnly(): void {
    this.stopHeartbeat();
    this.isAuthenticated = false;
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      old.onopen = null;
      old.onmessage = null;
      old.onclose = null;
      old.onerror = null;
      try {
        old.close();
      } catch {
        // Ignore close error.
      }
    }
  }
}

// ============================================================================
// Profile Avatar Persistence & Local Notification Reminders (Mobile)
// ============================================================================

function sanitizeStorageUserId(userId: string): string {
  return String(userId).replace(/[^a-zA-Z0-9_-]/g, '') || 'default';
}

function getAvatarStorageKey(userId: string): string {
  return `quran_room_avatar_${sanitizeStorageUserId(userId)}`;
}

function getCustomDisplayNameKey(userId: string): string {
  return `quran_room_display_name_${sanitizeStorageUserId(userId)}`;
}

export async function loadMobileCustomDisplayName(
  userId: string
): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    const stored = await SecureStore.getItemAsync(
      getCustomDisplayNameKey(userId)
    );
    const trimmed = stored ? stored.trim() : '';
    return trimmed.length >= 2 && trimmed.length <= 60 ? trimmed : null;
  } catch {
    return null;
  }
}

export async function saveMobileCustomDisplayName(
  userId: string,
  displayName: string
): Promise<string> {
  const cleaned = displayName.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (cleaned.length < 2) {
    throw new Error('Display name must be at least 2 characters.');
  }
  if (Platform.OS !== 'web') {
    try {
      await SecureStore.setItemAsync(getCustomDisplayNameKey(userId), cleaned);
    } catch {
      // Ignore keystore write error
    }
  }
  trackMobileAction('profile.rename');
  return cleaned;
}

export async function getSavedMobileAvatarUri(
  userId: string
): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    const stored = await SecureStore.getItemAsync(getAvatarStorageKey(userId));
    if (!stored) return null;
    if (stored.startsWith('http://') || stored.startsWith('https://')) {
      return stored;
    }
    const localFile = new File(stored);
    return localFile.exists ? localFile.uri : null;
  } catch {
    return null;
  }
}

export async function pickAndPersistMobileAvatar(userId: string): Promise<{
  canceled: boolean;
  permissionDenied: boolean;
  uri: string | null;
}> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    return { canceled: false, permissionDenied: true, uri: null };
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.85,
  });

  if (result.canceled || !result.assets?.[0]?.uri) {
    return { canceled: true, permissionDenied: false, uri: null };
  }

  const pickedUri = result.assets[0].uri;
  trackMobileAction('profile.avatar_change');
  if (Platform.OS === 'web') {
    return { canceled: false, permissionDenied: false, uri: pickedUri };
  }

  const safeId = sanitizeStorageUserId(userId);
  const storageKey = getAvatarStorageKey(userId);
  const destFile = new File(
    Paths.document,
    `avatar_user_${safeId}_${Date.now()}.jpg`
  );
  const srcFile = new File(pickedUri);
  await srcFile.copy(destFile);

  try {
    const docBaseUri = Paths.document.uri.endsWith('/')
      ? Paths.document.uri
      : `${Paths.document.uri}/`;
    const previousUri = await SecureStore.getItemAsync(storageKey);
    if (
      previousUri &&
      previousUri !== destFile.uri &&
      previousUri.startsWith(docBaseUri)
    ) {
      const prevFile = new File(previousUri);
      if (prevFile.exists) {
        prevFile.delete();
      }
    }
  } catch {
    // Ignore cleanup errors on previous avatar file
  }

  await SecureStore.setItemAsync(storageKey, destFile.uri);
  return { canceled: false, permissionDenied: false, uri: destFile.uri };
}

export async function clearSavedMobileAvatar(userId: string): Promise<void> {
  trackMobileAction('profile.avatar_reset');
  if (Platform.OS === 'web') return;
  const storageKey = getAvatarStorageKey(userId);
  try {
    const docBaseUri = Paths.document.uri.endsWith('/')
      ? Paths.document.uri
      : `${Paths.document.uri}/`;
    const previousUri = await SecureStore.getItemAsync(storageKey);
    if (previousUri && previousUri.startsWith(docBaseUri)) {
      const prevFile = new File(previousUri);
      if (prevFile.exists) {
        prevFile.delete();
      }
    }
    await SecureStore.deleteItemAsync(storageKey);
  } catch {
    // Ignore cleanup error
  }
}

export interface MobileNotificationPrefs {
  dailyWird: boolean;
  dailyWirdHour: number;
  dailyWirdMinute: number;
  kahfFriday: boolean;
  halaqahs: boolean;
  adhkar: boolean;
}

export const DEFAULT_MOBILE_NOTIFICATION_PREFS: MobileNotificationPrefs = {
  dailyWird: false,
  dailyWirdHour: 5,
  dailyWirdMinute: 30,
  kahfFriday: false,
  halaqahs: false,
  adhkar: false,
};

const REMINDER_CHANNEL_ID = 'quran-room-reminders';
const MANAGED_REMINDER_IDS = [
  'qr-reminder-daily-wird',
  'qr-reminder-friday-kahf',
  'qr-reminder-adhkar-morning',
  'qr-reminder-adhkar-evening',
  'qr-reminder-halaqahs-evening',
] as const;

function getNotifPrefsKey(userId: string): string {
  return `quran_room_notif_prefs_${sanitizeStorageUserId(userId)}`;
}

export async function loadMobileNotificationPrefs(
  userId: string
): Promise<MobileNotificationPrefs> {
  if (Platform.OS === 'web') return DEFAULT_MOBILE_NOTIFICATION_PREFS;
  try {
    const raw = await SecureStore.getItemAsync(getNotifPrefsKey(userId));
    if (!raw) return DEFAULT_MOBILE_NOTIFICATION_PREFS;
    const parsed = JSON.parse(raw) as Partial<MobileNotificationPrefs>;
    const hour =
      typeof parsed.dailyWirdHour === 'number' &&
      parsed.dailyWirdHour >= 0 &&
      parsed.dailyWirdHour <= 23
        ? Math.floor(parsed.dailyWirdHour)
        : 5;
    const minute =
      typeof parsed.dailyWirdMinute === 'number' &&
      parsed.dailyWirdMinute >= 0 &&
      parsed.dailyWirdMinute <= 59
        ? Math.floor(parsed.dailyWirdMinute)
        : 30;
    return {
      dailyWird: Boolean(parsed.dailyWird),
      dailyWirdHour: hour,
      dailyWirdMinute: minute,
      kahfFriday: Boolean(parsed.kahfFriday),
      halaqahs: Boolean(parsed.halaqahs),
      adhkar: Boolean(parsed.adhkar),
    };
  } catch {
    return DEFAULT_MOBILE_NOTIFICATION_PREFS;
  }
}

async function saveMobileNotificationPrefs(
  userId: string,
  prefs: MobileNotificationPrefs
): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await SecureStore.setItemAsync(
      getNotifPrefsKey(userId),
      JSON.stringify(prefs)
    );
  } catch {
    // Ignore keystore write failure
  }
}

async function ensureMobileNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
      name: 'Muslim Room Reminders',
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#D4AF37',
    });
  }

  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;

  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export async function syncMobileNotificationReminders(
  userId: string,
  prefs: MobileNotificationPrefs,
  lang: 'en' | 'ar'
): Promise<{ granted: boolean; scheduledCount: number }> {
  if (Platform.OS === 'web') {
    return { granted: false, scheduledCount: 0 };
  }

  for (const id of MANAGED_REMINDER_IDS) {
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => {
      // Ignore if not previously scheduled
    });
  }

  const anyEnabled =
    prefs.dailyWird || prefs.kahfFriday || prefs.halaqahs || prefs.adhkar;

  if (!anyEnabled) {
    await saveMobileNotificationPrefs(userId, prefs);
    return { granted: true, scheduledCount: 0 };
  }

  const granted = await ensureMobileNotificationPermissions();
  if (!granted) {
    const disabledPrefs: MobileNotificationPrefs = {
      ...prefs,
      dailyWird: false,
      kahfFriday: false,
      halaqahs: false,
      adhkar: false,
    };
    await saveMobileNotificationPrefs(userId, disabledPrefs);
    return { granted: false, scheduledCount: 0 };
  }

  let scheduledCount = 0;

  if (prefs.dailyWird) {
    await Notifications.scheduleNotificationAsync({
      identifier: 'qr-reminder-daily-wird',
      content: {
        title: lang === 'ar' ? 'ورد القرآن اليومي' : 'Daily Quran Wird',
        body:
          lang === 'ar'
            ? 'حان موعد وردك اليومي من تلاوة واستماع القرآن الكريم.'
            : 'Time for your daily Quran recitation and listening wird.',
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        channelId: REMINDER_CHANNEL_ID,
        hour: prefs.dailyWirdHour,
        minute: prefs.dailyWirdMinute,
      },
    });
    scheduledCount += 1;
  }

  if (prefs.kahfFriday) {
    await Notifications.scheduleNotificationAsync({
      identifier: 'qr-reminder-friday-kahf',
      content: {
        title:
          lang === 'ar'
            ? 'جمعة مباركة • سورة الكهف'
            : 'Jumu’ah Reminder • Surah Al-Kahf',
        body:
          lang === 'ar'
            ? 'لا تنسَ قراءة أو استماع سورة الكهف اليوم — نور ما بين الجمعتين.'
            : 'Illuminate your Friday with Surah Al-Kahf recitation today.',
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        channelId: REMINDER_CHANNEL_ID,
        weekday: 6, // Friday (1 = Sunday .. 7 = Saturday)
        hour: 9,
        minute: 0,
      },
    });
    scheduledCount += 1;
  }

  if (prefs.adhkar) {
    await Notifications.scheduleNotificationAsync({
      identifier: 'qr-reminder-adhkar-morning',
      content: {
        title: lang === 'ar' ? 'أذكار الصباح' : 'Morning Adhkar',
        body:
          lang === 'ar'
            ? 'ابدأ صباحك بذكر الله والتحصين اليومي.'
            : 'Begin your morning with remembrance of Allah and daily protection.',
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        channelId: REMINDER_CHANNEL_ID,
        hour: 7,
        minute: 0,
      },
    });

    await Notifications.scheduleNotificationAsync({
      identifier: 'qr-reminder-adhkar-evening',
      content: {
        title: lang === 'ar' ? 'أذكار المساء' : 'Evening Adhkar',
        body:
          lang === 'ar'
            ? 'حان وقت أذكار المساء والسكينة.'
            : 'Time for your evening Adhkar and tranquil reflection.',
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        channelId: REMINDER_CHANNEL_ID,
        hour: 17,
        minute: 30,
      },
    });
    scheduledCount += 2;
  }

  if (prefs.halaqahs) {
    await Notifications.scheduleNotificationAsync({
      identifier: 'qr-reminder-halaqahs-evening',
      content: {
        title:
          lang === 'ar' ? 'مجالس المساء' : 'Evening Majlis',
        body:
          lang === 'ar'
            ? 'تفقد المجالس المباشرة النشطة الآن.'
            : 'Check live Majlis rooms starting this evening.',
        sound: 'default',
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        channelId: REMINDER_CHANNEL_ID,
        hour: 20,
        minute: 30,
      },
    });
    scheduledCount += 1;
  }

  await saveMobileNotificationPrefs(userId, prefs);
  return { granted: true, scheduledCount };
}

export async function sendTestMobileNotification(
  lang: 'en' | 'ar'
): Promise<boolean> {
  const granted = await ensureMobileNotificationPermissions();
  if (!granted) return false;

  await Notifications.scheduleNotificationAsync({
    content: {
      title:
        lang === 'ar'
          ? 'غرفة المسلم • تنبيه تجريبي'
          : 'Muslim Room • Test Reminder',
      body:
        lang === 'ar'
          ? 'تذكيرات التلاوة والأوراد تعمل بنجاح على جهازك.'
          : 'Your Quran recitation and wird reminders are active and working!',
      sound: 'default',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      channelId: REMINDER_CHANNEL_ID,
      seconds: 2,
      repeats: false,
    },
  });
  return true;
}

// ============================================================================
// Recent Recitations History & Password Reset Helpers (Mobile)
// ============================================================================

export interface MobileRecentRecitation {
  key: string;
  surahNumber: number;
  reciterId: number;
  moshafId: number;
  title: string;
  reciterName: string;
  audioUrl: string;
  playlistId?: number;
  playedAt: number;
}

const MAX_RECENT_RECITATIONS = 15;
let inMemoryRecentFallback: MobileRecentRecitation[] = [];

function getRecentRecitationsFile(userId: string): File {
  const safeId = sanitizeStorageUserId(userId);
  return new File(Paths.document, `recent_recitations_${safeId}.json`);
}

export async function loadMobileRecentRecitations(
  userId: string
): Promise<MobileRecentRecitation[]> {
  if (Platform.OS === 'web') return inMemoryRecentFallback;
  try {
    const file = getRecentRecitationsFile(userId);
    if (!file.exists) return [];
    const raw = await file.text();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is MobileRecentRecitation =>
          Boolean(item) &&
          typeof item.key === 'string' &&
          typeof item.surahNumber === 'number' &&
          typeof item.reciterId === 'number' &&
          typeof item.moshafId === 'number' &&
          typeof item.audioUrl === 'string' &&
          typeof item.playedAt === 'number'
      )
      .slice(0, MAX_RECENT_RECITATIONS);
  } catch {
    return [];
  }
}

export async function recordMobileRecentRecitation(
  userId: string,
  entry: Omit<MobileRecentRecitation, 'key' | 'playedAt'>
): Promise<MobileRecentRecitation[]> {
  const key = `${entry.reciterId}-${entry.moshafId}-${entry.surahNumber}`;
  trackMobileAction('playback.start', key);
  const newItem: MobileRecentRecitation = {
    ...entry,
    key,
    playedAt: Date.now(),
  };

  const existing = await loadMobileRecentRecitations(userId);
  const updated = [
    newItem,
    ...existing.filter((item) => item.key !== key),
  ].slice(0, MAX_RECENT_RECITATIONS);

  if (Platform.OS === 'web') {
    inMemoryRecentFallback = updated;
    return updated;
  }

  try {
    const file = getRecentRecitationsFile(userId);
    await file.write(JSON.stringify(updated));
  } catch {
    // Ignore filesystem write error
  }
  return updated;
}

export async function clearMobileRecentRecitations(
  userId: string
): Promise<void> {
  trackMobileAction('history.clear');
  if (Platform.OS === 'web') {
    inMemoryRecentFallback = [];
    return;
  }
  try {
    const file = getRecentRecitationsFile(userId);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore file delete error
  }
}

/**
 * Requests a password reset email for an unauthenticated user on the Login screen
 * (`POST /api/v1/auth/forgot-password`), returning a masked version of the entered email.
 */
export async function requestMobileForgotPasswordByEmail(
  rawEmail: string
): Promise<{ maskedEmail: string }> {
  const trimmed = rawEmail.trim();
  if (!trimmed || !trimmed.includes('@') || trimmed.length > 254) {
    throw new Error('Please enter a valid email address.');
  }

  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const res = await mobileFetch(`${getMobileApiBaseUrl()}/auth/forgot-password`, {
    method: 'POST',
    headers: buildMobileHeaders(platform),
    body: JSON.stringify({ email: trimmed }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      extractMobileApiError(
        data,
        `Could not request password reset (HTTP ${res.status})`
      )
    );
  }

  return { maskedEmail: maskEmailMobile(trimmed) };
}

/**
 * Requests a password reset code/link for the currently authenticated user
 * (`GET /users/me` -> `POST /auth/forgot-password`), returning only the masked email.
 */
export async function requestMobilePasswordResetForCurrentUser(): Promise<{
  maskedEmail: string;
}> {
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const apiBase = getMobileApiBaseUrl();

  const meRes = await mobileFetch(`${apiBase}/users/me`, {
    method: 'GET',
    headers: buildMobileHeaders(platform),
  });
  const meData = (await meRes.json().catch(() => null)) as {
    email?: unknown;
    join_method?: unknown;
    detail?: unknown;
  } | null;

  if (!meRes.ok || typeof meData?.email !== 'string') {
    throw new Error(
      extractMobileApiError(
        meData,
        `Unable to verify account email (HTTP ${meRes.status})`
      )
    );
  }

  if (meData.join_method === 'google') {
    throw new Error(
      'This account signs in with Google and does not use a password.'
    );
  }

  const forgotRes = await mobileFetch(`${apiBase}/auth/forgot-password`, {
    method: 'POST',
    headers: buildMobileHeaders(platform),
    body: JSON.stringify({ email: meData.email }),
  });
  const forgotData = await forgotRes.json().catch(() => null);
  if (!forgotRes.ok) {
    throw new Error(
      extractMobileApiError(
        forgotData,
        `Could not request password reset (HTTP ${forgotRes.status})`
      )
    );
  }

  return { maskedEmail: maskEmailMobile(meData.email) };
}

function extractPasswordResetToken(rawTokenOrLink: string): string {
  const trimmed = rawTokenOrLink.trim();
  const qIdx = trimmed.indexOf('token=');
  if (qIdx !== -1) {
    const rest = trimmed.slice(qIdx + 'token='.length);
    const ampIdx = rest.indexOf('&');
    const rawVal = ampIdx !== -1 ? rest.slice(0, ampIdx) : rest;
    try {
      return decodeURIComponent(rawVal).trim();
    } catch {
      return rawVal.trim();
    }
  }
  return trimmed;
}

/**
 * Completes a password reset using the token from the reset email
 * (`POST /auth/reset-password`).
 */
export async function submitMobilePasswordReset(
  rawTokenOrLink: string,
  newPassword: string
): Promise<void> {
  const token = extractPasswordResetToken(rawTokenOrLink);
  if (!token) {
    throw new Error('Please enter the reset token from your email.');
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    throw new Error('New password must be between 8 and 128 characters.');
  }

  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  const res = await mobileFetch(`${getMobileApiBaseUrl()}/auth/reset-password`, {
    method: 'POST',
    headers: buildMobileHeaders(platform),
    body: JSON.stringify({
      token,
      new_password: newPassword,
    }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      extractMobileApiError(
        data,
        `Password reset failed (HTTP ${res.status})`
      )
    );
  }
}

// ============================================================================
// Favorite Reciter Setting & Home Search History (On-Device Persistence)
// ============================================================================

const DEFAULT_FAVORITE_RECITER_ID = 'abdulbaset';
let inMemoryFavoriteReciterId = DEFAULT_FAVORITE_RECITER_ID;

function getFavoriteReciterKey(userId: string): string {
  return `quran_room_fav_reciter_${sanitizeStorageUserId(userId)}`;
}

export async function loadMobileFavoriteReciterId(
  userId: string
): Promise<string> {
  if (Platform.OS === 'web') return inMemoryFavoriteReciterId;
  try {
    const raw = await SecureStore.getItemAsync(getFavoriteReciterKey(userId));
    if (!raw || !/^[a-z0-9_-]{2,32}$/i.test(raw)) {
      return DEFAULT_FAVORITE_RECITER_ID;
    }
    return raw;
  } catch {
    return DEFAULT_FAVORITE_RECITER_ID;
  }
}

export async function saveMobileFavoriteReciterId(
  userId: string,
  reciterId: string
): Promise<void> {
  const cleanId = reciterId.trim();
  if (!/^[a-z0-9_-]{2,32}$/i.test(cleanId)) return;
  trackMobileAction('reciter.favorite', cleanId);
  if (Platform.OS === 'web') {
    inMemoryFavoriteReciterId = cleanId;
    return;
  }
  try {
    await SecureStore.setItemAsync(getFavoriteReciterKey(userId), cleanId);
  } catch {
    // Ignore keystore write failure
  }
}

export interface MobileSearchHistoryItem {
  key: string;
  kind: 'surah' | 'reciter';
  surahNumber?: number;
  reciterId?: string;
  searchedAt: number;
}

const MAX_SEARCH_HISTORY_ITEMS = 12;
let inMemorySearchHistoryFallback: MobileSearchHistoryItem[] = [];

function getSearchHistoryFile(userId: string): File {
  const safeId = sanitizeStorageUserId(userId);
  return new File(Paths.document, `search_history_${safeId}.json`);
}

export async function loadMobileSearchHistory(
  userId: string
): Promise<MobileSearchHistoryItem[]> {
  if (Platform.OS === 'web') return inMemorySearchHistoryFallback;
  try {
    const file = getSearchHistoryFile(userId);
    if (!file.exists) return [];
    const raw = await file.text();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is MobileSearchHistoryItem =>
          Boolean(item) &&
          typeof item.key === 'string' &&
          (item.kind === 'surah' || item.kind === 'reciter') &&
          typeof item.searchedAt === 'number' &&
          (item.kind === 'surah'
            ? typeof item.surahNumber === 'number' &&
              item.surahNumber >= 1 &&
              item.surahNumber <= 114
            : typeof item.reciterId === 'string' &&
              /^[a-z0-9_-]{2,32}$/i.test(item.reciterId))
      )
      .slice(0, MAX_SEARCH_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

async function persistMobileSearchHistory(
  userId: string,
  items: MobileSearchHistoryItem[]
): Promise<MobileSearchHistoryItem[]> {
  const trimmed = items.slice(0, MAX_SEARCH_HISTORY_ITEMS);
  if (Platform.OS === 'web') {
    inMemorySearchHistoryFallback = trimmed;
    return trimmed;
  }
  try {
    const file = getSearchHistoryFile(userId);
    await file.write(JSON.stringify(trimmed));
  } catch {
    // Ignore file write error
  }
  return trimmed;
}

export async function recordMobileSearchHistoryItem(
  userId: string,
  entry:
    | { kind: 'surah'; surahNumber: number }
    | { kind: 'reciter'; reciterId: string }
): Promise<MobileSearchHistoryItem[]> {
  const key =
    entry.kind === 'surah'
      ? `surah-${entry.surahNumber}`
      : `reciter-${entry.reciterId}`;
  trackMobileAction('search.select', key);
  const newItem: MobileSearchHistoryItem =
    entry.kind === 'surah'
      ? {
          key,
          kind: 'surah',
          surahNumber: entry.surahNumber,
          searchedAt: Date.now(),
        }
      : {
          key,
          kind: 'reciter',
          reciterId: entry.reciterId,
          searchedAt: Date.now(),
        };

  const existing = await loadMobileSearchHistory(userId);
  const updated = [newItem, ...existing.filter((item) => item.key !== key)];
  return persistMobileSearchHistory(userId, updated);
}

export async function removeMobileSearchHistoryItem(
  userId: string,
  key: string
): Promise<MobileSearchHistoryItem[]> {
  trackMobileAction('search.remove', key);
  const existing = await loadMobileSearchHistory(userId);
  const updated = existing.filter((item) => item.key !== key);
  return persistMobileSearchHistory(userId, updated);
}

export async function clearMobileSearchHistory(userId: string): Promise<void> {
  trackMobileAction('search.clear');
  if (Platform.OS === 'web') {
    inMemorySearchHistoryFallback = [];
    return;
  }
  try {
    const file = getSearchHistoryFile(userId);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore file delete error
  }
}

// ============================================================================
// Community Rooms (Backend `/trackvote`) + Realtime `trackvote:<id>` rooms
// ============================================================================

export type TrackVoteVisibility = 'public' | 'private';
export type TrackVoteLicense = 'everyone' | 'invited';

export interface ApiTrackRef {
  reciter_id: number;
  moshaf_id: number;
  surah_number: number;
}

export interface ApiVoteSuggestion extends ApiTrackRef {
  id: number;
  suggested_by: number | null;
  suggested_by_username: string | null;
  votes: number;
  voted: boolean;
}

export interface ApiVoteEventSummary {
  id: number;
  owner_id: number;
  title: string;
  visibility: TrackVoteVisibility;
  vote_license: TrackVoteLicense;
  version: number;
  is_member: boolean;
  member_count: number;
  next_track: ApiVoteSuggestion | null;
  now_playing: ApiTrackRef | null;
}

export interface ApiVoteEventDetail extends ApiVoteEventSummary {
  is_owner: boolean;
  can_vote: boolean;
  suggestions: ApiVoteSuggestion[];
}

export interface ApiVoteInviteOut {
  user_id: number;
  username: string | null;
}

function voteEventPathMobile(eventId: number, suffix = ''): string {
  return `/trackvote/${encodeURIComponent(String(eventId))}${suffix}`;
}

export function listVoteEventsMobile(): Promise<ApiVoteEventSummary[]> {
  return mobilePlaylistRequest<ApiVoteEventSummary[]>('GET', '/trackvote');
}

export function getVoteEventMobile(eventId: number): Promise<ApiVoteEventDetail> {
  return mobilePlaylistRequest<ApiVoteEventDetail>('GET', voteEventPathMobile(eventId));
}

export interface ApiBeaconInput {
  uuid: string;
  major: number;
  minor: number;
  is_active?: boolean;
}

export interface ApiBeaconDetection {
  detected: boolean;
  beacon: { id: number | null; uuid: string; major: number; minor: number; vote_event_id: number | null } | null;
  event: { id: number; title: string } | null;
}

export function detectBeaconMobile(
  uuid: string,
  major: number,
  minor: number
): Promise<ApiBeaconDetection> {
  const qs = `uuid=${encodeURIComponent(uuid)}&major=${major}&minor=${minor}`;
  return mobilePlaylistRequest<ApiBeaconDetection>('GET', `/beacons/detect?${qs}`);
}

export function createVoteEventMobile(payload: {
  title: string;
  visibility: TrackVoteVisibility;
  vote_license: TrackVoteLicense;
  beacon?: ApiBeaconInput;
}): Promise<ApiVoteEventDetail> {
  return mobilePlaylistRequest<ApiVoteEventDetail>('POST', '/trackvote', payload);
}

export function updateVoteEventMobile(
  eventId: number,
  payload: {
    title?: string;
    visibility?: TrackVoteVisibility;
    vote_license?: TrackVoteLicense;
  }
): Promise<ApiVoteEventDetail> {
  return mobilePlaylistRequest<ApiVoteEventDetail>(
    'PATCH',
    voteEventPathMobile(eventId),
    payload
  );
}

export function deleteVoteEventMobile(eventId: number): Promise<void> {
  return mobilePlaylistRequest<void>('DELETE', voteEventPathMobile(eventId));
}

export function joinVoteEventMobile(eventId: number): Promise<ApiVoteEventDetail> {
  return mobilePlaylistRequest<ApiVoteEventDetail>(
    'PUT',
    voteEventPathMobile(eventId, '/join')
  );
}

export function leaveVoteEventMobile(eventId: number): Promise<void> {
  return mobilePlaylistRequest<void>('DELETE', voteEventPathMobile(eventId, '/join'));
}

export function listVoteEventInvitesMobile(
  eventId: number
): Promise<ApiVoteInviteOut[]> {
  return mobilePlaylistRequest<ApiVoteInviteOut[]>(
    'GET',
    voteEventPathMobile(eventId, '/invites')
  );
}

export function inviteToVoteEventMobile(
  eventId: number,
  username: string
): Promise<ApiVoteInviteOut> {
  return mobilePlaylistRequest<ApiVoteInviteOut>(
    'PUT',
    voteEventPathMobile(eventId, '/invites'),
    { username: username.trim() }
  );
}

export function removeVoteEventInviteMobile(
  eventId: number,
  guestId: number
): Promise<void> {
  return mobilePlaylistRequest<void>(
    'DELETE',
    voteEventPathMobile(eventId, `/invites/${encodeURIComponent(String(guestId))}`)
  );
}

export function suggestVoteTrackMobile(
  eventId: number,
  track: ApiTrackRef
): Promise<ApiVoteEventDetail> {
  return mobilePlaylistRequest<ApiVoteEventDetail>(
    'POST',
    voteEventPathMobile(eventId, '/suggestions'),
    track
  );
}

export function removeVoteSuggestionMobile(
  eventId: number,
  suggestionId: number
): Promise<ApiVoteEventDetail> {
  return mobilePlaylistRequest<ApiVoteEventDetail>(
    'DELETE',
    voteEventPathMobile(
      eventId,
      `/suggestions/${encodeURIComponent(String(suggestionId))}`
    )
  );
}

export function voteSuggestionMobile(
  eventId: number,
  suggestionId: number
): Promise<ApiVoteEventDetail> {
  return mobilePlaylistRequest<ApiVoteEventDetail>(
    'PUT',
    voteEventPathMobile(
      eventId,
      `/suggestions/${encodeURIComponent(String(suggestionId))}/vote`
    )
  );
}

export function unvoteSuggestionMobile(
  eventId: number,
  suggestionId: number
): Promise<ApiVoteEventDetail> {
  return mobilePlaylistRequest<ApiVoteEventDetail>(
    'DELETE',
    voteEventPathMobile(
      eventId,
      `/suggestions/${encodeURIComponent(String(suggestionId))}/vote`
    )
  );
}

export function advanceVoteEventMobile(
  eventId: number
): Promise<ApiVoteEventDetail> {
  return mobilePlaylistRequest<ApiVoteEventDetail>(
    'POST',
    voteEventPathMobile(eventId, '/advance')
  );
}

export interface VoteRoomPlaybackSync extends ApiTrackRef {
  position_sec: number;
  playing: boolean;
  sent_at_ms: number;
}

function parseMobileVoteRoom(room: unknown): number | null {
  if (typeof room !== 'string' || !room.startsWith('trackvote:')) return null;
  const raw = room.slice('trackvote:'.length);
  if (!/^\d{1,9}$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function parseMobilePlaybackSync(data: unknown): VoteRoomPlaybackSync | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (d.kind !== 'playback') return null;
  const isInt = (v: unknown, min: number, max: number) =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
  if (
    !isInt(d.reciter_id, 1, 1_000_000) ||
    !isInt(d.moshaf_id, 1, 1_000_000) ||
    !isInt(d.surah_number, 1, 114) ||
    typeof d.position_sec !== 'number' ||
    !Number.isFinite(d.position_sec) ||
    d.position_sec < 0 ||
    d.position_sec > 6 * 3600 ||
    typeof d.playing !== 'boolean' ||
    typeof d.sent_at_ms !== 'number' ||
    !Number.isFinite(d.sent_at_ms)
  ) {
    return null;
  }
  return {
    reciter_id: d.reciter_id as number,
    moshaf_id: d.moshaf_id as number,
    surah_number: d.surah_number as number,
    position_sec: d.position_sec,
    playing: d.playing,
    sent_at_ms: d.sent_at_ms,
  };
}

export interface VoteRoomRealtimeCallbacks {
  onEventUpdated?: (event: {
    eventId: number;
    version: number;
    action: string;
  }) => void;
  onAccessRevoked?: (eventId: number) => void;
  onPlaybackSync?: (eventId: number, sync: VoteRoomPlaybackSync) => void;
  onReconnected?: () => void;
}

export class VoteRoomRealtimeClient {
  private ws: WebSocket | null = null;
  private sentToken = '';
  private isAuthenticated = false;
  private disposed = false;
  private activeEventId: number | null = null;
  private reconnectAttempt = 0;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private hasConnectedOnce = false;
  private callbacks: VoteRoomRealtimeCallbacks;

  constructor(callbacks: VoteRoomRealtimeCallbacks) {
    this.callbacks = callbacks;
  }

  connect(): void {
    if (this.disposed) return;
    if (!getMobileAuthToken()) return;
    this.cleanupSocketOnly();

    let socket: WebSocket;
    try {
      socket = new WebSocket(getMobileWsRoomsUrl());
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = socket;

    socket.onopen = () => {
      if (this.disposed || this.ws !== socket) return;
      const token = getMobileAuthToken();
      if (!token) {
        this.dispose();
        return;
      }
      this.sentToken = token;
      this.sendRaw({ type: 'auth', token, client: getMobileClientInfo() });
    };

    socket.onmessage = (event) => {
      if (
        this.disposed ||
        this.ws !== socket ||
        typeof event.data !== 'string'
      ) {
        return;
      }
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(event.data) as Record<string, unknown>;
      } catch {
        return;
      }
      this.handleMessage(msg);
    };

    socket.onclose = () => {
      if (this.ws !== socket) return;
      this.stopHeartbeat();
      this.isAuthenticated = false;
      this.ws = null;
      if (!this.disposed) this.scheduleReconnect();
    };

    socket.onerror = () => {
      // onclose handles reconnect backoff.
    };
  }

  watchEvent(eventId: number | null): void {
    const prevId = this.activeEventId;
    if (prevId === eventId) return;
    if (prevId !== null && this.isAuthenticated) {
      this.sendRaw({ type: 'leave', room: `trackvote:${prevId}` });
    }
    this.activeEventId = eventId;
    if (eventId !== null && this.isAuthenticated) {
      this.sendRaw({ type: 'join', room: `trackvote:${eventId}` });
    }
  }

  sendPlaybackSync(
    eventId: number,
    sync: Omit<VoteRoomPlaybackSync, 'sent_at_ms'>
  ): void {
    if (!this.isAuthenticated || this.activeEventId !== eventId) return;
    this.sendRaw({
      type: 'message',
      room: `trackvote:${eventId}`,
      data: { kind: 'playback', ...sync, sent_at_ms: Date.now() },
    });
  }

  dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.cleanupSocketOnly();
  }

  private handleMessage(msg: Record<string, unknown>): void {
    const type = msg.type;
    if (type === 'error' && msg.detail === 'invalid or expired token') {
      // Renewed before the next reconnect.
      void recoverMobileSession(this.sentToken);
      return;
    }
    if (type === 'authenticated') {
      this.isAuthenticated = true;
      this.reconnectAttempt = 0;
      this.startHeartbeat();
      if (this.activeEventId !== null) {
        this.sendRaw({
          type: 'join',
          room: `trackvote:${this.activeEventId}`,
        });
      }
      if (this.hasConnectedOnce) this.callbacks.onReconnected?.();
      this.hasConnectedOnce = true;
      return;
    }
    if (type === 'ping') {
      this.sendRaw({ type: 'heartbeat' });
      return;
    }
    const eventId = parseMobileVoteRoom(msg.room);
    if (eventId === null) return;

    if (type === 'trackvote.updated') {
      const version = typeof msg.version === 'number' ? msg.version : 0;
      const data = (msg.data as Record<string, unknown> | undefined) || {};
      const action = typeof data.action === 'string' ? data.action : 'updated';
      this.callbacks.onEventUpdated?.({ eventId, version, action });
      return;
    }
    if (type === 'access_revoked') {
      if (this.activeEventId === eventId) this.activeEventId = null;
      this.callbacks.onAccessRevoked?.(eventId);
      return;
    }
    if (type === 'message') {
      const sync = parseMobilePlaybackSync(msg.data);
      if (sync) this.callbacks.onPlaybackSync?.(eventId, sync);
    }
  }

  private sendRaw(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch {
        // Socket close handler will recover.
      }
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      this.sendRaw({ type: 'heartbeat' });
    }, WS_HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer) return;
    const delay =
      WS_RECONNECT_DELAYS_MS[
        Math.min(this.reconnectAttempt, WS_RECONNECT_DELAYS_MS.length - 1)
      ];
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private cleanupSocketOnly(): void {
    this.stopHeartbeat();
    this.isAuthenticated = false;
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      old.onopen = null;
      old.onmessage = null;
      old.onclose = null;
      old.onerror = null;
      try {
        old.close();
      } catch {
        // Ignore close error.
      }
    }
  }
}

// ============================================================================
// Live Connectivity Monitor (Detects Connection Down -> Full-App Offline Mode)
// ============================================================================

type MobileConnectivityListener = (isOffline: boolean) => void;

let currentMobileOfflineState = false;
const mobileConnectivityListeners = new Set<MobileConnectivityListener>();

export function isMobileCurrentlyOffline(): boolean {
  return currentMobileOfflineState;
}

export function reportMobileConnectionState(isOnline: boolean): void {
  const nextOffline = !isOnline;
  if (currentMobileOfflineState === nextOffline) return;
  currentMobileOfflineState = nextOffline;
  mobileConnectivityListeners.forEach((listener) => {
    try {
      listener(nextOffline);
    } catch {
      // Ignore subscriber error
    }
  });
}

export function subscribeMobileConnectivity(
  listener: MobileConnectivityListener
): () => void {
  mobileConnectivityListeners.add(listener);
  return () => {
    mobileConnectivityListeners.delete(listener);
  };
}

const OFFLINE_ERROR_PATTERNS = [
  'unknownhostexception',
  'unable to resolve host',
  'no address associated with hostname',
  'fetch failed',
  'network request failed',
  'failed to fetch',
  'networkerror',
  'econnrefused',
  'ehostunreach',
  'enetunreach',
  'etimedout',
  'sockettimeoutexception',
  'connectexception',
];

export function isMobileNetworkOfflineError(err: unknown): boolean {
  const msg = (
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'string'
        ? err
        : ''
  ).toLowerCase();
  return OFFLINE_ERROR_PATTERNS.some((pat) => msg.includes(pat));
}

// ============================================================================
// Session Renewal (access tokens last 30 minutes, refresh tokens 7 days)
// ============================================================================

type RenewalResult = MobileTokens | 'rejected' | 'unavailable';

const sessionExpiredListeners = new Set<() => void>();
const renewalsRunning = new Map<string, Promise<RenewalResult>>();

/** Called when the backend ended the session and the user must sign in again. */
export function subscribeMobileSessionExpired(listener: () => void): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

/** Shared per token: it works once, and sending it twice ends the session. */
function requestNewTokens(refreshToken: string): Promise<RenewalResult> {
  let renewal = renewalsRunning.get(refreshToken);
  if (!renewal) {
    renewal = sendRefreshToken(refreshToken).finally(() => {
      renewalsRunning.delete(refreshToken);
    });
    renewalsRunning.set(refreshToken, renewal);
  }
  return renewal;
}

async function sendRefreshToken(refreshToken: string): Promise<RenewalResult> {
  try {
    const headers = buildMobileHeaders();
    delete headers['Authorization'];
    // Never aborted: the backend may already have replaced the refresh token.
    const res = await fetch(`${getMobileApiBaseUrl()}/auth/mobile/refresh`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (res.status === 401) return 'rejected';
    const data = await res.json();
    return res.ok && isMobileTokens(data) ? data : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/**
 * Handles a session the backend refused. Returns the access token to retry with,
 * or null. Signs the user out only if the backend also refuses to renew it.
 */
async function recoverMobileSession(sentToken: string): Promise<string | null> {
  // Another request already renewed it.
  if (sentToken === replacedAccessToken) return mobileAccessToken;
  // An answer for a session we already left: signed out, or signed in again.
  if (sentToken !== mobileAccessToken) return null;

  const result = mobileRefreshToken
    ? await requestNewTokens(mobileRefreshToken)
    : 'rejected';

  // The answer may arrive after another request used it, or after signing out.
  if (sentToken === replacedAccessToken) return mobileAccessToken;
  if (sentToken !== mobileAccessToken || result === 'unavailable') return null;
  if (result === 'rejected') {
    clearMobileSession();
    sessionExpiredListeners.forEach((listener) => listener());
    return null;
  }
  replacedAccessToken = sentToken;
  await persistMobileTokens(result);
  return result.access_token;
}

/** The token of a request whose session was refused (not a wrong password). */
function refusedSessionToken(
  res: Response,
  headers: RequestInit['headers']
): string | null {
  if (res.status !== 401 || !res.headers.get('WWW-Authenticate')) return null;
  const sent = (headers as Record<string, string> | undefined)?.Authorization;
  return sent?.startsWith('Bearer ') ? sent.slice('Bearer '.length) : null;
}

/**
 * Backend-aware fetch wrapper: treats DNS/host/tunnel resolution errors
 * (such as `UnknownHostException` on dead `.trycloudflare.com` URLs),
 * connection refusals, network drops, and Cloudflare tunnel 530/502/504 responses
 * as Offline Mode so the entire app switches immediately to OfflineScreen.
 * An expired session is renewed, and the request sent again once.
 */
export async function mobileFetch(
  url: string,
  init?: RequestInit
): Promise<Response> {
  const res = await reachableFetch(url, init);
  const refused = refusedSessionToken(res, init?.headers);
  const newToken = refused && (await recoverMobileSession(refused));
  if (!newToken) return res;
  return reachableFetch(url, {
    ...init,
    headers: { ...init?.headers, Authorization: `Bearer ${newToken}` },
  });
}

async function reachableFetch(url: string, init?: RequestInit): Promise<Response> {
  await mobileDeviceIdReady;
  if (init?.headers && 'X-Device' in init.headers) {
    // The headers may have been built before the saved ID was loaded.
    init = { ...init, headers: { ...init.headers, 'X-Device': mobileDeviceId } };
  }
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (err) {
    reportMobileConnectionState(false);
    throw err;
  }

  if (
    res.status === 530 ||
    res.status === 502 ||
    res.status === 503 ||
    res.status === 504
  ) {
    reportMobileConnectionState(false);
    throw new Error(`Backend server unreachable (HTTP ${res.status})`);
  }

  reportMobileConnectionState(true);
  return res;
}

/**
 * Actively probes backend reachability (`GET /users/me`) with a short timeout.
 * If the backend host cannot be resolved (e.g. `UnknownHostException` on an expired
 * `trycloudflare.com` tunnel) or is unreachable, declares the app offline (`false`).
 */
export async function probeMobileConnection(): Promise<boolean> {
  if (
    Platform.OS === 'web' &&
    typeof navigator !== 'undefined' &&
    navigator.onLine === false
  ) {
    reportMobileConnectionState(false);
    return false;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);
  try {
    const headers = buildMobileHeaders();
    const apiRes = await fetch(`${getMobileApiBaseUrl()}/users/me`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    if (
      apiRes.status === 530 ||
      apiRes.status === 502 ||
      apiRes.status === 503 ||
      apiRes.status === 504
    ) {
      reportMobileConnectionState(false);
      return false;
    }
    if (apiRes.status >= 200) {
      reportMobileConnectionState(true);
      // Also notices an expired session while the user is idle.
      const refused = refusedSessionToken(apiRes, headers);
      if (refused) void recoverMobileSession(refused);
      return true;
    }
  } catch {
    reportMobileConnectionState(false);
    return false;
  } finally {
    clearTimeout(timeoutId);
  }

  reportMobileConnectionState(false);
  return false;
}

// ============================================================================
// Offline Mode: On-Device Surah Downloads & 3-Surah Free / Unlimited Pro Quota
// ============================================================================

export const FREE_OFFLINE_SURAH_LIMIT = 3;

export type MobileOfflinePlan = 'free' | 'pro';

export interface MobileOfflineDownload {
  key: string; // "<reciterCatalogId>-<riwayah>-<surahNumber>"
  surahNumber: number;
  surahNameEn: string;
  surahNameAr: string;
  reciterCatalogId: string;
  reciterMp3Id: number;
  moshafId: number;
  reciterNameEn: string;
  reciterNameAr: string;
  riwayah: 'hafs' | 'warsh';
  fileName: string;
  localUri: string;
  remoteAudioUrl: string;
  sizeBytes: number;
  downloadedAt: number;
}

export class OfflineDownloadLimitError extends Error {
  limit: number;
  constructor(limit: number = FREE_OFFLINE_SURAH_LIMIT) {
    super(
      `Free accounts can download up to ${limit} Surahs for offline listening. Upgrade to Pro for unlimited offline downloads.`
    );
    this.name = 'OfflineDownloadLimitError';
    this.limit = limit;
  }
}

const ALLOWED_OFFLINE_AUDIO_HOSTS = [
  '.mp3quran.net',
  'mp3quran.net',
] as const;

function isAllowedOfflineAudioUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('https://')) return false;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    return ALLOWED_OFFLINE_AUDIO_HOSTS.some((allowed) =>
      allowed.startsWith('.')
        ? host.endsWith(allowed)
        : host === allowed
    );
  } catch {
    return false;
  }
}

function sanitizeOfflineSegment(raw: string): string {
  return String(raw).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'reciter';
}

export function buildMobileOfflineDownloadKey(
  reciterCatalogId: string,
  riwayah: 'hafs' | 'warsh',
  surahNumber: number
): string {
  const cleanRec = sanitizeOfflineSegment(reciterCatalogId);
  const cleanRiw = riwayah === 'warsh' ? 'warsh' : 'hafs';
  const cleanSurah = Math.min(114, Math.max(1, Math.floor(surahNumber)));
  return `${cleanRec}-${cleanRiw}-${cleanSurah}`;
}

function getOfflinePlanSecureKey(userId: string): string {
  return `quran_room_plan_${sanitizeStorageUserId(userId)}`;
}

function getPremiumSubscriptionSecureKey(userId: string): string {
  return `quran_room_premium_sub_${sanitizeStorageUserId(userId)}`;
}

function getBackendDownloadCountSecureKey(userId: string): string {
  return `quran_room_dl_count_${sanitizeStorageUserId(userId)}`;
}

export type PremiumPlanTierId = 'monthly' | 'yearly' | 'lifetime';

export interface MobilePremiumPlanOption {
  id: PremiumPlanTierId;
  titleEn: string;
  titleAr: string;
  priceEn: string;
  priceAr: string;
  periodEn: string;
  periodAr: string;
  badgeEn: string | null;
  badgeAr: string | null;
  descriptionEn: string;
  descriptionAr: string;
  durationDays: number | null;
}

export interface MobilePremiumSubscription {
  status: 'free' | 'active';
  planId: PremiumPlanTierId | null;
  activatedAt: number | null;
  renewsAt: number | null;
  referenceCode: string | null;
  source: 'free' | 'mock_activation' | 'backend';
}

export const MOCK_PREMIUM_PLANS: readonly MobilePremiumPlanOption[] = [
  {
    id: 'monthly',
    titleEn: 'Monthly Premium',
    titleAr: 'اشتراك شهري مرن',
    priceEn: '$0.99',
    priceAr: '0.99$',
    periodEn: '/ month',
    periodAr: '/ شهرياً',
    badgeEn: null,
    badgeAr: null,
    descriptionEn: 'Unlimited offline Quran recitations, flexible monthly renewal.',
    descriptionAr: 'تحميل غير محدود للتلاوات بدون إنترنت مع تجديد شهري مرن.',
    durationDays: 30,
  },
  {
    id: 'yearly',
    titleEn: 'Annual Premium',
    titleAr: 'اشتراك سنوي (الأوفر)',
    priceEn: '$1.75',
    priceAr: '1.75$',
    periodEn: '/ year',
    periodAr: '/ سنوياً',
    badgeEn: 'BEST VALUE • SAVE 37%',
    badgeAr: 'الأفضل قيمة • وفّر ٣٧٪',
    descriptionEn: 'Full year of unlimited downloads across all reciters & Riwayat.',
    descriptionAr: 'عام كامل من التحميل غير المحدود لجميع القراء والروايات.',
    durationDays: 365,
  },
  {
    id: 'lifetime',
    titleEn: 'Lifetime Supporter',
    titleAr: 'عضوية مدى الحياة',
    priceEn: '$2.65',
    priceAr: '2.65$',
    periodEn: 'one-time',
    periodAr: 'دفعة واحدة',
    badgeEn: 'LIFETIME ACCESS',
    badgeAr: 'وصول دائم',
    descriptionEn: 'Permanent unlimited offline downloads with no recurring renewals.',
    descriptionAr: 'وصول دائم لتحميل جميع السور بدون إنترنت وبدون أي تجديد.',
    durationDays: null,
  },
] as const;

export const FREE_SUBSCRIPTION_STATE: MobilePremiumSubscription = {
  status: 'free',
  planId: null,
  activatedAt: null,
  renewsAt: null,
  referenceCode: null,
  source: 'free',
};

function isValidPremiumPlanTierId(val: unknown): val is PremiumPlanTierId {
  return val === 'monthly' || val === 'yearly' || val === 'lifetime';
}

export function getPremiumPlanOptionById(
  planId: PremiumPlanTierId | null | undefined
): MobilePremiumPlanOption | null {
  if (!planId) return null;
  return MOCK_PREMIUM_PLANS.find((p) => p.id === planId) || null;
}

function generateMockReferenceCode(planId: PremiumPlanTierId): string {
  const prefix =
    planId === 'lifetime' ? 'LFT' : planId === 'yearly' ? 'YRL' : 'MTH';
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `QR-${prefix}-${suffix}`;
}

type MobilePremiumListener = (
  userId: string,
  subscription: MobilePremiumSubscription
) => void;

const mobilePremiumListeners = new Set<MobilePremiumListener>();

export function subscribeMobilePremiumChanges(
  listener: MobilePremiumListener
): () => void {
  mobilePremiumListeners.add(listener);
  return () => {
    mobilePremiumListeners.delete(listener);
  };
}

function notifyMobilePremiumListeners(
  userId: string,
  subscription: MobilePremiumSubscription
): void {
  for (const listener of mobilePremiumListeners) {
    try {
      listener(userId, subscription);
    } catch {
      // Ignore subscriber error
    }
  }
}

let inMemoryOfflinePlan: MobileOfflinePlan = 'free';
let inMemoryPremiumSubscription: MobilePremiumSubscription =
  FREE_SUBSCRIPTION_STATE;
let inMemoryBackendDownloadCount = 0;
let inMemoryOfflineDownloads: MobileOfflineDownload[] = [];

type MobileDownloadCountListener = (userId: string, count: number) => void;
const mobileDownloadCountListeners = new Set<MobileDownloadCountListener>();

export function subscribeMobileDownloadCountChanges(
  listener: MobileDownloadCountListener
): () => void {
  mobileDownloadCountListeners.add(listener);
  return () => {
    mobileDownloadCountListeners.delete(listener);
  };
}

function notifyMobileDownloadCountListeners(userId: string, count: number): void {
  for (const listener of mobileDownloadCountListeners) {
    try {
      listener(userId, count);
    } catch {
      // Ignore subscriber error
    }
  }
}

export async function loadMobileBackendDownloadCount(
  userId: string,
  initialFromUser?: number
): Promise<number> {
  const safeInitial =
    typeof initialFromUser === 'number' &&
    Number.isInteger(initialFromUser) &&
    initialFromUser >= 0
      ? initialFromUser
      : 0;

  if (Platform.OS === 'web') {
    inMemoryBackendDownloadCount = Math.max(
      inMemoryBackendDownloadCount,
      safeInitial
    );
    return inMemoryBackendDownloadCount;
  }

  try {
    const raw = await SecureStore.getItemAsync(
      getBackendDownloadCountSecureKey(userId)
    );
    const parsed = raw !== null ? Number(raw) : 0;
    const storedCount =
      Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
    const best = Math.max(storedCount, safeInitial);
    if (best !== storedCount) {
      await SecureStore.setItemAsync(
        getBackendDownloadCountSecureKey(userId),
        String(best)
      );
    }
    return best;
  } catch {
    return safeInitial;
  }
}

export async function saveMobileBackendDownloadCount(
  userId: string,
  count: number
): Promise<void> {
  const safeCount =
    Number.isInteger(count) && count >= 0 ? count : 0;
  if (Platform.OS === 'web') {
    inMemoryBackendDownloadCount = safeCount;
    notifyMobileDownloadCountListeners(userId, safeCount);
    return;
  }
  try {
    await SecureStore.setItemAsync(
      getBackendDownloadCountSecureKey(userId),
      String(safeCount)
    );
  } catch {
    // Ignore keystore write error
  }
  notifyMobileDownloadCountListeners(userId, safeCount);
}

/**
 * Calls FastAPI's `POST /api/v1/users/me/downloads` to consume a download slot
 * and retrieve `{ download_count, remaining }` (`remaining === null` when `is_pro` is true).
 */
export async function consumeMobileDownloadSlot(
  userId: string
): Promise<
  | { status: 'allowed'; data: ApiDownloadResponse }
  | { status: 'limit_reached' }
  | { status: 'skipped_offline_or_unauth' }
> {
  if (!mobileAccessToken || isMobileCurrentlyOffline()) {
    return { status: 'skipped_offline_or_unauth' };
  }
  const platform = Platform.OS === 'ios' ? 'ios' : 'android';
  try {
    const res = await mobileFetch(`${getMobileApiBaseUrl()}/users/me/downloads`, {
      method: 'POST',
      headers: buildMobileHeaders(platform),
    });

    if (res.status === 403) {
      await saveMobileBackendDownloadCount(userId, FREE_OFFLINE_SURAH_LIMIT);
      return { status: 'limit_reached' };
    }
    if (!res.ok) {
      return { status: 'skipped_offline_or_unauth' };
    }

    const body = (await res.json().catch(() => null)) as {
      download_count?: unknown;
      remaining?: unknown;
    } | null;
    const downloadCount =
      typeof body?.download_count === 'number' &&
      Number.isInteger(body.download_count) &&
      body.download_count >= 0
        ? body.download_count
        : 0;
    const remaining =
      body?.remaining === null
        ? null
        : typeof body?.remaining === 'number' && Number.isFinite(body.remaining)
          ? Math.max(0, Math.floor(body.remaining))
          : null;

    await saveMobileBackendDownloadCount(userId, downloadCount);
    return {
      status: 'allowed',
      data: { download_count: downloadCount, remaining },
    };
  } catch {
    return { status: 'skipped_offline_or_unauth' };
  }
}

export async function loadMobilePremiumSubscription(
  userId: string,
  backendIsPro?: boolean
): Promise<MobilePremiumSubscription> {
  if (backendIsPro || readMobileJwtPlanClaim() === 'premium') {
    return {
      status: 'active',
      planId: 'yearly',
      activatedAt: null,
      renewsAt: null,
      referenceCode: 'QR-BACKEND-PRO',
      source: 'backend',
    };
  }

  if (Platform.OS === 'web') {
    if (
      inMemoryPremiumSubscription.status === 'active' &&
      inMemoryPremiumSubscription.renewsAt !== null &&
      inMemoryPremiumSubscription.renewsAt <= Date.now()
    ) {
      inMemoryPremiumSubscription = FREE_SUBSCRIPTION_STATE;
      inMemoryOfflinePlan = 'free';
    }
    return inMemoryPremiumSubscription;
  }

  try {
    const rawSub = await SecureStore.getItemAsync(
      getPremiumSubscriptionSecureKey(userId)
    );
    if (rawSub) {
      const parsed = JSON.parse(rawSub) as Partial<MobilePremiumSubscription> | null;
      if (
        parsed &&
        parsed.status === 'active' &&
        isValidPremiumPlanTierId(parsed.planId)
      ) {
        const renewsAt =
          typeof parsed.renewsAt === 'number' && Number.isFinite(parsed.renewsAt)
            ? parsed.renewsAt
            : null;
        if (renewsAt !== null && renewsAt <= Date.now()) {
          await SecureStore.deleteItemAsync(
            getPremiumSubscriptionSecureKey(userId)
          );
          await SecureStore.setItemAsync(getOfflinePlanSecureKey(userId), 'free');
          return FREE_SUBSCRIPTION_STATE;
        }
        return {
          status: 'active',
          planId: parsed.planId,
          activatedAt:
            typeof parsed.activatedAt === 'number' &&
            Number.isFinite(parsed.activatedAt)
              ? parsed.activatedAt
              : Date.now(),
          renewsAt,
          referenceCode:
            typeof parsed.referenceCode === 'string' && parsed.referenceCode
              ? parsed.referenceCode
              : generateMockReferenceCode(parsed.planId),
          source: 'mock_activation',
        };
      }
      if (parsed && parsed.status === 'free') {
        return FREE_SUBSCRIPTION_STATE;
      }
    }

    // Upgrade legacy `'pro'` flag if previously stored
    const legacyPlan = await SecureStore.getItemAsync(
      getOfflinePlanSecureKey(userId)
    );
    if (legacyPlan === 'pro') {
      const upgraded = await activateMobilePremiumMock(userId, 'yearly');
      return upgraded;
    }
  } catch {
    // Fail closed to free plan on corrupted storage
  }

  return FREE_SUBSCRIPTION_STATE;
}

export async function isMobileUserPremium(
  userId: string,
  backendIsPro?: boolean
): Promise<boolean> {
  const sub = await loadMobilePremiumSubscription(userId, backendIsPro);
  return sub.status === 'active';
}

export async function activateMobilePremiumMock(
  userId: string,
  planId: PremiumPlanTierId
): Promise<MobilePremiumSubscription> {
  const safePlanId: PremiumPlanTierId = isValidPremiumPlanTierId(planId)
    ? planId
    : 'yearly';
  trackMobileAction('premium.activate', safePlanId);
  const planOption =
    getPremiumPlanOptionById(safePlanId) || MOCK_PREMIUM_PLANS[1];
  const now = Date.now();
  const renewsAt =
    planOption.durationDays !== null
      ? now + planOption.durationDays * 24 * 60 * 60 * 1000
      : null;

  const nextSub: MobilePremiumSubscription = {
    status: 'active',
    planId: safePlanId,
    activatedAt: now,
    renewsAt,
    referenceCode: generateMockReferenceCode(safePlanId),
    source: 'mock_activation',
  };

  if (Platform.OS === 'web') {
    inMemoryPremiumSubscription = nextSub;
    inMemoryOfflinePlan = 'pro';
    notifyMobilePremiumListeners(userId, nextSub);
    return nextSub;
  }

  try {
    await SecureStore.setItemAsync(
      getPremiumSubscriptionSecureKey(userId),
      JSON.stringify(nextSub)
    );
    await SecureStore.setItemAsync(getOfflinePlanSecureKey(userId), 'pro');
  } catch {
    // Ignore keystore write error
  }

  notifyMobilePremiumListeners(userId, nextSub);
  return nextSub;
}

export async function cancelMobilePremiumMock(
  userId: string
): Promise<MobilePremiumSubscription> {
  trackMobileAction('premium.cancel');
  const freeSub: MobilePremiumSubscription = { ...FREE_SUBSCRIPTION_STATE };

  if (Platform.OS === 'web') {
    inMemoryPremiumSubscription = freeSub;
    inMemoryOfflinePlan = 'free';
    notifyMobilePremiumListeners(userId, freeSub);
    return freeSub;
  }

  try {
    await SecureStore.setItemAsync(
      getPremiumSubscriptionSecureKey(userId),
      JSON.stringify(freeSub)
    );
    await SecureStore.setItemAsync(getOfflinePlanSecureKey(userId), 'free');
  } catch {
    // Ignore keystore write error
  }

  notifyMobilePremiumListeners(userId, freeSub);
  return freeSub;
}

export async function loadMobileUserPlan(
  userId: string,
  backendIsPro?: boolean
): Promise<MobileOfflinePlan> {
  const premium = await isMobileUserPremium(userId, backendIsPro);
  return premium ? 'pro' : 'free';
}

export async function saveMobileUserPlan(
  userId: string,
  plan: MobileOfflinePlan
): Promise<void> {
  if (plan === 'pro') {
    await activateMobilePremiumMock(userId, 'yearly');
  } else {
    await cancelMobilePremiumMock(userId);
  }
}

function getOfflineUserDirectory(userId: string): Directory {
  const safeId = sanitizeStorageUserId(userId);
  return new Directory(Paths.document, `offline_surahs_${safeId}`);
}

function ensureOfflineUserDirectory(userId: string): Directory {
  const dir = getOfflineUserDirectory(userId);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function getOfflineManifestFile(userId: string): File {
  const safeId = sanitizeStorageUserId(userId);
  return new File(Paths.document, `offline_surahs_${safeId}_manifest.json`);
}

function isFileInsideUserOfflineDir(fileUri: string, dir: Directory): boolean {
  const baseUri = dir.uri.endsWith('/') ? dir.uri : `${dir.uri}/`;
  return (
    fileUri.startsWith(baseUri) &&
    !fileUri.includes('..') &&
    fileUri.endsWith('.mp3')
  );
}

export async function loadMobileOfflineDownloads(
  userId: string
): Promise<MobileOfflineDownload[]> {
  if (Platform.OS === 'web') return inMemoryOfflineDownloads;
  try {
    const manifestFile = getOfflineManifestFile(userId);
    if (!manifestFile.exists) return [];
    const raw = await manifestFile.text();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    const userDir = getOfflineUserDirectory(userId);
    const validItems: MobileOfflineDownload[] = [];
    let prunedAny = false;

    for (const item of parsed) {
      if (
        !item ||
        typeof item !== 'object' ||
        typeof (item as MobileOfflineDownload).key !== 'string' ||
        typeof (item as MobileOfflineDownload).surahNumber !== 'number' ||
        (item as MobileOfflineDownload).surahNumber < 1 ||
        (item as MobileOfflineDownload).surahNumber > 114 ||
        typeof (item as MobileOfflineDownload).fileName !== 'string' ||
        !/^[a-zA-Z0-9_-]{3,72}\.mp3$/.test(
          (item as MobileOfflineDownload).fileName
        ) ||
        ((item as MobileOfflineDownload).riwayah !== 'hafs' &&
          (item as MobileOfflineDownload).riwayah !== 'warsh')
      ) {
        prunedAny = true;
        continue;
      }

      const typed = item as MobileOfflineDownload;
      const expectedFile = new File(userDir, typed.fileName);
      if (
        !isFileInsideUserOfflineDir(expectedFile.uri, userDir) ||
        !expectedFile.exists ||
        expectedFile.size <= 0
      ) {
        prunedAny = true;
        continue;
      }

      validItems.push({
        ...typed,
        localUri: expectedFile.uri,
        sizeBytes: expectedFile.size || typed.sizeBytes || 0,
      });
    }

    if (prunedAny) {
      await manifestFile.write(JSON.stringify(validItems)).catch(() => {
        // Ignore manifest sync write error
      });
    }

    return validItems;
  } catch {
    return [];
  }
}

async function persistMobileOfflineManifest(
  userId: string,
  items: MobileOfflineDownload[]
): Promise<void> {
  if (Platform.OS === 'web') {
    inMemoryOfflineDownloads = items;
    return;
  }
  const manifestFile = getOfflineManifestFile(userId);
  await manifestFile.write(JSON.stringify(items));
}

export async function downloadMobileSurahOffline(params: {
  userId: string;
  isPro: boolean;
  surahNumber: number;
  surahNameEn: string;
  surahNameAr: string;
  reciterCatalogId: string;
  reciterMp3Id: number;
  moshafId: number;
  reciterNameEn: string;
  reciterNameAr: string;
  riwayah: 'hafs' | 'warsh';
  remoteAudioUrl: string;
}): Promise<{
  item: MobileOfflineDownload;
  allDownloads: MobileOfflineDownload[];
}> {
  const {
    userId,
    isPro,
    surahNumber,
    surahNameEn,
    surahNameAr,
    reciterCatalogId,
    reciterMp3Id,
    moshafId,
    reciterNameEn,
    reciterNameAr,
    riwayah,
    remoteAudioUrl,
  } = params;

  if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) {
    throw new Error('Invalid Surah number.');
  }
  if (!isAllowedOfflineAudioUrl(remoteAudioUrl)) {
    throw new Error('Invalid or untrusted audio download URL.');
  }

  const key = buildMobileOfflineDownloadKey(
    reciterCatalogId,
    riwayah,
    surahNumber
  );
  const existing = await loadMobileOfflineDownloads(userId);
  const alreadyDownloaded = existing.find((d) => d.key === key);
  if (alreadyDownloaded) {
    return { item: alreadyDownloaded, allDownloads: existing };
  }

  // Check active Premium status (backend `is_pro` / JWT `plan === "premium"` / mock subscription)
  const subscription = await loadMobilePremiumSubscription(userId, isPro);
  const verifiedPremium = Boolean(isPro) || subscription.status === 'active';
  const backendUsedCount = await loadMobileBackendDownloadCount(userId);
  const effectiveUsedCount = Math.max(existing.length, backendUsedCount);

  if (!verifiedPremium && effectiveUsedCount >= FREE_OFFLINE_SURAH_LIMIT) {
    throw new OfflineDownloadLimitError(FREE_OFFLINE_SURAH_LIMIT);
  }

  // Register download slot with FastAPI `POST /api/v1/users/me/downloads`
  const slotResult = await consumeMobileDownloadSlot(userId);
  if (slotResult.status === 'limit_reached' && !verifiedPremium) {
    throw new OfflineDownloadLimitError(FREE_OFFLINE_SURAH_LIMIT);
  }

  const paddedSurah = String(surahNumber).padStart(3, '0');
  const safeRecId = sanitizeOfflineSegment(reciterCatalogId);
  const safeRiwayah = riwayah === 'warsh' ? 'warsh' : 'hafs';
  const fileName = `${safeRecId}_${safeRiwayah}_${paddedSurah}.mp3`;

  if (Platform.OS === 'web') {
    const webItem: MobileOfflineDownload = {
      key,
      surahNumber,
      surahNameEn,
      surahNameAr,
      reciterCatalogId: safeRecId,
      reciterMp3Id,
      moshafId,
      reciterNameEn,
      reciterNameAr,
      riwayah: safeRiwayah,
      fileName,
      localUri: remoteAudioUrl,
      remoteAudioUrl,
      sizeBytes: 0,
      downloadedAt: Date.now(),
    };
    const next = [webItem, ...existing];
    inMemoryOfflineDownloads = next;
    return { item: webItem, allDownloads: next };
  }

  const userDir = ensureOfflineUserDirectory(userId);
  const destFile = new File(userDir, fileName);
  if (!isFileInsideUserOfflineDir(destFile.uri, userDir)) {
    throw new Error('Invalid destination path.');
  }

  try {
    await File.downloadFileAsync(remoteAudioUrl, destFile, {
      idempotent: true,
    });
    } catch (err) {
      // Clean up partial file on Android if download aborted mid-stream
      try {
        if (destFile.exists) {
          destFile.delete();
        }
      } catch {
        // Ignore partial file delete error
      }
      if (isMobileNetworkOfflineError(err)) {
        reportMobileConnectionState(false);
      }
      throw err instanceof Error
        ? err
        : new Error('Failed to download Surah audio for offline listening.');
    }

  if (!destFile.exists || destFile.size <= 0) {
    try {
      if (destFile.exists) destFile.delete();
    } catch {
      // Ignore cleanup error
    }
    throw new Error('Downloaded audio file was empty.');
  }

  const newEntry: MobileOfflineDownload = {
    key,
    surahNumber,
    surahNameEn,
    surahNameAr,
    reciterCatalogId: safeRecId,
    reciterMp3Id,
    moshafId,
    reciterNameEn,
    reciterNameAr,
    riwayah: safeRiwayah,
    fileName,
    localUri: destFile.uri,
    remoteAudioUrl,
    sizeBytes: destFile.size,
    downloadedAt: Date.now(),
  };

  const updated = [newEntry, ...existing.filter((d) => d.key !== key)];
  await persistMobileOfflineManifest(userId, updated);
  return { item: newEntry, allDownloads: updated };
}

export async function removeMobileOfflineDownload(
  userId: string,
  key: string
): Promise<MobileOfflineDownload[]> {
  trackMobileAction('download.remove', key);
  const existing = await loadMobileOfflineDownloads(userId);
  const target = existing.find((d) => d.key === key);

  if (Platform.OS !== 'web' && target) {
    try {
      const userDir = getOfflineUserDirectory(userId);
      const targetFile = new File(userDir, target.fileName);
      if (
        isFileInsideUserOfflineDir(targetFile.uri, userDir) &&
        targetFile.exists
      ) {
        targetFile.delete();
      }
    } catch {
      // Ignore file removal error
    }
  }

  const remaining = existing.filter((d) => d.key !== key);
  await persistMobileOfflineManifest(userId, remaining);
  return remaining;
}

// ============================================================================
// Action Log: actions that never call the API are reported to `/logs/actions`
// ============================================================================

interface PendingMobileAction {
  userId: number;
  name: string;
  occurred_at: string;
  target?: string;
}

const ACTION_FLUSH_DELAY_MS = 5_000;
const MAX_ACTIONS_PER_REQUEST = 100;
const MAX_PENDING_ACTIONS = 1_000;

let pendingActions: PendingMobileAction[] = [];
let pendingActionsLoaded: Promise<void> | null = null;
let actionFlushTimer: ReturnType<typeof setTimeout> | null = null;
let actionFlushRunning: Promise<void> | null = null;

function getPendingActionsFile(): File {
  return new File(Paths.document, 'pending_actions.json');
}

function loadPendingActions(): Promise<void> {
  pendingActionsLoaded ??= (async () => {
    if (Platform.OS === 'web') return;
    try {
      const file = getPendingActionsFile();
      if (!file.exists) return;
      const saved = JSON.parse(await file.text()) as unknown;
      if (Array.isArray(saved)) {
        pendingActions = [...(saved as PendingMobileAction[]), ...pendingActions];
      }
    } catch {
      // A damaged file must not stop new actions from being logged
    }
  })();
  return pendingActionsLoaded;
}

async function savePendingActions(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await getPendingActionsFile().write(JSON.stringify(pendingActions));
  } catch {
    // Still in memory for this launch
  }
}

/** Queues a local action. Never throws or waits: logging must not slow the app. */
export function trackMobileAction(name: string, target?: string): void {
  const occurredAt = new Date().toISOString();
  void (async () => {
    // Offline there is no session, so use the last user known on this device.
    const userId = mobileActionUserId ?? (await readLastKnownOfflineUser())?.id;
    if (!userId) return;
    await loadPendingActions();
    pendingActions.push({
      userId,
      name,
      occurred_at: occurredAt,
      ...(target ? { target: target.slice(0, 100) } : {}),
    });
    pendingActions = pendingActions.slice(-MAX_PENDING_ACTIONS);
    await savePendingActions();
    scheduleActionFlush();
  })();
}

function scheduleActionFlush(): void {
  if (actionFlushTimer) return;
  actionFlushTimer = setTimeout(() => {
    actionFlushTimer = null;
    if (mobileAccessToken) void flushMobileActions(buildMobileHeaders());
  }, ACTION_FLUSH_DELAY_MS);
}

/** Sends the current user's queued actions; anything not accepted stays queued. */
function flushMobileActions(headers: Record<string, string>): Promise<void> {
  const userId = mobileActionUserId;
  actionFlushRunning ??= sendPendingActions(userId, headers).finally(() => {
    actionFlushRunning = null;
  });
  return actionFlushRunning;
}

async function sendPendingActions(
  userId: number | null,
  headers: Record<string, string>
): Promise<void> {
  await loadPendingActions();
  while (true) {
    // Only this user's: the backend logs them under the account of the token.
    const batch = pendingActions
      .filter((action) => action.userId === userId)
      .slice(0, MAX_ACTIONS_PER_REQUEST);
    if (batch.length === 0) return;
    try {
      const res = await mobileFetch(`${getMobileApiBaseUrl()}/logs/actions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          actions: batch.map(({ userId: _owner, ...action }) => action),
        }),
      });
      // 422: the server will never accept this batch, so don't retry it forever.
      if (!res.ok && res.status !== 422) return;
    } catch {
      return;
    }
    pendingActions = pendingActions.filter((action) => !batch.includes(action));
    await savePendingActions();
  }
}

// Back online: send what was queued while offline.
subscribeMobileConnectivity((isOffline) => {
  if (!isOffline) scheduleActionFlush();
});
