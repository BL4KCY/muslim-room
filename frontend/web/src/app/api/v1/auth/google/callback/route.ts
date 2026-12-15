import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const OAUTH_STATE_COOKIE = 'qr_oauth_backend_session';
const OAUTH_MOBILE_REDIRECT_COOKIE = 'qr_oauth_mobile_redirect';
const DEFAULT_MAX_AGE_SECONDS = 30 * 60;
const MAX_ALLOWED_AGE_SECONDS = 7 * 24 * 60 * 60;

function getBackendOrigin(): string {
  return (
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://127.0.0.1:8000'
  )
    .replace(/\/+$/, '')
    .replace(/\/api\/v1$/, '');
}

function isSecureRequest(req: NextRequest): boolean {
  if (req.nextUrl.protocol === 'https:') return true;
  const forwardedProto = req.headers.get('x-forwarded-proto');
  if (forwardedProto && forwardedProto.split(',')[0].trim() === 'https') {
    return true;
  }
  return false;
}

function getSessionCookieName(isHttps: boolean): string {
  // TODO(security): __Host- prefix requires Secure=true over HTTPS; plain-HTTP loopback dev uses HttpOnly fallback name.
  return isHttps ? '__Host-qr_session' : 'qr_dev_session';
}

function extractVerifiedJwtMaxAge(token: string): number {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return DEFAULT_MAX_AGE_SECONDS;
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson) as { exp?: unknown };
    if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
      const remaining = Math.floor(payload.exp - Date.now() / 1000);
      if (remaining <= 0) return DEFAULT_MAX_AGE_SECONDS;
      return Math.min(remaining, MAX_ALLOWED_AGE_SECONDS);
    }
  } catch {
    // Fallback to default expiration
  }
  return DEFAULT_MAX_AGE_SECONDS;
}

function isAllowedMobileRedirect(uri: string): boolean {
  return uri.startsWith('quranroom://') || uri.startsWith('exp://');
}

function clearTempOAuthCookies(res: NextResponse, isHttps: boolean): void {
  res.cookies.set({
    name: OAUTH_STATE_COOKIE,
    value: '',
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  res.cookies.set({
    name: OAUTH_MOBILE_REDIRECT_COOKIE,
    value: '',
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const isHttps = isSecureRequest(req);
  const host = req.headers.get('host') || '127.0.0.1:5173';
  const proto = isHttps ? 'https' : 'http';
  const webBase = `${proto}://${host}`;

  const backendSession =
    req.cookies.get(OAUTH_STATE_COOKIE)?.value ||
    req.cookies.get('session')?.value ||
    '';
  const mobileRedirect =
    req.cookies.get(OAUTH_MOBILE_REDIRECT_COOKIE)?.value || '';
  const validMobileRedirect =
    mobileRedirect && isAllowedMobileRedirect(mobileRedirect)
      ? mobileRedirect
      : '';

  const buildErrorRedirect = (message: string): NextResponse => {
    const target = validMobileRedirect
      ? `${validMobileRedirect}#oauth_error=${encodeURIComponent(message)}`
      : `${webBase}/?oauth_error=${encodeURIComponent(message)}`;
    const res = NextResponse.redirect(target, 302);
    clearTempOAuthCookies(res, isHttps);
    return res;
  };

  try {
    const headers: Record<string, string> = {
      Host: host,
      'X-Forwarded-Host': host,
      'X-Forwarded-Proto': proto,
      Accept: 'application/json',
    };
    if (backendSession) {
      headers['Cookie'] = `session=${backendSession}`;
    }

    const backendRes = await fetch(
      `${getBackendOrigin()}/api/v1/auth/google/callback${req.nextUrl.search}`,
      {
        method: 'GET',
        redirect: 'manual',
        cache: 'no-store',
        headers,
      }
    );

    const data = (await backendRes.json().catch(() => null)) as {
      access_token?: unknown;
      detail?: unknown;
    } | null;

    if (!backendRes.ok || typeof data?.access_token !== 'string') {
      const detail =
        typeof data?.detail === 'string'
          ? data.detail
          : `Google sign-in could not be completed (HTTP ${backendRes.status})`;
      return buildErrorRedirect(detail);
    }

    const token = data.access_token;

    if (validMobileRedirect) {
      const res = NextResponse.redirect(
        `${validMobileRedirect}#access_token=${encodeURIComponent(token)}`,
        302
      );
      clearTempOAuthCookies(res, isHttps);
      return res;
    }

    const res = NextResponse.redirect(`${webBase}/`, 302);
    clearTempOAuthCookies(res, isHttps);
    res.cookies.set({
      name: getSessionCookieName(isHttps),
      value: token,
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: extractVerifiedJwtMaxAge(token),
    });
    return res;
  } catch {
    return buildErrorRedirect('Unable to complete Google sign-in.');
  }
}
