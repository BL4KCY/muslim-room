import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const DEFAULT_MAX_AGE_SECONDS = 30 * 60;
const MAX_ALLOWED_AGE_SECONDS = 7 * 24 * 60 * 60;
const CSRF_MAX_AGE_SECONDS = 24 * 60 * 60;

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

function getCookieNames(isHttps: boolean): {
  sessionCookie: string;
  csrfCookie: string;
} {
  // TODO(security): __Host- prefix requires Secure=true over HTTPS; plain-HTTP loopback dev uses strict HttpOnly fallback names.
  return isHttps
    ? { sessionCookie: '__Host-qr_session', csrfCookie: '__Host-qr_csrf' }
    : { sessionCookie: 'qr_dev_session', csrfCookie: 'qr_dev_csrf' };
}

function buildSecurityHeaders(): Record<string, string> {
  return {
    'Cache-Control': 'no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  };
}

function extractVerifiedJwtMaxAge(token: string): number {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return DEFAULT_MAX_AGE_SECONDS;
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson) as { exp?: unknown };
    if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
      const remaining = Math.floor(payload.exp - Date.now() / 1000);
      if (remaining <= 0) return 0;
      return Math.min(remaining, MAX_ALLOWED_AGE_SECONDS);
    }
  } catch {
    // Fallback to default expiration when payload is not standard base64url JSON
  }
  return DEFAULT_MAX_AGE_SECONDS;
}

function verifyCsrfAndOrigin(req: NextRequest, isHttps: boolean): boolean {
  const hostHeader = req.headers.get('host');
  const originHeader = req.headers.get('origin');
  if (originHeader && hostHeader) {
    try {
      const parsedOrigin = new URL(originHeader);
      if (parsedOrigin.host !== hostHeader) {
        return false;
      }
    } catch {
      return false;
    }
  }

  const { csrfCookie } = getCookieNames(isHttps);
  const cookieToken =
    req.cookies.get(csrfCookie)?.value ||
    req.cookies.get('__Host-qr_csrf')?.value ||
    req.cookies.get('qr_dev_csrf')?.value ||
    '';
  const headerToken = req.headers.get('x-csrf-token') || '';

  if (
    !/^[0-9a-f]{64}$/i.test(cookieToken) ||
    !/^[0-9a-f]{64}$/i.test(headerToken)
  ) {
    return false;
  }

  const a = Buffer.from(cookieToken.toLowerCase(), 'utf8');
  const b = Buffer.from(headerToken.toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function fetchVerifiedBackendUser(token: string): Promise<unknown | null> {
  try {
    const res = await fetch(`${getBackendOrigin()}/api/v1/users/me`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function clearSessionCookies(res: NextResponse, isHttps: boolean): void {
  const { sessionCookie } = getCookieNames(isHttps);
  res.cookies.set({
    name: sessionCookie,
    value: '',
    httpOnly: true,
    secure: isHttps,
    sameSite: 'strict',
    path: '/',
    maxAge: 0,
  });
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const isHttps = isSecureRequest(req);
  const { sessionCookie, csrfCookie } = getCookieNames(isHttps);

  let csrfToken = req.cookies.get(csrfCookie)?.value || '';
  const needsNewCsrf = !/^[0-9a-f]{64}$/i.test(csrfToken);
  if (needsNewCsrf) {
    csrfToken = crypto.randomBytes(32).toString('hex');
  }

  const attachCsrfIfNeeded = (res: NextResponse): NextResponse => {
    if (needsNewCsrf) {
      res.cookies.set({
        name: csrfCookie,
        value: csrfToken,
        httpOnly: false,
        secure: isHttps,
        sameSite: 'strict',
        path: '/',
        maxAge: CSRF_MAX_AGE_SECONDS,
      });
    }
    return res;
  };

  const token =
    req.cookies.get(sessionCookie)?.value ||
    req.cookies.get('__Host-qr_session')?.value ||
    req.cookies.get('qr_dev_session')?.value ||
    '';

  if (!token) {
    const res = NextResponse.json(
      { authenticated: false, csrfToken },
      { status: 200, headers: buildSecurityHeaders() }
    );
    return attachCsrfIfNeeded(res);
  }

  const backendUser = await fetchVerifiedBackendUser(token);
  if (!backendUser) {
    const res = NextResponse.json(
      { authenticated: false, csrfToken },
      { status: 200, headers: buildSecurityHeaders() }
    );
    clearSessionCookies(res, isHttps);
    return attachCsrfIfNeeded(res);
  }

  const res = NextResponse.json(
    {
      authenticated: true,
      token,
      user: backendUser,
      csrfToken,
    },
    { status: 200, headers: buildSecurityHeaders() }
  );
  return attachCsrfIfNeeded(res);
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const isHttps = isSecureRequest(req);
  if (!verifyCsrfAndOrigin(req, isHttps)) {
    return NextResponse.json(
      { detail: 'CSRF validation failed.' },
      { status: 403, headers: buildSecurityHeaders() }
    );
  }

  const body = (await req.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  if (token.length < 16 || token.length > 4096) {
    return NextResponse.json(
      { detail: 'Invalid session token.' },
      { status: 400, headers: buildSecurityHeaders() }
    );
  }

  const backendUser = await fetchVerifiedBackendUser(token);
  if (!backendUser) {
    return NextResponse.json(
      { detail: 'Unauthorized token.' },
      { status: 401, headers: buildSecurityHeaders() }
    );
  }

  const maxAge = extractVerifiedJwtMaxAge(token);
  if (maxAge <= 0) {
    return NextResponse.json(
      { detail: 'Expired token.' },
      { status: 401, headers: buildSecurityHeaders() }
    );
  }

  const { sessionCookie } = getCookieNames(isHttps);
  const res = NextResponse.json(
    { authenticated: true, user: backendUser },
    { status: 200, headers: buildSecurityHeaders() }
  );
  res.cookies.set({
    name: sessionCookie,
    value: token,
    httpOnly: true,
    secure: isHttps,
    sameSite: 'strict',
    path: '/',
    maxAge,
  });
  return res;
}

export async function DELETE(req: NextRequest): Promise<NextResponse> {
  const isHttps = isSecureRequest(req);
  if (!verifyCsrfAndOrigin(req, isHttps)) {
    return NextResponse.json(
      { detail: 'CSRF validation failed.' },
      { status: 403, headers: buildSecurityHeaders() }
    );
  }

  const res = NextResponse.json(
    { authenticated: false },
    { status: 200, headers: buildSecurityHeaders() }
  );
  clearSessionCookies(res, isHttps);
  return res;
}
