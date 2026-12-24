#!/usr/bin/env bash
# Build the Android app on this PC and send it to the phone over Tailscale.
#   make apk         development app: loads its code from `make phone`
#   make apk-public  standalone app: works anywhere while `make public` runs
# Needs JDK 17 (mise install java@zulu-17) and the Android SDK in ~/Android/Sdk.
set -euo pipefail
cd "$(dirname "$0")/../frontend/mobile"
if [ "$(id -u)" = 0 ]; then
  echo "Run this without sudo: root-owned files break the next build."
  exit 1
fi
MODE="${1:-dev}"

JAVA_HOME="${JAVA_HOME:-$(mise where java@zulu-17)}"
ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export JAVA_HOME ANDROID_HOME
OUT=android/app/build/outputs/apk

if [ "$MODE" = public ]; then
  HOST="$(tailscale status --json | jq -r '.Self.DNSName | rtrimstr(".")')"
  export EXPO_PUBLIC_API_URL="https://$HOST"
  TASK=assembleRelease
  APK="$OUT/release/app-release.apk"
  # Expo may reuse compiled code that holds another address.
  rm -rf "${TMPDIR:-/tmp}/metro-cache" android/app/build/generated/assets
else
  TASK=assembleDebug
  APK="$OUT/debug/app-debug.apk"
fi

bun install
bunx expo prebuild -p android --no-install
# arm64 only: real phones don't need the emulator versions.
(cd android && ./gradlew ":app:$TASK" \
  -PreactNativeArchitectures=arm64-v8a --max-workers=8)

if [ "$MODE" = public ]; then
  # Not `grep -q`: it stops early, which pipefail reports as a failure.
  if ! unzip -p "$APK" assets/index.android.bundle | grep -aF "$HOST" >/dev/null; then
    echo "The app does not contain $HOST. Not sharing it."
    exit 1
  fi
  cp "$APK" ../web/public/muslim-room.apk
  echo "Download link after 'make public': https://$HOST/muslim-room.apk"
fi

PHONE="$(tailscale status --json | jq -r \
  '[.Peer[] | select(.OS == "android" and .Online)][0].TailscaleIPs[0] // empty')"
if [ -z "$PHONE" ]; then
  echo "Phone offline, so the app was not sent."
  echo "APK: $PWD/$APK"
  # The download link is enough for the public app.
  [ "$MODE" = public ] && exit 0 || exit 1
fi
tailscale file cp --name muslim-room.apk "$APK" "$PHONE:"
echo "Sent. Open the Tailscale notification on your phone to install it."
