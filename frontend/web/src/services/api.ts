/**
 * Secure API Client & Session Helper for Quran Room (Web)
 *
 * Security Compliance:
 * 1. Never stores sensitive auth tokens in localStorage or sessionStorage (prevents XSS token theft).
 * 2. Holds short-lived access token in closure memory ONLY and relies on HttpOnly, Secure, SameSite=Lax/Strict cookies.
 * 3. Attaches mandatory roadmap headers on every request:
 *    X-Platform, X-Device, X-App-Version, X-Request-Id.
 * 4. Masks PII (email addresses) before rendering in UI labels.
 */

let inMemoryAccessToken: string | null = null;
let inMemoryCsrfToken: string | null = null;
let configuredServerUrl = 'https://api.quranroom.local/v1';

const SESSION_DEVICE_ID = 'web-client-session-uuid-9f81c2';
const APP_VERSION = '1.0.0';

export function getServerUrl(): string {
  return configuredServerUrl;
}

export function setServerUrl(rawUrl: string): { valid: boolean; error?: string; sanitizedUrl?: string } {
  const trimmed = rawUrl.trim();
  try {
    const parsed = new URL(trimmed);
    const isLocalhost =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !isLocalhost) {
      return {
        valid: false,
        error: 'Remote API servers must use HTTPS for encrypted communication.',
      };
    }
    configuredServerUrl = parsed.origin + parsed.pathname.replace(/\/$/, '');
    return { valid: true, sanitizedUrl: configuredServerUrl };
  } catch {
    return {
      valid: false,
      error: 'Please enter a valid URL (e.g., https://api.quranroom.org or http://127.0.0.1:3000).',
    };
  }
}

export function setInMemoryToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getInMemoryToken(): string | null {
  return inMemoryAccessToken;
}

export function clearSecureSession(): void {
  inMemoryAccessToken = null;
}

interface SessionRoutePayload {
  authenticated?: boolean;
  token?: string;
  user?: WebCurrentUser;
  csrfToken?: string;
}

async function ensureWebCsrfToken(): Promise<string | null> {
  if (inMemoryCsrfToken) return inMemoryCsrfToken;
  try {
    const res = await fetch('/api/session', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => null)) as SessionRoutePayload | null;
    if (typeof data?.csrfToken === 'string' && data.csrfToken.length > 0) {
      inMemoryCsrfToken = data.csrfToken;
      return inMemoryCsrfToken;
    }
  } catch {
    // Ignore when running outside browser runtime
  }
  return null;
}

export async function restoreWebSession(): Promise<WebCurrentUser | null> {
  try {
    const res = await fetch('/api/session', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => null)) as SessionRoutePayload | null;
    if (typeof data?.csrfToken === 'string' && data.csrfToken.length > 0) {
      inMemoryCsrfToken = data.csrfToken;
    }
    if (
      res.ok &&
      data?.authenticated &&
      typeof data.token === 'string' &&
      data.user
    ) {
      setInMemoryToken(data.token);
      return data.user;
    }
  } catch {
    // Fall through to direct backend cookie check
  }

  try {
    const meRes = await fetch(`${getApiBaseUrl()}/users/me`, {
      method: 'GET',
      credentials: 'include',
      headers: buildRoadmapHeaders(),
      cache: 'no-store',
    });
    if (meRes.ok) {
      const currentUser = (await meRes.json().catch(() => null)) as WebCurrentUser | null;
      if (currentUser) {
        return currentUser;
      }
    }
  } catch {
    // Fail closed on network/session restore failure
  }

  setInMemoryToken(null);
  return null;
}

export async function logoutWebSession(): Promise<void> {
  const csrf = await ensureWebCsrfToken();
  clearSecureSession();
  try {
    await fetch('/api/session', {
      method: 'DELETE',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: csrf ? { 'X-CSRF-Token': csrf } : undefined,
    });
  } catch {
    // Local memory token is already cleared
  }
}

/**
 * Masks an email address so full PII is never surfaced directly in UI labels.
 * Example: "ziad@example.com" -> "z***@e***.com"
 */
export function maskEmailAddress(email: string): string {
  const clean = email.trim();
  const atIndex = clean.indexOf('@');
  if (atIndex <= 0) return '***@***';
  const localPart = clean.slice(0, atIndex);
  const domainPart = clean.slice(atIndex + 1);
  const dotIndex = domainPart.lastIndexOf('.');
  const firstChar = localPart.charAt(0);
  const domainFirst = domainPart.charAt(0) || '*';
  const tld = dotIndex > 0 ? domainPart.slice(dotIndex) : '';
  return `${firstChar}***@${domainFirst}***${tld}`;
}

/**
 * Validates strong user passwords per security policy:
 * - Minimum 12 characters recommended (8+ required, max 128)
 * - Allows all characters including special characters
 */
export function validatePasswordStrength(password: string): {
  isValid: boolean;
  strengthLabel: 'Too Short' | 'Fair (12+ chars recommended)' | 'Strong';
  message?: string;
} {
  if (password.length < 8) {
    return {
      isValid: false,
      strengthLabel: 'Too Short',
      message: 'Password must be at least 8 characters long (12+ recommended).',
    };
  }
  if (password.length > 128) {
    return {
      isValid: false,
      strengthLabel: 'Too Short',
      message: 'Password must not exceed 128 characters.',
    };
  }
  if (password.length < 12) {
    return {
      isValid: true,
      strengthLabel: 'Fair (12+ chars recommended)',
    };
  }
  return {
    isValid: true,
    strengthLabel: 'Strong',
  };
}

/**
 * Generates a cryptographic request ID using Web Crypto API
 */
