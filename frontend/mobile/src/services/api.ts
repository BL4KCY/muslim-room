/**
 * Mobile API Client & Session Guard (React Native)
 *
 * Security Compliance:
 * - Never writes JWTs to unencrypted AsyncStorage.
 * - Persists encrypted access token in OS Keychain / Keystore via expo-secure-store and caches it in memory.
 * - Automatically attaches Roadmap Step 0 headers:
 *   X-Platform, X-Device, X-App-Version, X-Request-Id
 * - Masks PII before displaying user emails.
 */

import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const SECURE_STORE_TOKEN_KEY = 'quran_room_access_token';

let mobileAccessToken: string | null = null;
let mobileServerUrl = 'https://api.quranroom.local/v1';

const MOBILE_DEVICE_UUID = 'rn-mobile-device-7a24f1';
const MOBILE_APP_VERSION = '1.0.0';

export function getMobileServerUrl(): string {
  return mobileServerUrl;
}

export function setMobileServerUrl(rawUrl: string): {
  valid: boolean;
  error?: string;
  sanitizedUrl?: string;
} {
  const trimmed = rawUrl.trim();
  const isHttps = trimmed.startsWith('https://');
  const isLocal =
    trimmed.startsWith('http://127.0.0.1') ||
    trimmed.startsWith('http://localhost') ||
    trimmed.startsWith('http://10.0.2.2');

  if (!isHttps && !isLocal) {
    return {
      valid: false,
      error: 'Remote backend URLs must use HTTPS (or 127.0.0.1 / 10.0.2.2 for local emulator).',
    };
  }
  mobileServerUrl = trimmed.replace(/\/$/, '');
  return { valid: true, sanitizedUrl: mobileServerUrl };
}

export function setMobileAuthToken(token: string | null): void {
  mobileAccessToken = token;
}

export async function persistMobileAuthToken(token: string | null): Promise<void> {
  mobileAccessToken = token;
  if (Platform.OS === 'web') return;
  try {
    if (token) {
      await SecureStore.setItemAsync(SECURE_STORE_TOKEN_KEY, token);
    } else {
      await SecureStore.deleteItemAsync(SECURE_STORE_TOKEN_KEY);
    }
  } catch {
    // Keep in-memory state if hardware keystore is unavailable
  }
}

export function getMobileAuthToken(): string | null {
  return mobileAccessToken;
}

export function clearMobileSession(): void {
  mobileAccessToken = null;
  if (Platform.OS !== 'web') {
    void SecureStore.deleteItemAsync(SECURE_STORE_TOKEN_KEY).catch(() => {
      // Ignore deletion failure when key does not exist
    });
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

export function buildMobileHeaders(platform: 'ios' | 'android' = 'android'): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Platform': platform,
    'X-Device': MOBILE_DEVICE_UUID,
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

  const tokenRes = await fetch(`${apiBaseUrl}/auth/token`, {
    method: 'POST',
    headers: {
      ...buildMobileHeaders(platform),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formBody.toString(),
  });
  const tokenData = await tokenRes.json().catch(() => null);
  if (!tokenRes.ok || typeof tokenData?.access_token !== 'string') {
    throw new Error(
      extractMobileApiError(tokenData, `Login failed (HTTP ${tokenRes.status})`)
    );
  }

  setMobileAuthToken(tokenData.access_token);

  const meRes = await fetch(`${apiBaseUrl}/users/me`, {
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

  await persistMobileAuthToken(tokenData.access_token);
  return currentUser as MobileCurrentUser;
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
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';
    const meRes = await fetch(`${getMobileApiBaseUrl()}/users/me`, {
      method: 'GET',
      headers: buildMobileHeaders(platform),
    });

    if (meRes.status === 401 || meRes.status === 403) {
      await persistMobileAuthToken(null);
      return null;
    }

    const currentUser = await meRes.json().catch(() => null);
    if (!meRes.ok || !currentUser) {
      setMobileAuthToken(null);
      return null;
    }

    return currentUser as MobileCurrentUser;
  } catch {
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
  const res = await fetch(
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

  const res = await fetch(`${getMobileApiBaseUrl()}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401) {
      clearMobileSession();
    }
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
      this.sendRaw({ type: 'auth', token: currentToken });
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
