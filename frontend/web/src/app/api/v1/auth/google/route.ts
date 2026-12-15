import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

const OAUTH_STATE_COOKIE = 'qr_oauth_backend_session';
const OAUTH_MOBILE_REDIRECT_COOKIE = 'qr_oauth_mobile_redirect';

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

function extractBackendSessionCookie(res: Response): string | null {
  const setCookies =
    typeof res.headers.getSetCookie === 'function'
      ? res.headers.getSetCookie()
      : [res.headers.get('set-cookie') || ''].filter(Boolean);

  for (const raw of setCookies) {
    const match = raw.match(/(?:^|,\s*)session=([^;]+)/);
    if (match && match[1]) {
      return match[1];
    }
  }
  return null;
}

function isAllowedMobileRedirect(uri: string): boolean {
  return uri.startsWith('quranroom://') || uri.startsWith('exp://');
}

export async function GET(req: NextRequest): Promise<NextResponse> {
  const isHttps = isSecureRequest(req);
  const host = req.headers.get('host') || '127.0.0.1:5173';
  const proto = isHttps ? 'https' : 'http';
  const mobileRedirect = req.nextUrl.searchParams.get('redirect_to') || '';

  try {
    const backendRes = await fetch(`${getBackendOrigin()}/api/v1/auth/google`, {
      method: 'GET',
      redirect: 'manual',
      cache: 'no-store',
      headers: {
        Host: host,
        'X-Forwarded-Host': host,
        'X-Forwarded-Proto': proto,
      },
    });

    const googleLocation = backendRes.headers.get('location');
    if (!googleLocation) {
      return NextResponse.redirect(
        new URL(
          '/?oauth_error=' +
            encodeURIComponent('Unable to start Google sign-in.'),
          `${proto}://${host}`
        ),
        302
      );
    }

    const res = NextResponse.redirect(googleLocation, 302);
    const backendSession = extractBackendSessionCookie(backendRes);
    if (backendSession) {
      res.cookies.set({
        name: OAUTH_STATE_COOKIE,
        value: backendSession,
        httpOnly: true,
        secure: isHttps,
        sameSite: 'lax',
        path: '/',
        maxAge: 10 * 60,
      });
    }

    if (mobileRedirect && isAllowedMobileRedirect(mobileRedirect)) {
      res.cookies.set({
        name: OAUTH_MOBILE_REDIRECT_COOKIE,
        value: mobileRedirect,
        httpOnly: true,
        secure: isHttps,
        sameSite: 'lax',
        path: '/',
        maxAge: 10 * 60,
      });
    } else {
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

    return res;
  } catch {
    return NextResponse.redirect(
      new URL(
        '/?oauth_error=' +
          encodeURIComponent('Cannot reach authentication server.'),
        `${proto}://${host}`
      ),
      302
    );
  }
}