export function createRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}`;
}

/**
 * Builds the standard roadmap headers required on every request:
 * X-Platform, X-Device, X-App-Version, X-Request-Id, plus Authorization Bearer if in-memory token exists.
 */
export function buildRoadmapHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Platform': 'web',
    'X-Device': SESSION_DEVICE_ID,
    'X-App-Version': APP_VERSION,
    'X-Request-Id': createRequestId(),
  };
  if (inMemoryAccessToken) {
    headers['Authorization'] = `Bearer ${inMemoryAccessToken}`;
  }
  return headers;
}



// ============================================================================
// Backend API URL, Auth, Playlists REST & WebSocket Helpers (Web)
// ============================================================================

export function getApiBaseUrl(): string {
  const rawBaseUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '');
  if (!rawBaseUrl) return '/api/v1';
  return rawBaseUrl.endsWith('/api/v1') ? rawBaseUrl : `${rawBaseUrl}/api/v1`;
}

export function getWebWsRoomsUrl(): string {
  const rawBaseUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '');
  if (rawBaseUrl) {
    const apiBase = rawBaseUrl.endsWith('/api/v1')
      ? rawBaseUrl
      : `${rawBaseUrl}/api/v1`;
    const wsBase = apiBase.startsWith('https://')
      ? `wss://${apiBase.slice('https://'.length)}`
      : apiBase.startsWith('http://')
        ? `ws://${apiBase.slice('http://'.length)}`
        : apiBase;
    return `${wsBase}/ws/rooms`;
  }

  if (typeof window !== 'undefined') {
    const isHttps = window.location.protocol === 'https:';
    const wsScheme = isHttps ? 'wss://' : 'ws://';
    if (window.location.port === '5173' || window.location.port === '3000') {
      return `${wsScheme}${window.location.hostname}:8000/api/v1/ws/rooms`;
    }
    return `${wsScheme}${window.location.host}/api/v1/ws/rooms`;
  }

  return 'ws://127.0.0.1:8000/api/v1/ws/rooms';
}

export function extractApiError(data: unknown, fallback: string): string {
  const detail = (data as { detail?: unknown } | null)?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && typeof detail[0]?.msg === 'string') return detail[0].msg;
  return fallback;
}

export class WebApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface WebCurrentUser {
  id: number;
  username: string;
  email: string;
  fullname?: string;
  picture_url?: string | null;
  plan?: 'free' | 'pro' | 'premium' | string;
  is_pro?: boolean;
  download_count?: number;
}

export interface WebRegistrationResponse {
  message: string;
  email_sent: boolean;
  user_id: number;
}

export const VERIFICATION_CODE_LENGTH = 8;

export async function registerWebAccount(payload: {
  fullname: string;
  username: string;
  email: string;
  password: string;
}): Promise<WebRegistrationResponse> {
  const res = await fetch(`${getApiBaseUrl()}/auth/register`, {
    method: 'POST',
    credentials: 'include',
    headers: buildRoadmapHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new WebApiError(
      res.status,
      extractApiError(data, `Registration failed (HTTP ${res.status})`)
    );
  }
  return data as WebRegistrationResponse;
}

export async function verifyEmailCodeWeb(userId: number, code: string): Promise<void> {
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new Error('Invalid user.');
  }
  if (!new RegExp(`^\\d{${VERIFICATION_CODE_LENGTH}}$`).test(code)) {
    throw new Error('Invalid verification code format.');
  }
  const res = await fetch(
    `${getApiBaseUrl()}/users/${encodeURIComponent(String(userId))}/verify`,
    {
      method: 'POST',
      credentials: 'include',
      headers: buildRoadmapHeaders(),
      body: JSON.stringify({ code }),
    }
  );
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new WebApiError(
      res.status,
      extractApiError(data, `Verification failed (HTTP ${res.status})`)
    );
  }
}

export async function loginWithPasswordWeb(
  identifier: string,
  password: string
): Promise<WebCurrentUser> {
  const apiBaseUrl = getApiBaseUrl();
  const formBody = new URLSearchParams();
  formBody.append('username', identifier);
  formBody.append('password', password);

  const tokenRes = await fetch(`${apiBaseUrl}/auth/token`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      ...buildRoadmapHeaders(),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: formBody.toString(),
  });
  const tokenData = await tokenRes.json().catch(() => null);
  if (!tokenRes.ok || typeof tokenData?.access_token !== 'string') {
    throw new WebApiError(
      tokenRes.status,
      extractApiError(tokenData, `Login failed (HTTP ${tokenRes.status})`)
    );
  }

  setInMemoryToken(tokenData.access_token);

  const meRes = await fetch(`${apiBaseUrl}/users/me`, {
    method: 'GET',
    credentials: 'include',
    headers: buildRoadmapHeaders(),
  });
  const currentUser = await meRes.json().catch(() => null);
  if (!meRes.ok || !currentUser) {
    setInMemoryToken(null);
    throw new WebApiError(
      meRes.status,
      extractApiError(
        currentUser,
        `Failed to fetch user profile (HTTP ${meRes.status})`
      )
    );
  }
  return currentUser as WebCurrentUser;
}

/**
 * Returns FastAPI's Google OAuth initiation URL (`GET /api/v1/auth/google` in `/app`)
 * directly so OAuth state, callback, and `mr_access`/`mr_refresh` cookies are handled by `/app`.
 */
export function getWebGoogleAuthStartUrl(): string {
  const rawBaseUrl = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '');
  if (rawBaseUrl) {
    const apiBase = rawBaseUrl.endsWith('/api/v1')
      ? rawBaseUrl
      : `${rawBaseUrl}/api/v1`;
    return `${apiBase}/auth/google`;
  }

  if (typeof window !== 'undefined') {
    if (window.location.port === '3000' || window.location.port === '5173') {
      return `${window.location.protocol}//${window.location.hostname}:8000/api/v1/auth/google`;
    }
  }

  return '/api/v1/auth/google';
}

