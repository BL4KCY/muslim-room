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
    headers: buildRoadmapHeaders(),
  });
  const currentUser = await meRes.json().catch(() => null);
  if (!meRes.ok || !currentUser) {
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
  const res = await fetch(`${getApiBaseUrl()}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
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
