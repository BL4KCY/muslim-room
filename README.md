<h1 align="center">
  <img src="docs/logo.png" width="72" height="72" align="center" alt="">
  &nbsp;Muslim Room
</h1>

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

<h3 align="center">Listen to the Quran together</h3>

<p align="center">
  An Android app and a website where people build shared playlists<br>
  and vote live for the next recitation, in English and Arabic.
</p>

<p align="center">
  <a href="https://github.com/BL4KCY/muslim-room/releases/latest"><b>📲 Download the app</b></a>
  &nbsp;•&nbsp;
  <a href="#-run-it-on-your-computer"><b>🚀 Run it</b></a>
  &nbsp;•&nbsp;
  <a href="#-use-it-on-a-real-phone"><b>📱 Use a real phone</b></a>
  &nbsp;•&nbsp;
  <a href="#-common-problems"><b>🆘 Get help</b></a>
</p>

---

## 🌙 What it does

<table>
  <tr>
    <td valign="top" width="33%">
      <h3>📣 Majlis</h3>
      <p>Join a live room, suggest a surah and vote. The recitation with the most votes moves to the top for everyone.</p>
    </td>
    <td valign="top" width="33%">
      <h3>🎵 Shared playlists</h3>
      <p>Several people edit the same playlist at the same time.</p>
    </td>
    <td valign="top" width="33%">
      <h3>🔒 Privacy</h3>
      <p>Rooms and playlists are public or private. The owner chooses who can vote or edit.</p>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <h3>📍 Nearby rooms</h3>
      <p>The phone detects an iBeacon and offers the Majlis next to you.</p>
      <p><i>Android only</i></p>
    </td>
    <td valign="top">
      <h3>📥 Offline listening</h3>
      <p>Download 3 recitations for free, or as many as you like on Pro. Pro is a demo: no payment is taken.</p>
      <p><i>Android only</i></p>
    </td>
    <td valign="top">
      <h3>👤 Accounts</h3>
      <p>Sign in with email and password, or with Google.</p>
    </td>
  </tr>
</table>

## 🧩 How it fits together

```mermaid
flowchart LR
  A[Android app<br/>Expo, React Native] --> B
  W[Website<br/>Next.js] --> B
  B[Backend<br/>FastAPI] --> P[(PostgreSQL)]
  B --> R[(Redis)]
```