/**
 * Validates an access token against `GET /users/me`.
 */
export async function loginWithTokenWeb(
  accessToken: string
): Promise<WebCurrentUser> {
  const cleanToken = accessToken.trim();
  if (!cleanToken) {
    throw new Error('Missing authentication token.');
  }

  setInMemoryToken(cleanToken);
  const meRes = await fetch(`${getApiBaseUrl()}/users/me`, {
    method: 'GET',
    credentials: 'include',
    headers: buildRoadmapHeaders(),
  });
  const currentUser = await meRes.json().catch(() => null);
  if (!meRes.ok || !currentUser) {
    setInMemoryToken(null);
    throw new WebApiError(
      meRes.status,
      extractApiError(
        currentUser,
        `Google sign-in verification failed (HTTP ${meRes.status})`
      )
    );
  }
  return currentUser as WebCurrentUser;
}

/**
 * Inspects the current browser URL after returning from `/api/v1/auth/google/callback`
 * (handles any `#access_token` fragment or `?oauth_error` message and scrubs the URL).
 */
export async function completeWebGoogleCallbackFromUrl(): Promise<{
  user: WebCurrentUser | null;
  error?: string;
}> {
  if (typeof window === 'undefined') {
    return { user: null };
  }

  const hashRaw = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const searchRaw = window.location.search.startsWith('?')
    ? window.location.search.slice(1)
    : window.location.search;

  const params = new URLSearchParams(searchRaw);
  const hashParams = new URLSearchParams(hashRaw);
  hashParams.forEach((value, key) => {
    params.set(key, value);
  });

  const accessToken = params.get('access_token');
  const oauthError =
    params.get('oauth_error') || params.get('error') || params.get('detail');

  if (!accessToken && !oauthError) {
    return { user: null };
  }

  window.history.replaceState({}, document.title, window.location.pathname);

  if (oauthError) {
    return { user: null, error: oauthError };
  }

  if (accessToken) {
    try {
      const user = await loginWithTokenWeb(accessToken);
      return { user };
    } catch (err) {
      return {
        user: null,
        error:
          err instanceof Error
            ? err.message
            : 'Google sign-in could not be completed.',
      };
    }
  }

  return { user: null };
}

export type WebPlaylistVisibility = 'public' | 'private';
export type WebPlaylistEditLicense = 'everyone' | 'invited';

export interface ApiWebPlaylistSummary {
  id: number;
  owner_id: number;
  name: string;
  visibility: WebPlaylistVisibility;
  edit_license: WebPlaylistEditLicense;
  version: number;
  is_member: boolean;
  member_count: number;
}

