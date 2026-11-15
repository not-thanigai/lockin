#!/usr/bin/env bash
set -Eeuo pipefail

cd "$GITHUB_WORKSPACE"

capture_evidence() {
  adb logcat -d -s AndroidRuntime:E ReactNativeJS:E > "$GITHUB_WORKSPACE/android-smoke-log.txt" 2>/dev/null || true
  adb exec-out screencap -p > "$GITHUB_WORKSPACE/android-smoke.png" 2>/dev/null || true
}
trap capture_evidence EXIT

test -f android/gradlew
test -f android/app/build/outputs/apk/release/app-release.apk
echo "Installing the built Android release APK (debug-signed, embedded JS bundle)."
adb install "$GITHUB_WORKSPACE/android/app/build/outputs/apk/release/app-release.apk"
echo "Downloading the official Maestro installer."
curl --fail --show-error --location --connect-timeout 20 --max-time 180 --retry 2 --retry-delay 5 \
  "https://get.maestro.mobile.dev" -o /tmp/install-maestro.sh
echo "Installing Maestro CLI."
timeout --signal=TERM --kill-after=30s 5m bash /tmp/install-maestro.sh 2>&1 | tee "$GITHUB_WORKSPACE/maestro-install.log"
export PATH="$HOME/.maestro/bin:$PATH"
maestro --version

# Pre-warm the app cold start before the Maestro flow. A loaded emulator
# can take long enough to start React Native that Android kills the
# process for "failed to complete startup"; absorbing that here (with
# retries) and warming the page cache makes the flow's clearState
# relaunch fast and stable.
prewarm_running=1
for attempt in 1 2 3; do
  echo "Pre-warm launch attempt ${attempt}."
  adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true
  timeout 60 adb shell am start -n com.lockin.fitness/.MainActivity >/dev/null 2>&1 || true
  for wait_index in 1 2 3 4 5 6 7 8 9 10 11 12; do
    if adb shell pidof com.lockin.fitness >/dev/null 2>&1; then
      # Give React Native time to finish loading before checking again.
      sleep 15
      if adb shell pidof com.lockin.fitness >/dev/null 2>&1; then
        echo "App process survived the pre-warm launch."
        prewarm_running=0
        break 2
      fi
      # The process died during the settle window; retry from a fresh
      # launch instead of sleeping out the remaining budget.
      break
    fi
    sleep 5
  done
  if [ "$prewarm_running" -ne 0 ]; then
    echo "App was not running after pre-warm attempt ${attempt}."
  fi
done
if [ "$prewarm_running" -ne 0 ]; then
  echo "LOCKIN process never stabilized during pre-warm."
  exit 1
fi
adb shell input keyevent KEYCODE_HOME 2>/dev/null || true
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS >/dev/null 2>&1 || true

maestro_status=0
echo "Running the Maestro Android UI flow."
set +e
# Crash detection after the flow covers the flow window only: a
# pre-warm attempt that crashed was already retried (or failed the
# step with its own evidence captured by the EXIT trap).
adb logcat -c 2>/dev/null || true
timeout --signal=TERM --kill-after=30s 10m maestro test \
  --format=JUNIT \
  --output=maestro-test-results.xml \
  --test-output-dir=maestro-output \
  --debug-output=maestro-debug \
  maestro/foundation-smoke.yaml 2>&1 | tee "$GITHUB_WORKSPACE/maestro-run.log"
maestro_status=${PIPESTATUS[0]}
set -e

capture_evidence
if grep -E "FATAL EXCEPTION|ReactNativeJS:.*(Error|Exception)" android-smoke-log.txt; then
  exit 1
fi
if ! adb shell pidof com.lockin.fitness; then
  echo "LOCKIN process was not running after the Maestro flow."
  maestro_status=1
fi
exit "$maestro_status"
