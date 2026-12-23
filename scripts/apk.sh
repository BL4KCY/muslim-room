#!/usr/bin/env bash
# Build the development APK on this PC and send it to the phone over Tailscale.
# Needs JDK 17 (mise install java@zulu-17) and the Android SDK in ~/Android/Sdk.
set -euo pipefail
cd "$(dirname "$0")/../frontend/mobile"

JAVA_HOME="${JAVA_HOME:-$(mise where java@zulu-17)}"
ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
export JAVA_HOME ANDROID_HOME
APK=android/app/build/outputs/apk/debug/app-debug.apk

bun install
bunx expo prebuild -p android --no-install
# arm64 only: real phones don't need the emulator versions.
(cd android && ./gradlew :app:assembleDebug \
  -PreactNativeArchitectures=arm64-v8a --max-workers=8)

PHONE="$(tailscale status --json | jq -r \
  '[.Peer[] | select(.OS == "android" and .Online)][0].TailscaleIPs[0] // empty')"
if [ -z "$PHONE" ]; then
  echo "Phone offline. Turn on Tailscale there, then run make apk again."
  echo "APK: $PWD/$APK"
  exit 1
fi
tailscale file cp --name muslim-room.apk "$APK" "$PHONE:"
echo "Sent. Open the Tailscale notification on your phone to install it."