export interface ApiWebTrackOut {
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

export interface ApiWebPlaylistDetail extends ApiWebPlaylistSummary {
  is_owner: boolean;
  can_edit: boolean;
  tracks: ApiWebTrackOut[];
}

export interface ApiWebInviteOut {
  user_id: number;
  username: string | null;
  can_edit: boolean;
}

async function webPlaylistRequest<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown
): Promise<T> {
  const headers = buildRoadmapHeaders();
  if (body === undefined) {
    delete headers['Content-Type'];
  }
  let res = await fetch(`${getApiBaseUrl()}${path}`, {
    method,
    credentials: 'include',
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) {
    const refreshed = await restoreWebSession();
    if (refreshed && getInMemoryToken()) {
      const retryHeaders = buildRoadmapHeaders();
      if (body === undefined) {
        delete retryHeaders['Content-Type'];
      }
      res = await fetch(`${getApiBaseUrl()}${path}`, {
        method,
        credentials: 'include',
        headers: retryHeaders,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    }
  }
  if (res.status === 204) {
    return undefined as T;
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new WebApiError(
      res.status,
      extractApiError(data, `Request failed (HTTP ${res.status})`)
    );
  }
  return data as T;
}

export function listWebPlaylists(): Promise<ApiWebPlaylistSummary[]> {
  return webPlaylistRequest<ApiWebPlaylistSummary[]>('GET', '/playlists');
}

export function getWebPlaylist(playlistId: number): Promise<ApiWebPlaylistDetail> {
  return webPlaylistRequest<ApiWebPlaylistDetail>(
    'GET',
    `/playlists/${encodeURIComponent(String(playlistId))}`
  );
}

export async function listWebPlaylistDetails(): Promise<ApiWebPlaylistDetail[]> {
  const summaries = await listWebPlaylists();
  return Promise.all(
    summaries.map(async (summary) => {
      try {
        return await getWebPlaylist(summary.id);
      } catch {
        return {
          ...summary,
          is_owner: false,
          can_edit: summary.edit_license === 'everyone',
          tracks: [],
        } satisfies ApiWebPlaylistDetail;
      }
    })
  );
}

export function createWebPlaylist(payload: {
  name: string;
  visibility: WebPlaylistVisibility;
  edit_license: WebPlaylistEditLicense;
}): Promise<ApiWebPlaylistDetail> {
  return webPlaylistRequest<ApiWebPlaylistDetail>('POST', '/playlists', payload);
}

export function updateWebPlaylist(
  playlistId: number,
  payload: {
    name?: string;
    visibility?: WebPlaylistVisibility;
    edit_license?: WebPlaylistEditLicense;
  }
): Promise<ApiWebPlaylistDetail> {
  return webPlaylistRequest<ApiWebPlaylistDetail>(
    'PATCH',
    `/playlists/${encodeURIComponent(String(playlistId))}`,
    payload
  );
}

export function deleteWebPlaylist(playlistId: number): Promise<void> {
  return webPlaylistRequest<void>(
    'DELETE',
    `/playlists/${encodeURIComponent(String(playlistId))}`
  );
}

export function joinWebPlaylist(playlistId: number): Promise<ApiWebPlaylistDetail> {
  return webPlaylistRequest<ApiWebPlaylistDetail>(
    'PUT',
    `/playlists/${encodeURIComponent(String(playlistId))}/join`
  );
}

export function leaveWebPlaylist(playlistId: number): Promise<void> {
  return webPlaylistRequest<void>(
    'DELETE',
    `/playlists/${encodeURIComponent(String(playlistId))}/join`
  );
}

export function listWebPlaylistInvites(playlistId: number): Promise<ApiWebInviteOut[]> {
  return webPlaylistRequest<ApiWebInviteOut[]>(
    'GET',
    `/playlists/${encodeURIComponent(String(playlistId))}/invites`
  );
}

export function setWebPlaylistInvite(
  playlistId: number,
  payload: { username: string; can_edit: boolean }
): Promise<ApiWebInviteOut> {
  return webPlaylistRequest<ApiWebInviteOut>(
    'PUT',
    `/playlists/${encodeURIComponent(String(playlistId))}/invites`,
    payload
  );
}

export function removeWebPlaylistInvite(
  playlistId: number,
  guestId: number
): Promise<void> {
  return webPlaylistRequest<void>(
    'DELETE',
    `/playlists/${encodeURIComponent(String(playlistId))}/invites/${encodeURIComponent(String(guestId))}`
  );
}

export function addWebPlaylistTrack(
  playlistId: number,
  payload: { reciter_id: number; moshaf_id: number; surah_number: number }
): Promise<ApiWebPlaylistDetail> {
  return webPlaylistRequest<ApiWebPlaylistDetail>(
    'POST',
    `/playlists/${encodeURIComponent(String(playlistId))}/tracks`,
    payload
  );
}

export function removeWebPlaylistTrack(
  playlistId: number,
  trackId: number
): Promise<ApiWebPlaylistDetail> {
  return webPlaylistRequest<ApiWebPlaylistDetail>(
    'DELETE',
    `/playlists/${encodeURIComponent(String(playlistId))}/tracks/${encodeURIComponent(String(trackId))}`
  );
}

export function moveWebPlaylistTrack(
  playlistId: number,
  trackId: number,
  afterTrackId: number | null
): Promise<ApiWebPlaylistDetail> {
  return webPlaylistRequest<ApiWebPlaylistDetail>(
    'POST',
    `/playlists/${encodeURIComponent(String(playlistId))}/tracks/${encodeURIComponent(String(trackId))}/move`,
    { after_track_id: afterTrackId }
  );
}

export interface WebPlaylistUpdatedEvent {
  playlistId: number;
  version: number;
  action: string;
}

export interface WebPlaylistRealtimeCallbacks {
  onPlaylistUpdated?: (event: WebPlaylistUpdatedEvent) => void;
  onAccessRevoked?: (playlistId: number) => void;
  onReconnected?: () => void;
}

const WEB_WS_HEARTBEAT_MS = 25_000;
const WEB_WS_RECONNECT_MS = [2_000, 5_000, 10_000, 20_000, 40_000];

function parseWebPlaylistRoom(room: unknown): number | null {
  if (typeof room !== 'string' || !room.startsWith('playlist:')) return null;
  const raw = room.slice('playlist:'.length);
  if (!/^\d+$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export class WebPlaylistRealtimeClient {
  private ws: WebSocket | null = null;
  private isAuthenticated = false;
  private disposed = false;
  private activePlaylistId: number | null = null;
  private reconnectAttempt = 0;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private callbacks: WebPlaylistRealtimeCallbacks;
  private hasConnectedOnce = false;

  constructor(callbacks: WebPlaylistRealtimeCallbacks) {
    this.callbacks = callbacks;
  }

  connect(): void {
    if (this.disposed || typeof window === 'undefined') return;
    const token = getInMemoryToken();
    if (!token) return;

    this.cleanupSocketOnly();

    let socket: WebSocket;
    try {
      socket = new WebSocket(getWebWsRoomsUrl());
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws = socket;

    socket.onopen = () => {
      if (this.disposed || this.ws !== socket) return;
      const currentToken = getInMemoryToken();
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
      this.sendRaw({ type: 'leave', room: `playlist:${prevId}` });
    }
    this.activePlaylistId = playlistId;
    if (playlistId !== null && this.isAuthenticated) {
      this.sendRaw({ type: 'join', room: `playlist:${playlistId}` });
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
        this.sendRaw({ type: 'join', room: `playlist:${this.activePlaylistId}` });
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
      const playlistId = parseWebPlaylistRoom(msg.room);
      if (playlistId === null) return;
      const version = typeof msg.version === 'number' ? msg.version : 0;
      const data = (msg.data as Record<string, unknown> | undefined) || {};
      const action = typeof data.action === 'string' ? data.action : 'updated';
      this.callbacks.onPlaylistUpdated?.({ playlistId, version, action });
      return;
    }
    if (type === 'access_revoked') {
      const playlistId = parseWebPlaylistRoom(msg.room);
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
        // Reconnect handles transient send errors.
      }
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      this.sendRaw({ type: 'heartbeat' });
    }, WEB_WS_HEARTBEAT_MS);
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
      WEB_WS_RECONNECT_MS[
      Math.min(this.reconnectAttempt, WEB_WS_RECONNECT_MS.length - 1)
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
// Community Rooms (Backend `/trackvote`) + Realtime `trackvote:<id>` rooms
// ============================================================================

export type WebVoteVisibility = 'public' | 'private';
export type WebVoteLicense = 'everyone' | 'invited';

export interface ApiWebTrackRef {
  reciter_id: number;
  moshaf_id: number;
  surah_number: number;
}

export interface ApiWebVoteSuggestion extends ApiWebTrackRef {
  id: number;
  suggested_by: number | null;
  suggested_by_username: string | null;
  votes: number;
  voted: boolean;
}

export interface ApiWebVoteEventSummary {
  id: number;
  owner_id: number;
  name: string;
  visibility: WebVoteVisibility;
  vote_license: WebVoteLicense;
  version: number;
  is_member: boolean;
  member_count: number;
  next_track: ApiWebVoteSuggestion | null;
  now_playing: ApiWebTrackRef | null;
}

export interface ApiWebVoteEventDetail extends ApiWebVoteEventSummary {
  is_owner: boolean;
  can_vote: boolean;
  suggestions: ApiWebVoteSuggestion[];
}

export interface ApiWebVoteInviteOut {
  user_id: number;
  username: string | null;
}

function webVoteEventPath(eventId: number, suffix = ''): string {
  return `/trackvote/${encodeURIComponent(String(eventId))}${suffix}`;
}

export function listWebVoteEvents(): Promise<ApiWebVoteEventSummary[]> {
  return webPlaylistRequest<ApiWebVoteEventSummary[]>('GET', '/trackvote');
}

export function getWebVoteEvent(eventId: number): Promise<ApiWebVoteEventDetail> {
  return webPlaylistRequest<ApiWebVoteEventDetail>('GET', webVoteEventPath(eventId));
}

export function createWebVoteEvent(payload: {
  name: string;
  visibility: WebVoteVisibility;
  vote_license: WebVoteLicense;
}): Promise<ApiWebVoteEventDetail> {
  return webPlaylistRequest<ApiWebVoteEventDetail>('POST', '/trackvote', payload);
}

export function updateWebVoteEvent(
  eventId: number,
  payload: {
    name?: string;
    visibility?: WebVoteVisibility;
    vote_license?: WebVoteLicense;
  }
): Promise<ApiWebVoteEventDetail> {
  return webPlaylistRequest<ApiWebVoteEventDetail>(
    'PATCH',
    webVoteEventPath(eventId),
    payload
  );
}

export function deleteWebVoteEvent(eventId: number): Promise<void> {
  return webPlaylistRequest<void>('DELETE', webVoteEventPath(eventId));
}

export function joinWebVoteEvent(eventId: number): Promise<ApiWebVoteEventDetail> {
  return webPlaylistRequest<ApiWebVoteEventDetail>(
    'PUT',
    webVoteEventPath(eventId, '/join')
  );
}

export function leaveWebVoteEvent(eventId: number): Promise<void> {
  return webPlaylistRequest<void>('DELETE', webVoteEventPath(eventId, '/join'));
}

export function listWebVoteEventInvites(
  eventId: number
): Promise<ApiWebVoteInviteOut[]> {
  return webPlaylistRequest<ApiWebVoteInviteOut[]>(
    'GET',
    webVoteEventPath(eventId, '/invites')
  );
}

export function inviteToWebVoteEvent(
  eventId: number,
  username: string
): Promise<ApiWebVoteInviteOut> {
  return webPlaylistRequest<ApiWebVoteInviteOut>(
    'PUT',
    webVoteEventPath(eventId, '/invites'),
    { username: username.trim() }
  );
}

export function removeWebVoteEventInvite(
  eventId: number,
  guestId: number
): Promise<void> {
  return webPlaylistRequest<void>(
    'DELETE',
    webVoteEventPath(eventId, `/invites/${encodeURIComponent(String(guestId))}`)
  );
}

export function suggestWebVoteTrack(
  eventId: number,
  track: ApiWebTrackRef
): Promise<ApiWebVoteEventDetail> {
  return webPlaylistRequest<ApiWebVoteEventDetail>(
    'POST',
    webVoteEventPath(eventId, '/suggestions'),
    track
  );
}

export function removeWebVoteSuggestion(
  eventId: number,
  suggestionId: number
): Promise<ApiWebVoteEventDetail> {
  return webPlaylistRequest<ApiWebVoteEventDetail>(
    'DELETE',
    webVoteEventPath(
      eventId,
      `/suggestions/${encodeURIComponent(String(suggestionId))}`
    )
  );
}

export function voteWebSuggestion(
  eventId: number,
  suggestionId: number
): Promise<ApiWebVoteEventDetail> {
  return webPlaylistRequest<ApiWebVoteEventDetail>(
    'PUT',
    webVoteEventPath(
      eventId,
      `/suggestions/${encodeURIComponent(String(suggestionId))}/vote`
    )
  );
}

export function unvoteWebSuggestion(
  eventId: number,
  suggestionId: number
): Promise<ApiWebVoteEventDetail> {
  return webPlaylistRequest<ApiWebVoteEventDetail>(
    'DELETE',
    webVoteEventPath(
      eventId,
      `/suggestions/${encodeURIComponent(String(suggestionId))}/vote`
    )
  );
}

export function advanceWebVoteEvent(
  eventId: number
): Promise<ApiWebVoteEventDetail> {
  return webPlaylistRequest<ApiWebVoteEventDetail>(
    'POST',
    webVoteEventPath(eventId, '/advance')
  );
}

export interface WebVoteRoomPlaybackSync extends ApiWebTrackRef {
  position_sec: number;
  playing: boolean;
  sent_at_ms: number;
}

function parseWebVoteRoom(room: unknown): number | null {
  if (typeof room !== 'string' || !room.startsWith('trackvote:')) return null;
  const raw = room.slice('trackvote:'.length);
  if (!/^\d{1,9}$/.test(raw)) return null;
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function parseWebPlaybackSync(data: unknown): WebVoteRoomPlaybackSync | null {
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

export interface WebVoteRoomRealtimeCallbacks {
  onEventUpdated?: (event: {
    eventId: number;
    version: number;
    action: string;
  }) => void;
  onAccessRevoked?: (eventId: number) => void;
  onPlaybackSync?: (eventId: number, sync: WebVoteRoomPlaybackSync) => void;
  onReconnected?: () => void;
}

export class WebVoteRoomRealtimeClient {
  private ws: WebSocket | null = null;
  private isAuthenticated = false;
  private disposed = false;
  private activeEventId: number | null = null;
  private reconnectAttempt = 0;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private hasConnectedOnce = false;
  private callbacks: WebVoteRoomRealtimeCallbacks;

  constructor(callbacks: WebVoteRoomRealtimeCallbacks) {
    this.callbacks = callbacks;
  }

  connect(): void {
    if (this.disposed || typeof window === 'undefined') return;
    if (!getInMemoryToken()) return;
    this.cleanupSocketOnly();

    let socket: WebSocket;
    try {
      socket = new WebSocket(getWebWsRoomsUrl());
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = socket;

    socket.onopen = () => {
      if (this.disposed || this.ws !== socket) return;
      const token = getInMemoryToken();
      if (!token) {
        this.dispose();
        return;
      }
      this.sendRaw({ type: 'auth', token });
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
    sync: Omit<WebVoteRoomPlaybackSync, 'sent_at_ms'>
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
    const eventId = parseWebVoteRoom(msg.room);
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
      const sync = parseWebPlaybackSync(msg.data);
      if (sync) this.callbacks.onPlaybackSync?.(eventId, sync);
    }
  }

  private sendRaw(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch {
        // Reconnect handles transient send errors.
      }
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      this.sendRaw({ type: 'heartbeat' });
    }, WEB_WS_HEARTBEAT_MS);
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
      WEB_WS_RECONNECT_MS[
        Math.min(this.reconnectAttempt, WEB_WS_RECONNECT_MS.length - 1)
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
// Web Profile Preferences (Display Name, Sanitized Avatar, Preferred Reciter)
// Note: Only non-sensitive UI display preferences are stored here; auth tokens
// are NEVER stored in localStorage/sessionStorage.
// ============================================================================

function sanitizeWebUserId(rawUserId: string): string {
  const cleaned = String(rawUserId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return cleaned || 'guest';
}

function getWebDisplayNameKey(userId: string): string {
  return `qr_web_display_name_${sanitizeWebUserId(userId)}`;
}

function getWebAvatarKey(userId: string): string {
  return `qr_web_avatar_img_${sanitizeWebUserId(userId)}`;
}

function getWebPreferredReciterKey(userId: string): string {
  return `qr_web_pref_reciter_${sanitizeWebUserId(userId)}`;
}

export function loadWebCustomDisplayName(userId: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getWebDisplayNameKey(userId));
    const trimmed = raw ? raw.trim().replace(/\s+/g, ' ') : '';
    return trimmed.length >= 2 && trimmed.length <= 60 ? trimmed : null;
  } catch {
    return null;
  }
}

export function saveWebCustomDisplayName(userId: string, name: string): string {
  const cleaned = name.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (cleaned.length < 2) {
    throw new Error('Name must be at least 2 characters.');
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getWebDisplayNameKey(userId), cleaned);
    } catch {
      // Ignore quota errors
    }
  }
  return cleaned;
}

export function clearWebCustomDisplayName(userId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getWebDisplayNameKey(userId));
  } catch {
    // Ignore storage error
  }
}

export function loadWebCustomAvatar(userId: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(getWebAvatarKey(userId));
    if (!raw) return null;
    if (
      raw.startsWith('data:image/jpeg;base64,') ||
      raw.startsWith('data:image/png;base64,') ||
      raw.startsWith('https://')
    ) {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

export function clearWebCustomAvatar(userId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(getWebAvatarKey(userId));
  } catch {
    // Ignore storage error
  }
}

const MAX_AVATAR_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB limit

async function hasAllowedImageMagicBytes(file: File): Promise<boolean> {
  const slice = file.slice(0, 12);
  const buf = new Uint8Array(await slice.arrayBuffer());
  if (buf.length < 4) return false;

  // PNG: 89 50 4E 47
  const isPng =
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  // JPEG: FF D8 FF
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  // WEBP: "RIFF" .... "WEBP"
  const isWebp =
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50;

  return isPng || isJpeg || isWebp;
}

/**
 * Validates extension, MIME allow-list, size (<= 5 MB), and magic bytes,
 * then re-encodes the image via `<canvas>` to a clean 256x256 JPEG data URL
 * (stripping EXIF/active metadata) and persists it per user.
 */
export async function processAndSaveWebAvatarFile(
  userId: string,
  file: File
): Promise<string> {
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedMimes.includes(file.type)) {
    throw new Error('Only PNG, JPG, and WEBP images are allowed.');
  }
  if (file.size <= 0 || file.size > MAX_AVATAR_UPLOAD_BYTES) {
    throw new Error('Image size must be under 5 MB.');
  }
  const validMagic = await hasAllowedImageMagicBytes(file);
  if (!validMagic) {
    throw new Error('Invalid image file header.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image.'));
      el.src = objectUrl;
    });

    const targetSize = 256;
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image canvas context unavailable.');
    }

    // Center-crop square
    const minSide = Math.min(img.naturalWidth || targetSize, img.naturalHeight || targetSize);
    const sx = Math.max(0, ((img.naturalWidth || targetSize) - minSide) / 2);
    const sy = Math.max(0, ((img.naturalHeight || targetSize) - minSide) / 2);
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);

    const sanitizedDataUrl = canvas.toDataURL('image/jpeg', 0.86);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(getWebAvatarKey(userId), sanitizedDataUrl);
    }
    return sanitizedDataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function loadWebPreferredReciterId(
  userId: string,
  allowedIds: readonly string[],
  fallbackId: string
): string {
  if (typeof window === 'undefined') return fallbackId;
  try {
    const stored = window.localStorage.getItem(getWebPreferredReciterKey(userId));
    if (stored && allowedIds.includes(stored)) {
      return stored;
    }
  } catch {
    // Ignore storage error
  }
  return fallbackId;
}

export function saveWebPreferredReciterId(
  userId: string,
  reciterId: string,
  allowedIds: readonly string[]
): void {
  if (!allowedIds.includes(reciterId) || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getWebPreferredReciterKey(userId), reciterId);
  } catch {
    // Ignore storage error
  }
}

// ============================================================================
// Web Structured Mock Premium Activation & 3-Download Limit (`POST /users/me/downloads`)
// Mirrors the Mobile App Premium & Download Quota Architecture
// ============================================================================

export const FREE_WEB_DOWNLOAD_LIMIT = 3;

export type WebPremiumPlanTierId = 'monthly' | 'yearly' | 'lifetime';

export interface WebPremiumPlanOption {
  id: WebPremiumPlanTierId;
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

export interface WebPremiumSubscription {
  status: 'free' | 'active';
  planId: WebPremiumPlanTierId | null;
  activatedAt: number | null;
  renewsAt: number | null;
  referenceCode: string | null;
  source: 'free' | 'mock_activation' | 'backend';
}

export const WEB_MOCK_PREMIUM_PLANS: readonly WebPremiumPlanOption[] = [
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
    descriptionEn: 'Unlimited Quran MP3 downloads across all reciters, flexible monthly renewal.',
    descriptionAr: 'تحميل غير محدود للتلاوات القرآنية مع تجديد شهري مرن.',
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
    descriptionEn: 'Full year of unlimited downloads across all 114 Surahs & Hafs/Warsh Riwayat.',
    descriptionAr: 'عام كامل من التحميل غير المحدود لجميع السور والروايات.',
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
    descriptionEn: 'Permanent unlimited downloads on web & mobile with no recurring renewals.',
    descriptionAr: 'وصول دائم للتحميل غير المحدود بدون أي تجديد متكرر.',
    durationDays: null,
  },
] as const;

export const WEB_FREE_SUBSCRIPTION: WebPremiumSubscription = {
  status: 'free',
  planId: null,
  activatedAt: null,
  renewsAt: null,
  referenceCode: null,
  source: 'free',
};

function isValidWebPlanTierId(val: unknown): val is WebPremiumPlanTierId {
  return val === 'monthly' || val === 'yearly' || val === 'lifetime';
}

export function getWebPremiumPlanById(
  planId: WebPremiumPlanTierId | null | undefined
): WebPremiumPlanOption | null {
  if (!planId) return null;
  return WEB_MOCK_PREMIUM_PLANS.find((p) => p.id === planId) || null;
}

function getWebPremiumSubKey(userId: string): string {
  return `qr_web_premium_sub_${sanitizeWebUserId(userId)}`;
}

function getWebDownloadCountKey(userId: string): string {
  return `qr_web_dl_count_${sanitizeWebUserId(userId)}`;
}

function generateWebMockReference(planId: WebPremiumPlanTierId): string {
  const prefix =
    planId === 'lifetime' ? 'LFT' : planId === 'yearly' ? 'YRL' : 'MTH';
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `QR-${prefix}-${suffix}`;
}

export function readWebJwtPlanClaim(
  rawToken: string | null = inMemoryAccessToken
): 'premium' | 'free' | null {
  if (!rawToken || typeof window === 'undefined') return null;
  try {
    const parts = rawToken.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (base64.length % 4)) % 4;
    const jsonStr = window.atob(base64 + '='.repeat(padLen));
    const payload = JSON.parse(jsonStr) as { plan?: unknown } | null;
    if (payload?.plan === 'premium') return 'premium';
    if (payload?.plan === 'free') return 'free';
  } catch {
    // Ignore malformed payload
  }
  return null;
}

