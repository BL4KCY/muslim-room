# Muslim Room: Frontend

Two clients for the same backend API:

| Folder | What | Stack | Default port |
|---|---|---|---|
| `web/` | Web app | Next.js 16, React 18, Tailwind 3, TypeScript | `5173` |
| `mobile/` | Mobile app (Android, iOS partly) | Expo 58, React Native 0.88, TypeScript | Metro / Expo |
| `docs/openapi.yaml` | API contract | OpenAPI | - |

## Prerequisites
- Node.js 20+ (22+ is recommended: EAS CLI warns that Node 20 is deprecated)
- npm
- The backend running on port `8000` (see [Backend](#backend))
- Mobile only: an Android phone or emulator, plus an [Expo](https://expo.dev) account for EAS builds

## Backend
From the repo root:

```bash
make dev        # runs migrations, then FastAPI on http://0.0.0.0:8000
```
API docs: `http://localhost:8000/docs`.

The backend needs Redis (sessions, rate limits, verification codes) and SMTP
settings in the root `.env`. Sign-up fails with a 500 if the verification email
can't be sent.

## Web

```bash
cd frontend/web
npm install
npm run dev          # http://127.0.0.1:5173
```

| Script | Purpose |
|---|---|
| `npm run dev` | Dev server on `127.0.0.1:5173` |
| `npm run build` | Production build |
| `npm start` | Serve the production build on `127.0.0.1:5173` |
| `npm run typecheck` | `tsc --noEmit` |

### Configuration (`web/.env.local`, git-ignored)
| Variable | Default | Meaning |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | *(empty, uses `/api/v1`)* | Backend URL seen by the browser |
| `BACKEND_URL` | `NEXT_PUBLIC_API_URL`, else `http://localhost:8000` | Backend URL used by Next rewrites and `/api/session` |
| `AUTH_COOKIE_NAME` / `REFRESH_COOKIE_NAME` | `mr_access` / `mr_refresh` | Backend cookie names |

With nothing set, Next proxies `/api/v1/*` to `http://localhost:8000`, so
running the backend locally is enough.

## Mobile

```bash
cd frontend/mobile
npm install
npm run typecheck
```

### Run the app
The app uses native modules (`react-native-ble-plx` for iBeacon scanning), so
**Expo Go will not work**. Use a development build or an APK.

```bash
# Local dev build (needs Android Studio / Android SDK)
npx expo run:android

# Or a cloud build of an installable APK (run from frontend/mobile, not the repo root)
eas login
eas build -p android --profile preview
```

After the first build, `npm start` starts Metro for the installed dev build.

| Script | Purpose |
|---|---|
| `npm start` | Expo dev server (`--localhost`) |
| `npm run tunnel` | Expo dev server through an ngrok tunnel |
| `npm run android` / `npm run ios` | Start and open on a device or emulator |
| `npm run typecheck` | `tsc --noEmit` |

### Configuration
| Variable | Default | Meaning |
|---|---|---|
| `EXPO_PUBLIC_API_URL` | Android emulator `http://10.0.2.2:8000`, otherwise `http://127.0.0.1:8000` | Backend URL |
| `EXPO_PUBLIC_OAUTH_URL` | same as the API URL | Google sign-in base URL |

A **physical phone cannot reach your PC's `localhost`**. Point
`EXPO_PUBLIC_API_URL` at your PC's LAN IP (for example
`http://192.168.1.20:8000`) or at a public tunnel.

The `preview` profile in `eas.json` sets `EXPO_PUBLIC_API_URL` to a temporary
Cloudflare tunnel URL. Tunnel URLs expire, so **update it before every preview
build**.

## Testing the iBeacon feature
Beacon detection works on **Android only**, in the foreground. iOS is not
supported yet.

1. Build and install the app as above, and sign in (the account must be verified).
2. In **Community**, create a Majlis and tick **Use an iBeacon for this Majlis**.
   Default UUID `f7826da6-4fa2-4e98-8024-bc5b71e0893e`, major `1`, minor `1`
   (major and minor are 0–65535).
3. Broadcast the same UUID / major / minor from another device (a beacon
   simulator app, nRF Connect, or a hardware beacon).
4. Turn on Bluetooth and Location, keep the app open on the Home tab, and move
   close. A **"You are near a Majlis"** banner appears and opens the Majlis.

nRF Connect packet (manufacturer data, company ID `0x004C`), for the default values:
`02 15 F7 82 6D A6 4F A2 4E 98 80 24 BC 5B 71 E0 89 3E 00 01 00 01 C5`

## Project layout
```
frontend/
├── docs/openapi.yaml
├── web/src/
│   ├── app/           Next App Router (layout, page, api/session route)
│   ├── components/    LandingPage, AuthPage, SettingsPage
│   ├── services/      api.ts (backend client)
│   ├── data/ types/ i18n/
└── mobile/src/
    ├── screens/       Auth, VerifyEmail, Home, Community, Playlist, Profile, Offline
    ├── components/    shared UI pieces
    ├── services/      api.ts, beacons.ts, useNearbyMajlis.ts
    ├── data/ i18n/ theme/
```

## Troubleshooting
- **`eas build` says "Run this command inside a project directory":** run it from `frontend/mobile`.
- **Hydration warning with `bis_skin_checked` in the web console:** a browser extension (Bitdefender) edits the page. Use incognito or disable it for localhost. It's harmless.
- **`401` on `/users/me` in the web console:** expected when you're signed out.
- **Sign-up returns 500:** the backend couldn't send the verification email. Check the SMTP settings in the root `.env`.
- **Mobile can't reach the backend:** see the configuration note above (LAN IP or tunnel, not `localhost`).
