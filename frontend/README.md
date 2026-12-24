# Frontend

- `web/`: the website (Next.js), on port 5173.
- `mobile/`: the Android app (Expo, React Native).

To install and run both, follow the [main README](../README.md).

## Test iBeacon

Android only.

1. Sign in on the phone.
2. In the Community tab, create a Majlis and tick **Use an iBeacon for this Majlis**.
   Default values: UUID `f7826da6-4fa2-4e98-8024-bc5b71e0893e`, major `1`, minor `1`.
3. On another device, broadcast the same UUID, major and minor, with a beacon simulator app
   or nRF Connect.
4. Turn on Bluetooth and Location, stay on the Home tab, and move close. The "You are near a
   Majlis" banner appears.

## Harmless messages

- `401` on `/users/me` in the browser console: you're signed out.
- A hydration warning mentioning `bis_skin_checked`: a browser extension (Bitdefender) causes it.