type WebPremiumListener = (
  userId: string,
  subscription: WebPremiumSubscription
) => void;
const webPremiumListeners = new Set<WebPremiumListener>();

export function subscribeWebPremiumChanges(
  listener: WebPremiumListener
): () => void {
  webPremiumListeners.add(listener);
  return () => {
    webPremiumListeners.delete(listener);
  };
}

function notifyWebPremiumListeners(
  userId: string,
  subscription: WebPremiumSubscription
): void {
  for (const listener of webPremiumListeners) {
    try {
      listener(userId, subscription);
    } catch {
      // Ignore subscriber error
    }
  }
}

export function loadWebPremiumSubscription(
  userId: string,
  backendIsPro?: boolean
): WebPremiumSubscription {
  if (backendIsPro || readWebJwtPlanClaim() === 'premium') {
    return {
      status: 'active',
      planId: 'yearly',
      activatedAt: null,
      renewsAt: null,
      referenceCode: 'QR-BACKEND-PRO',
      source: 'backend',
    };
  }
  if (typeof window === 'undefined') return WEB_FREE_SUBSCRIPTION;

  try {
    const raw = window.localStorage.getItem(getWebPremiumSubKey(userId));
    if (!raw) return WEB_FREE_SUBSCRIPTION;
    const parsed = JSON.parse(raw) as Partial<WebPremiumSubscription> | null;
    if (
      parsed &&
      parsed.status === 'active' &&
      isValidWebPlanTierId(parsed.planId)
    ) {
      const renewsAt =
        typeof parsed.renewsAt === 'number' && Number.isFinite(parsed.renewsAt)
          ? parsed.renewsAt
          : null;
      if (renewsAt !== null && renewsAt <= Date.now()) {
        window.localStorage.removeItem(getWebPremiumSubKey(userId));
        return WEB_FREE_SUBSCRIPTION;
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
            : generateWebMockReference(parsed.planId),
        source: 'mock_activation',
      };
    }
  } catch {
    // Fail closed to free plan
  }
  return WEB_FREE_SUBSCRIPTION;
}