| Part | Job |
|---|---|
| **Backend** | Decides everything: who you are, what you can see, and how votes are counted |
| **PostgreSQL** | Keeps the data |
| **Redis** | Keeps login sessions, rate limits and live messages |
| **[mp3quran.net](https://www.mp3quran.net)** | Provides the recitations |

## 📲 Install the Android app

1. On your phone, open the **[latest release](https://github.com/BL4KCY/muslim-room/releases/latest)**.
2. Download **muslim-room.apk** and open it.
3. If Android asks, allow your browser to install apps.

**Needs:** Android 7.0 or newer, on a 64-bit ARM phone.

> [!IMPORTANT]
> This is a demo that connects to a developer's computer. While that computer is off, the app
> only shows its offline screen. You can also [use your own server](#-use-it-on-a-real-phone).

## 🚀 Run it on your computer

These steps start the backend and the website on Linux. On Windows, use WSL 2.

### Step 1: Install the tools

| Tool | Used for |
|---|---|
| [Docker](https://docs.docker.com/engine/install/) with Compose | PostgreSQL and Redis |
| [uv](https://docs.astral.sh/uv/getting-started/installation/) | The backend. It also downloads Python 3.14 |
| [Bun](https://bun.sh/docs/installation) and [Node.js](https://nodejs.org) 20.9 or newer | The website and the app |
| `git`, `make`, `openssl` | Already on most systems |

Ports `5432`, `6379`, `8000` and `5173` must be free.

### Step 2: Get the code

```bash
git clone https://github.com/BL4KCY/muslim-room.git
cd muslim-room
```

Run every command below from this folder.

### Step 3: Create your settings

```bash
cp .env.example .env
for n in 1 2 3 4; do sed -i "s/CHANGE_ME_$n/$(openssl rand -hex 32)/g" .env; done
```

This fills in random passwords. You don't need Google or email settings yet.

### Step 4: Start the database and Redis

```bash
docker compose up -d --wait db redis
```

✅ The command ends when both are ready.

### Step 5: Start the backend

```bash
make dev
```

This installs the packages, creates the tables and starts the server. Leave it running.

✅ You see `Application startup complete`, and <http://localhost:8000/docs> shows the API
documentation.

### Step 6: Create test accounts

Open a **second terminal** in the same folder:

```bash
uv run python -m scripts.make_test_users
```

✅ It creates `alice`, `bob` and `carol`, and prints one password for all three. They are
already verified, so you don't need email.

### Step 7: Start the website

```bash
(cd frontend/web && bun install)
make web
```

✅ Open <http://localhost:5173> and sign in as `alice`. Use `localhost`, not `127.0.0.1`.

> [!TIP]
> To see live updates, sign in as `bob` in a private window and open the same Majlis or
> playlist.

### Stop everything

Press `Ctrl+C` in both terminals, then run this. Your data is kept.

```bash
docker compose stop
```

> [!CAUTION]
> To start again from zero, run `docker compose down -v`. It deletes **all** your local data.

## 📱 Use it on a real phone

A phone can't reach `localhost`. [Tailscale](https://tailscale.com) solves this by giving your
computer a fixed HTTPS address.

### First time only

1. **Install Tailscale** on the computer and sign in. Also install `tmux`, `jq` and `curl`.
2. **Allow your user to control it:**
   ```bash
   sudo tailscale set --operator=$USER
   ```
3. **In the Tailscale admin console,** turn on MagicDNS and HTTPS certificates.
4. **In `.env`,** set both of these to your address:
   ```bash
   APP_PUBLIC_URL=https://YOUR-PC.YOUR-TAILNET.ts.net
   GOOGLE_POST_LOGIN_REDIRECT=https://YOUR-PC.YOUR-TAILNET.ts.net
   ```
5. **Install the Android build tools:** JDK 17, and the Android SDK in `~/Android/Sdk`.

<details>
<summary><b>Exact Android packages</b></summary>
<br>

- `platform-tools`
- `platforms/android-37.0`
- `build-tools/37.0.0`
- `ndk/27.1.12297006`

Set `JAVA_HOME` to your JDK 17, or install it with `mise install java@zulu-17`.

</details>

### Choose how to run it

Build the app first, then start everything.

| | 🛠️ Development | 🌍 Public demo |
|---|---|---|
| **1. Build the app** | `make apk` | `make apk-public` |
| **2. Start everything** | `make phone` | `make public` |
| **Who can connect** | Only your Tailscale devices | **Anyone** with the address |
| **The app** | Reloads when you save a file | Works alone, without Tailscale |

**Get the app on your phone:** both builds are sent to it if it is on Tailscale. With
`make public`, you can also download it from
`https://YOUR-PC.YOUR-TAILNET.ts.net/muslim-room.apk`.

**Stop:** `make stop` stops everything and closes the public address.

> [!WARNING]
> Run these commands **without** `sudo`. Expo Go doesn't work, because the app uses Bluetooth.

## 🔧 Optional settings

Restart the backend after you change `.env`.

### Email

Needed for sign-up codes and password resets. Fill in the `SMTP_` settings in `.env`. With
Gmail, use an [app password](https://support.google.com/accounts/answer/185833), not your
normal one.

### Google login

1. In the [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an
   OAuth client of type **Web application**.
2. Put its ID and secret in `.env`.
3. Under **Authorized redirect URIs**, add each address you use, exactly:
   ```text
   http://localhost:8000/api/v1/auth/google/callback
   https://YOUR-PC.YOUR-TAILNET.ts.net/api/v1/auth/google/callback
   ```

## 💻 For developers

### Commands

| Command | What it does |
|---|---|
| **Run** | |
| `make dev` | Update the database and start the backend |
| `make web` | Start the website |
| `make migrate` | Only update the database |
| `make phone` | Start everything for your own phone |
| `make public` | Start everything for the internet |
| `make stop` | Stop `make phone` or `make public` |
| **Check** | |
| `uv run pytest` | Run the backend tests. They don't need Docker |
| `uv run ruff check app tests` | Check the Python code |
| `bunx tsc --noEmit` | Check types, inside `frontend/web` or `frontend/mobile` |
| **Publish** | |
| `make release VERSION=v1.0.0` | Publish the built app on GitHub |

### Guides

<details>
<summary><b>📁 Project structure</b></summary>
<br>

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

</details>

<details>
<summary><b>📝 Change a database model</b></summary>
<br>

1. Change the model, then create the migration:
   ```bash
   uv run alembic revision --autogenerate -m "what changed"
   ```
2. Read the new file in `migrations/versions/`.
3. Run `make migrate`.
4. Commit the file with your change.

Never edit or delete a migration that is already on `main`.

</details>

<details>
<summary><b>📦 Publish a new app version</b></summary>
<br>

1. Change `version` in `frontend/mobile/app.json` and merge it into `main`.
2. Build the app from `main`:
   ```bash
   make apk-public
   ```
3. Publish it, with the same version number:
   ```bash
   make release VERSION=vX.Y.Z
   ```

It shows the release and asks before it uploads anything.

</details>

**Read more:** [Security design and known risks](SECURITY.md) •
[Test iBeacon](frontend/README.md#test-ibeacon)

## 🆘 Common problems

Click a problem to see its fix.

### Starting the backend

<details>
<summary><code>Field required</code></summary>
<br>

A setting is missing from `.env`. Compare it with `.env.example`.

</details>

<details>
<summary><code>password authentication failed for user "postgres"</code></summary>
<br>

The database was created with another password. Restore the old one in `.env`. If you don't need
the data, run `docker compose down -v` to delete it, then start from step 4.

</details>

<details>
<summary><code>port is already allocated</code> or <code>address already in use</code></summary>
<br>

Another program uses that port. Stop it, or run `make stop`.

</details>

<details>
<summary><code>Can't locate revision identified by ...</code></summary>
<br>

Your database comes from an older set of migrations. If you don't need its data, run
`docker compose down -v` to delete it, then start from step 4.

</details>

<details>
<summary><code>could not create unique index "uq_user_email_lower"</code></summary>
<br>

Two accounts in your database use the same email with different capital letters. List them:

```bash
docker exec postgres psql -U postgres -c 'SELECT id, username, email FROM "user" WHERE lower(email) IN (SELECT lower(email) FROM "user" GROUP BY 1 HAVING count(*) > 1)'
```

Delete the one you don't need, then try again. This also deletes its playlists and Majlis:

```bash
docker exec postgres psql -U postgres -c 'DELETE FROM "user" WHERE id = THE_ID'
```

</details>

### Signing in

<details>
<summary>Sign-up fails with a 500 error</summary>
<br>

Email isn't set up. Fill in the [email settings](#email), or use the test accounts.

</details>

<details>
<summary>Google says the app "doesn't comply with OAuth 2.0 policy"</summary>
<br>

Add the exact callback address from [Google login](#google-login).

</details>

### App and website

<details>
<summary>The app only shows the offline screen</summary>
<br>

Its server isn't running, or the app was built for another address.

</details>

<details>
<summary><code>EACCES: permission denied</code> in <code>frontend/web/.next</code></summary>
<br>

A command was run with `sudo`. Delete the build files, then try again without `sudo`:

```bash
sudo rm -rf frontend/web/.next
```

</details>

---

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
