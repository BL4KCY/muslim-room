<h1 align="center">Muslim Room</h1>

<p align="center">
  <img src="https://img.shields.io/badge/Python_3.14-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.14">
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/PostgreSQL_14-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL 14">
  <img src="https://img.shields.io/badge/Redis_8-FF4438?style=for-the-badge&logo=redis&logoColor=white" alt="Redis 8">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js_16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white" alt="Next.js 16">
  <img src="https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Tailwind_CSS_3-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS 3">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React_Native_0.88-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React Native 0.88">
  <img src="https://img.shields.io/badge/Expo_58-000020?style=for-the-badge&logo=expo&logoColor=white" alt="Expo 58">
  <img src="https://img.shields.io/badge/Android-34A853?style=for-the-badge&logo=android&logoColor=white" alt="Android">
  <img src="https://img.shields.io/badge/Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker">
  <img src="https://img.shields.io/badge/Tailscale-242424?style=for-the-badge&logo=tailscale&logoColor=white" alt="Tailscale">
</p>

Listen to the Quran together. Muslim Room is an Android app and a website where people
build shared playlists and vote live for the next recitation, in English and Arabic.

**[Download the Android app](https://github.com/BL4KCY/muslim-room/releases/latest)** ·
[Run it on your computer](#run-it-on-your-computer) ·
[Common problems](#common-problems)

## What it does

- **Majlis (live rooms):** suggest a surah and vote. The recitation with the most votes
  moves to the top for everyone, live.
- **Shared playlists:** several people edit the same playlist at the same time.
- **Privacy:** rooms and playlists are public or private. The owner chooses who can vote
  or edit.
- **Nearby rooms (Android):** the phone detects an iBeacon and offers the Majlis next to you.
- **Offline listening (Android):** download recitations: 3 on the free plan, unlimited on Pro.
  Pro is a demo: no payment is taken.
- **Accounts:** email and password, or Google.

## How it fits together

```mermaid
flowchart LR
  A[Android app<br/>Expo, React Native] --> B
  W[Website<br/>Next.js] --> B
  B[Backend<br/>FastAPI] --> P[(PostgreSQL)]
  B --> R[(Redis)]
```

The backend decides everything: who you are, what you can see, and how votes are counted.
PostgreSQL keeps the data. Redis keeps login sessions, rate limits and live messages.
The recitations themselves come from [mp3quran.net](https://www.mp3quran.net).

## Install the Android app

1. On your phone, open the [latest release](https://github.com/BL4KCY/muslim-room/releases/latest).
2. Download **muslim-room.apk** and open it.
3. If Android asks, allow your browser to install apps.

It needs Android 7.0 or newer on a 64-bit ARM phone.

> [!IMPORTANT]
> This is a demo. The app connects to a server on a developer's computer, so it only shows
> its offline screen while that server is off. To use your own server, see
> [Use it on a real phone](#use-it-on-a-real-phone).

## Run it on your computer

These steps start the backend and the website. They are written for Linux; on Windows, use
WSL 2.

### 1. Install the tools

| Tool | Used for |
|---|---|
| [Docker](https://docs.docker.com/engine/install/) with Compose | PostgreSQL and Redis |
| [uv](https://docs.astral.sh/uv/getting-started/installation/) | The backend. It also downloads Python 3.14 |
| [Bun](https://bun.sh/docs/installation) and [Node.js](https://nodejs.org) 20.9 or newer | The website and the app |
| `git`, `make`, `openssl` | Already on most systems |

Ports 5432, 6379, 8000 and 5173 must be free.

### 2. Get the code

```bash
git clone https://github.com/BL4KCY/muslim-room.git
cd muslim-room
```

Run every command below from this folder.

### 3. Create your settings

```bash
cp .env.example .env
for n in 1 2 3 4; do sed -i "s/CHANGE_ME_$n/$(openssl rand -hex 32)/g" .env; done
```

This fills in random passwords. You don't need Google or email settings yet.

### 4. Start the database and Redis

```bash
docker compose up -d --wait db redis
```

This returns when the database is ready.

### 5. Start the backend

```bash
make dev
```

This installs the packages, creates the tables and starts the server. Wait for
`Application startup complete`, then open <http://localhost:8000/docs>: you should see the
API documentation.

### 6. Create test accounts

In a **second terminal**:

```bash
uv run python -m scripts.make_test_users
```

It creates `alice`, `bob` and `carol`, and prints one password for all three. They are
already verified, so you don't need email.

### 7. Start the website

```bash
(cd frontend/web && bun install)
make web
```

Open <http://localhost:5173> (not `127.0.0.1`) and sign in as `alice`. To see live updates,
sign in as `bob` in a private window and open the same Majlis or playlist.

### Stop

Press `Ctrl+C` in both terminals, then run `docker compose stop`. Your data is kept. To
delete **all** of it and start again:

```bash
docker compose down -v
```

## Use it on a real phone

A phone can't reach `localhost`, so the project uses [Tailscale](https://tailscale.com),
which gives your computer a fixed HTTPS address.

1. Install Tailscale on the computer, sign in, and run `sudo tailscale set --operator=$USER`.
   Also install `tmux`, `jq` and `curl`.
2. In the Tailscale admin console, turn on **MagicDNS** and **HTTPS certificates**.
3. In `.env`, set `APP_PUBLIC_URL` and `GOOGLE_POST_LOGIN_REDIRECT` to
   `https://YOUR-PC.YOUR-TAILNET.ts.net`.
4. Install JDK 17 and the Android SDK in `~/Android/Sdk`. The build needs these packages:
   `platform-tools`, `platforms/android-37.0`, `build-tools/37.0.0` and `ndk/27.1.12297006`.
   Set `JAVA_HOME` to the JDK, or install it with `mise install java@zulu-17`.

Then choose one:

| | Development | Public demo |
|---|---|---|
| **Build the app** | `make apk` | `make apk-public` |
| **Start everything** | `make phone` | `make public` |
| **Who can connect** | Only your Tailscale devices | **Anyone** with the address |
| **The app** | Reloads when you save a file | Works alone, without Tailscale |

Both builds are sent to your phone if it is on Tailscale. `make public` also offers the app at
`https://YOUR-PC.YOUR-TAILNET.ts.net/muslim-room.apk`. Build the app before you start.

Run these commands **without** `sudo`. `make stop` stops everything and closes the public
address. Expo Go doesn't work, because the app uses Bluetooth.

## Optional settings

After changing `.env`, restart the backend.

**Email**, for sign-up codes and password resets: fill in the `SMTP_` settings. With Gmail,
use an [app password](https://support.google.com/accounts/answer/185833), not your normal one.

**Google login:** create an OAuth client of type *Web application* in the
[Google Cloud Console](https://console.cloud.google.com/apis/credentials), and put its ID and
secret in `.env`. Under **Authorized redirect URIs**, add each address you use, exactly:

```text
http://localhost:8000/api/v1/auth/google/callback
https://YOUR-PC.YOUR-TAILNET.ts.net/api/v1/auth/google/callback
```

## For developers

| Command | What it does |
|---|---|
| `make dev` | Update the database and start the backend |
| `make web` | Start the website |
| `make migrate` | Only update the database |
| `make phone` / `make public` | Start everything for a phone, or for the internet |
| `make stop` | Stop what those two started |
| `make release VERSION=v1.0.0` | Publish the built app on GitHub |
| `uv run pytest` | Run the backend tests. They don't need Docker |
| `uv run ruff check app tests` | Check the Python code |
| `bunx tsc --noEmit` | Check types, inside `frontend/web` or `frontend/mobile` |

```text
app/               Backend
  core/            Settings, security, sessions, rate limits, logs
  modules/         One folder per feature: auth, users, playlists, trackvote, beacons...
frontend/web/      Website
frontend/mobile/   Android app
migrations/        Database changes (Alembic)
scripts/           Phone, app build, release and test account scripts
tests/             Backend tests
```

**Changing a database model:** run `uv run alembic revision --autogenerate -m "what changed"`,
read the new file in `migrations/versions/`, then run `make migrate`. Commit the file with your
change. Never edit or delete a migration that is already on `main`.

**Publishing a new app version:** change `version` in `frontend/mobile/app.json`, merge it into
`main`, run `make apk-public`, then `make release VERSION=vX.Y.Z`. It shows the release and asks
before it uploads anything.

More: [security design and known risks](SECURITY.md) ·
[testing iBeacon](frontend/README.md#test-ibeacon)

## Common problems

| Problem | Fix |
|---|---|
| `Field required` when the backend starts | A setting is missing from `.env`. Compare it with `.env.example` |
| `password authentication failed for user "postgres"` | The database was created with another password. Restore the old one in `.env`, or delete all data with `docker compose down -v` |
| `port is already allocated` or `address already in use` | Another program uses that port. Stop it, or run `make stop` |
| `Can't locate revision identified by ...` | Your database comes from an older set of migrations. If you don't need its data, run `docker compose down -v` and start from step 4 |
| Sign-up fails with a 500 error | Email isn't set up. Fill in the `SMTP_` settings, or use the test accounts |
| Google says the app "doesn't comply with OAuth 2.0 policy" | Add the exact callback address from [Optional settings](#optional-settings) |
| The app only shows the offline screen | Its server isn't running, or the app was built for another address |
| `EACCES: permission denied` in `frontend/web/.next` | A command was run with `sudo`. Run `sudo rm -rf frontend/web/.next`, then try again without `sudo` |

<h2 align="center">✨ Contributors ✨</h2>

<p align="center">The team behind Muslim Room</p>

<table align="center">
  <tr>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/BL4KCY"><img src="https://github.com/BL4KCY.png?size=240" width="120" height="120" alt="Mustapha Elfersioui"></a><br>
      <h3>Mustapha Elfersioui</h3>
      <a href="https://github.com/BL4KCY"><code>@BL4KCY</code></a><br><br>
      <img src="https://img.shields.io/badge/Backend-Accounts_and_security-2ea44f?style=flat-square&logo=fastapi&logoColor=white" alt="Backend: Accounts and security">
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/red2i13"><img src="https://github.com/red2i13.png?size=240" width="120" height="120" alt="Reda Benmakhlouf"></a><br>
      <h3>Reda Benmakhlouf</h3>
      <a href="https://github.com/red2i13"><code>@red2i13</code></a><br><br>
      <img src="https://img.shields.io/badge/Backend-Live_features-d73a49?style=flat-square&logo=redis&logoColor=white" alt="Backend: Live features">
    </td>
    <td align="center" valign="top" width="33%">
      <a href="https://github.com/sakumo21"><img src="https://github.com/sakumo21.png?size=240" width="120" height="120" alt="Ziad EL HACHIMI"></a><br>
      <h3>Ziad EL HACHIMI</h3>
      <a href="https://github.com/sakumo21"><code>@sakumo21</code></a><br><br>
      <img src="https://img.shields.io/badge/Frontend-Website_and_Android_app-0969da?style=flat-square&logo=react&logoColor=white" alt="Frontend: Website and Android app">
    </td>
  </tr>
  <tr>
    <td valign="top">
      🔐 Sign-up, login and Google login<br>
      ✉️ Email codes and password reset<br>
      👤 Sessions and user profiles<br>
      📡 iBeacon API and first migration setup<br>
      🛡️ Security fixes and action logs<br>
      🧪 Most backend tests<br>
      🚀 Phone and release scripts
    </td>
    <td valign="top">
      🎵 Shared playlists<br>
      🗳️ Majlis voting<br>
      ⚡ Live updates with WebSocket and Redis<br>
      ⭐ Free and Pro plans<br>
      🗄️ Database migrations<br>
      🧪 Tests for these features
    </td>
    <td valign="top">
      🎨 Design and screens for both apps<br>
      🔌 Connection to the API<br>
      📥 Offline listening<br>
      👥 Community and playlist screens<br>
      📍 iBeacon detection on the phone
    </td>
  </tr>
</table>