export function isWebUserPremium(
  userId: string,
  backendIsPro?: boolean
): boolean {
  return loadWebPremiumSubscription(userId, backendIsPro).status === 'active';
}

export function activateWebPremiumMock(
  userId: string,
  planId: WebPremiumPlanTierId
): WebPremiumSubscription {
  const safePlanId: WebPremiumPlanTierId = isValidWebPlanTierId(planId)
    ? planId
    : 'yearly';
  const plan = getWebPremiumPlanById(safePlanId) || WEB_MOCK_PREMIUM_PLANS[1];
  const now = Date.now();
  const renewsAt =
    plan.durationDays !== null
      ? now + plan.durationDays * 24 * 60 * 60 * 1000
      : null;

  const nextSub: WebPremiumSubscription = {
    status: 'active',
    planId: safePlanId,
    activatedAt: now,
    renewsAt,
    referenceCode: generateWebMockReference(safePlanId),
    source: 'mock_activation',
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        getWebPremiumSubKey(userId),
        JSON.stringify(nextSub)
      );
    } catch {
      // Ignore storage error
    }
  }
  notifyWebPremiumListeners(userId, nextSub);
  return nextSub;
}

export function cancelWebPremiumMock(userId: string): WebPremiumSubscription {
  const freeSub: WebPremiumSubscription = { ...WEB_FREE_SUBSCRIPTION };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        getWebPremiumSubKey(userId),
        JSON.stringify(freeSub)
      );
    } catch {
      // Ignore storage error
    }
  }
  notifyWebPremiumListeners(userId, freeSub);
  return freeSub;
}

