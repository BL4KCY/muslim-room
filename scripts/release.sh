#!/usr/bin/env bash
# Publish the standalone Android app on GitHub Releases.
#   make apk-public                 build it first
#   make release VERSION=v1.0.0     then publish (asks before uploading)
# Needs the GitHub CLI: gh auth login
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION="${1:-}"
APK=frontend/web/public/muslim-room.apk
MOBILE=(frontend/mobile/App.tsx frontend/mobile/app.json frontend/mobile/assets
  frontend/mobile/package.json frontend/mobile/plugins frontend/mobile/src)

fail() { echo "$1"; exit 1; }

[[ "$VERSION" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail "Use: make release VERSION=v1.0.0"
APP_VERSION="$(jq -r .expo.version frontend/mobile/app.json)"
[ "$VERSION" = "v$APP_VERSION" ] ||
  fail "frontend/mobile/app.json says $APP_VERSION. Change it and rebuild, or use VERSION=v$APP_VERSION."
[ -z "$(git status --porcelain)" ] || fail "Commit your changes first."
git fetch -q origin
git merge-base --is-ancestor HEAD origin/main || fail "Merge this commit into main first."
[ -f "$APK" ] || fail "No app found. Run: make apk-public"
[ "$(stat -c %Y "$APK")" -ge "$(git log -1 --format=%ct -- "${MOBILE[@]}")" ] ||
  fail "The mobile code changed after this app was built. Run: make apk-public"
gh auth status >/dev/null 2>&1 || fail "Run first: gh auth login"
if gh release view "$VERSION" >/dev/null 2>&1; then
  fail "$VERSION already exists."
fi

SERVER="$(unzip -p "$APK" assets/index.android.bundle |
  grep -aoE 'https://[a-z0-9.-]+\.ts\.net' | sort -u)"
[ -n "$SERVER" ] || fail "No Tailscale server address found in the app."

DIR="$(mktemp -d)"
trap 'rm -rf "$DIR"' EXIT
cp "$APK" "$DIR/muslim-room.apk"
(cd "$DIR" && sha256sum muslim-room.apk > muslim-room.apk.sha256)
cat > "$DIR/notes.md" <<NOTES
## Install on Android

1. Download **muslim-room.apk** below on your phone.
2. Open it. If Android asks, allow your browser to install apps.
3. Open **Muslim Room** and create an account.

It needs Android 7.0 or newer on a 64-bit ARM phone, which covers most recent phones.

## Before you install

- This demo build connects to \`$SERVER\`. While that server is off, the app only shows its offline screen.
- Android warns about an unknown source because the app is not on the Play Store.
- If you have a version signed by someone else, uninstall it first. This deletes its downloads.

## Check the download (optional)

Put both files in one folder and run \`sha256sum -c muslim-room.apk.sha256\`.
NOTES

echo "=== Muslim Room $VERSION, commit $(git rev-parse --short HEAD) ==="
cat "$DIR/notes.md"
echo "=== Files: muslim-room.apk ($(du -h "$APK" | cut -f1)), muslim-room.apk.sha256 ==="
read -rp "Publish this for everyone to see? [y/N] " answer
[[ "$answer" =~ ^[Yy]$ ]] || fail "Nothing was published."

gh release create "$VERSION" "$DIR/muslim-room.apk" "$DIR/muslim-room.apk.sha256" \
  --target "$(git rev-parse HEAD)" --title "Muslim Room $VERSION" --notes-file "$DIR/notes.md"
