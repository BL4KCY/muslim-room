# Muslim Room: Frontend

- `web/` is the website (Next.js), served on port 5173.
- `mobile/` is the Android app (Expo / React Native).
- Both talk to the backend on port 8000.

You need Node.js and npm. Run every command from the folder named in each step.

## 1. Start the backend (repo root)
```bash
cd ~/muslim-room
make dev
```
Leave it running. Docs: http://localhost:8000/docs

## 2. Run the web app
```bash
cd ~/muslim-room/frontend/web
npm install
echo "BACKEND_URL=http://localhost:8000" > .env.local
npm run dev
```
Open http://127.0.0.1:5173

## 3. Run the mobile app

### a) Get a public URL for your backend (new trycloudflare link)
A real phone can't reach `localhost`, so create a tunnel to port 8000.

Install `cloudflared` once:
```bash
curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64.deb -o cloudflared.deb
sudo dpkg -i cloudflared.deb
```

Start the tunnel (leave it running, in its own terminal):
```bash
cloudflared tunnel --url http://localhost:8000
```
It prints a link like `https://something-random.trycloudflare.com`. **Copy it.**
The link changes every time you restart the tunnel.

### b) Put the link in the app config
Replace the old link in two places, using your new one:

**For a cloud build** (the APK), edit `frontend/mobile/eas.json`, in `build.preview.env`:
```json
"EXPO_PUBLIC_API_URL": "https://YOUR-NEW-LINK.trycloudflare.com"
```

**For running with `npm start`**, create `frontend/mobile/.env`:
```bash
cd ~/muslim-room/frontend/mobile
echo "EXPO_PUBLIC_API_URL=https://YOUR-NEW-LINK.trycloudflare.com" > .env
```
Don't add `/api/v1` at the end. The app adds it itself.

### c) Build and install the app
```bash
cd ~/muslim-room/frontend/mobile
npm install
eas login
eas build -p android --profile preview
```
Run this inside `frontend/mobile`, not the repo root. When the build finishes,
open the link it prints on your phone and install the APK.

(Expo Go does not work. The app uses Bluetooth for iBeacon.)

## 4. Test iBeacon (Android only)
1. Sign in on the phone (the account must be verified by email).
2. Community tab → create a Majlis → tick **Use an iBeacon for this Majlis**.
   Default values: UUID `f7826da6-4fa2-4e98-8024-bc5b71e0893e`, major `1`, minor `1`.
3. On another device, broadcast the same UUID / major / minor (beacon simulator app or nRF Connect).
4. Turn on Bluetooth and Location, stay on the Home tab, and move close.
   The "You are near a Majlis" banner appears.

## Common problems
| Problem | Fix |
|---|---|
| `eas build` says "Run this command inside a project directory" | `cd frontend/mobile` first |
| App can't reach the backend | The tunnel link changed. Redo step 3 (a) and (b), then rebuild |
| Sign-up gives a 500 error | The backend couldn't send the verification email. Check the SMTP settings in the root `.env` |
| `401` on `/users/me` in the web console | Normal when you're signed out |
| Hydration warning mentioning `bis_skin_checked` | A browser extension (Bitdefender) causes it. Use incognito. It's harmless |