export function loadWebDownloadCount(
  userId: string,
  initialFromBackend?: number
): number {
  const safeInitial =
    typeof initialFromBackend === 'number' &&
    Number.isInteger(initialFromBackend) &&
    initialFromBackend >= 0
      ? initialFromBackend
      : 0;
  if (typeof window === 'undefined') return safeInitial;

  try {
    const raw = window.localStorage.getItem(getWebDownloadCountKey(userId));
    const parsed = raw !== null ? Number(raw) : 0;
    const stored = Number.isInteger(parsed) && parsed >= 0 ? parsed : 0;
    const best = Math.max(stored, safeInitial);
    if (best !== stored) {
      window.localStorage.setItem(getWebDownloadCountKey(userId), String(best));
    }
    return best;
  } catch {
    return safeInitial;
  }
}

export function saveWebDownloadCount(userId: string, count: number): number {
  const safe = Number.isInteger(count) && count >= 0 ? count : 0;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(getWebDownloadCountKey(userId), String(safe));
    } catch {
      // Ignore storage error
    }
  }
  return safe;
}

/**
 * Calls `/app`'s `POST /api/v1/users/me/downloads` to register a download slot
 * and enforce the 3-Surah Free limit (`403 Forbidden` when Free user hits 3).
 */
export async function consumeWebDownloadSlot(
  userId: string,
  backendIsPro?: boolean
): Promise<
  | { allowed: true; downloadCount: number; remaining: number | null }
  | { allowed: false; downloadCount: number }
