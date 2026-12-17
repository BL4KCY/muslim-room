import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const BACKEND_ACCESS_COOKIE = process.env.AUTH_COOKIE_NAME || 'mr_access';
const BACKEND_REFRESH_COOKIE = process.env.REFRESH_COOKIE_NAME || 'mr_refresh';
const CSRF_MAX_AGE_SECONDS = 24 * 60 * 60;

function getBackendOrigin(): string {
  return (
    process.env.BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:8000'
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

function getCsrfCookieName(isHttps: boolean): string {
  // TODO(security): __Host- prefix requires Secure=true over HTTPS; plain-HTTP loopback dev uses strict fallback name.
  return isHttps ? '__Host-qr_csrf' : 'qr_dev_csrf';
}

function buildSecurityHeaders(): Record<string, string> {
  return {
    'Cache-Control': 'no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  };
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

  const csrfCookie = getCsrfCookieName(isHttps);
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

function forwardBackendSetCookies(
  backendRes: Response,
  nextRes: NextResponse
): void {
  const setCookies =
    typeof backendRes.headers.getSetCookie === 'function'
      ? backendRes.headers.getSetCookie()
      : [backendRes.headers.get('set-cookie') || ''].filter(Boolean);

  for (const cookieStr of setCookies) {
    if (cookieStr) {
      nextRes.headers.append('Set-Cookie', cookieStr);
    }
  }
}

function clearLegacyAndBackendCookies(
  res: NextResponse,
  isHttps: boolean
): void {
  for (const name of [
    BACKEND_ACCESS_COOKIE,
    BACKEND_REFRESH_COOKIE,
    'qr_dev_session',
    ...(isHttps ? ['__Host-qr_session'] : []),
  ]) {
    res.cookies.set({
      name,
      value: '',
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
  }
}

async function fetchBackendUserWithToken(token: string): Promise<unknown | null> {
  try {
    const backendOrigin = getBackendOrigin();
    const res = await fetch(`${backendOrigin}/api/v1/users/me`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Cookie: `${BACKEND_ACCESS_COOKIE}=${token}`,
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

export async function GET(req: NextRequest): Promise<NextResponse> {
  const isHttps = isSecureRequest(req);
  const csrfCookie = getCsrfCookieName(isHttps);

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

  const accessCookie = req.cookies.get(BACKEND_ACCESS_COOKIE)?.value || '';
  const refreshCookie = req.cookies.get(BACKEND_REFRESH_COOKIE)?.value || '';

  if (accessCookie) {
    const backendUser = await fetchBackendUserWithToken(accessCookie);
    if (backendUser) {
      const res = NextResponse.json(
        {
          authenticated: true,
          token: accessCookie,
          user: backendUser,
          csrfToken,
        },
        { status: 200, headers: buildSecurityHeaders() }
      );
      return attachCsrfIfNeeded(res);
    }
  }

  if (refreshCookie) {
    try {
      const backendOrigin = getBackendOrigin();
      const refreshRes = await fetch(`${backendOrigin}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
          Cookie: `${BACKEND_REFRESH_COOKIE}=${refreshCookie}`,
          Origin: backendOrigin,
          Accept: 'application/json',
        },
        cache: 'no-store',
      });

      if (refreshRes.ok) {
        const refreshData = (await refreshRes.json().catch(() => null)) as {
          access_token?: unknown;
        } | null;
        const rotatedToken =
          typeof refreshData?.access_token === 'string'
            ? refreshData.access_token
            : '';
        if (rotatedToken) {
          const backendUser = await fetchBackendUserWithToken(rotatedToken);
          if (backendUser) {
            const res = NextResponse.json(
              {
                authenticated: true,
                token: rotatedToken,
                user: backendUser,
                csrfToken,
              },
              { status: 200, headers: buildSecurityHeaders() }
            );
            forwardBackendSetCookies(refreshRes, res);
            return attachCsrfIfNeeded(res);
          }
        }
      } else if (refreshRes.status === 401) {
        const res = NextResponse.json(
          { authenticated: false, csrfToken },
          { status: 200, headers: buildSecurityHeaders() }
        );
        forwardBackendSetCookies(refreshRes, res);
        clearLegacyAndBackendCookies(res, isHttps);
        return attachCsrfIfNeeded(res);
      }
    } catch {
      // Fail closed if backend refresh is unreachable
    }
  }

  const res = NextResponse.json(
    { authenticated: false, csrfToken },
    { status: 200, headers: buildSecurityHeaders() }
  );
  return attachCsrfIfNeeded(res);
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

  const accessCookie = req.cookies.get(BACKEND_ACCESS_COOKIE)?.value || '';
  const refreshCookie = req.cookies.get(BACKEND_REFRESH_COOKIE)?.value || '';

  if (accessCookie || refreshCookie) {
    try {
      const backendOrigin = getBackendOrigin();
      const cookieParts: string[] = [];
      if (accessCookie) {
        cookieParts.push(`${BACKEND_ACCESS_COOKIE}=${accessCookie}`);
      }
      if (refreshCookie) {
        cookieParts.push(`${BACKEND_REFRESH_COOKIE}=${refreshCookie}`);
      }
      const headers: Record<string, string> = {
        Cookie: cookieParts.join('; '),
        Origin: backendOrigin,
        Accept: 'application/json',
      };
      if (accessCookie) {
        headers['Authorization'] = `Bearer ${accessCookie}`;
      }
      const logoutRes = await fetch(`${backendOrigin}/api/v1/auth/logout`, {
        method: 'POST',
        headers,
        cache: 'no-store',
      });
      forwardBackendSetCookies(logoutRes, res);
    } catch {
      // Still clear cookies locally if backend is unreachable
    }
  }

  clearLegacyAndBackendCookies(res, isHttps);
  return res;
}