> {
  const verifiedPremium = isWebUserPremium(userId, backendIsPro);
  const currentLocalCount = loadWebDownloadCount(userId);

  if (!verifiedPremium && currentLocalCount >= FREE_WEB_DOWNLOAD_LIMIT) {
    return { allowed: false, downloadCount: currentLocalCount };
  }

  try {
    const headers = buildRoadmapHeaders();
    delete headers['Content-Type'];
    const res = await fetch(`${getApiBaseUrl()}/users/me/downloads`, {
      method: 'POST',
      credentials: 'include',
      headers,
    });

    if (res.status === 403) {
      const capped = saveWebDownloadCount(userId, FREE_WEB_DOWNLOAD_LIMIT);
      if (!verifiedPremium) {
        return { allowed: false, downloadCount: capped };
      }
      return { allowed: true, downloadCount: capped, remaining: null };
    }

    if (res.ok) {
      const body = (await res.json().catch(() => null)) as {
        download_count?: unknown;
        remaining?: unknown;
      } | null;
      const dlCount =
        typeof body?.download_count === 'number' &&
        Number.isInteger(body.download_count) &&
        body.download_count >= 0
          ? body.download_count
          : currentLocalCount + 1;
      const remaining =
        body?.remaining === null
          ? null
          : typeof body?.remaining === 'number' && Number.isFinite(body.remaining)
            ? Math.max(0, Math.floor(body.remaining))
            : verifiedPremium
              ? null
              : Math.max(0, FREE_WEB_DOWNLOAD_LIMIT - dlCount);
      const saved = saveWebDownloadCount(userId, dlCount);
      return { allowed: true, downloadCount: saved, remaining };
    }
  } catch {
    // Fall back to local quota check when offline/unreachable
  }

  const incremented = saveWebDownloadCount(userId, currentLocalCount + 1);
  return {
    allowed: true,
    downloadCount: incremented,
    remaining: verifiedPremium
      ? null
      : Math.max(0, FREE_WEB_DOWNLOAD_LIMIT - incremented),
  };
}
