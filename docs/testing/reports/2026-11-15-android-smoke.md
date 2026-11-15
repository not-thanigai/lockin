# Android emulator smoke investigation and stabilization

- Date: 2026-11-15
- Commit: fix prepared on top of `6c93031` (ownership transferred from Codex to OpenCode on user request)
- Branch: `codex/phase01-quality`
- Build identifier: CI run `42821624609` (PR #1 check run) APK artifact reviewed
- Environment (OS / Node / Java / Android API / device): GitHub-hosted `ubuntu-latest` runner; emulator API 35 / x86_64 / Pixel 6 profile; Maestro CLI 2.12.1 on emulator. No local Android SDK, emulator, `adb`, or Gradle in the OpenCode environment.
- Final status: Partial — failure root-caused, stabilization fix pushed; the next workflow run is the verification gate.

## Checks

| Command or flow | Result | Notes / artifact |
|---|---|---|
| CI quality workflow (run 42821624589) | Passed | npm ci, typecheck, lint, tests on PR #1 |
| CI emulator-smoke workflow (run 42821624609) | Failed | APK build step passed; Maestro step failed |
| Artifact review (`android-smoke-42821624609`) | Done | Screenshot, device logcat, maestro logs, APK reviewed |
| Artifact review (`android-smoke-43737148375`) | Done | Screenshot (bundle error screen), device logcat, maestro logs, `gradle-build.log` (no JS-bundle task) reviewed |
| `bash -n .github/scripts/android-smoke.sh` | Passed | Shell syntax check after pre-warm edit |
| YAML parse: workflow + `maestro/foundation-smoke.yaml` | Passed | PyYAML parse (workflow 1 doc, flow 2 docs) |
| `npm run typecheck` | Passed | Unchanged app code; recorded for the gate |
| `npm run lint` | Passed | Full-project ESLint clean |
| `npm test` | Passed | 5 suites / 18 tests (migration runner suite added 2026-11-15) |
| `npx expo export --platform android` | Passed | Node 22.13.1 (per `.nvmrc`, installed to `~/.local/opt/node-v22.13.1-linux-x64`); bundle `entry-86105343da34bb28fb71cf898932ef83.hbc` matches the previous session's hash |
| Android emulator / Maestro locally | Not available | Environment lacks Android SDK / KVM tooling |

## Failure analysis of run 42821624609

- The `Build Android debug APK` step passed (30-minute budget, x86_64-only native build).
- Maestro installed and the flow started; `foundation-smoke` failed after 2m 2s on `Assertion is false: "Today" is visible` (default 7-second assertion timeout).
- Device logcat: emulator boot took ~367 s; `/proc/pressure/cpu` showed `some avg10=86.9` during app startup; `system_server` 34% + `com.android.systemui` 13% + `dev.mobile.maestro` 12% CPU; kernel time 59%.
- `ANR in com.lockin.fitness — Reason: Process failed to complete startup`, then `Killing 3484:com.lockin.fitness (adj 0): bg anr` while React Native native libraries were still being loaded. The process was killed before any JS could render; the screenshot shows the home screen with a `System UI isn't responding` dialog.
- The workflow never enabled KVM for the Linux runner. `reactivecircus/android-emulator-runner` documents that a udev rule step is required on Linux; without it the emulator falls back to software emulation, which matches the boot time and CPU thrash.
- Conclusion: environment problem, not an app defect. No `FATAL EXCEPTION` or JS error was present.

## Failure analysis of run 43737148375 (KVM-fix verification gate)

- The KVM fix worked: the emulator booted quickly and the bounded pre-warm launch survived on attempt 1 (~20 s), printing `App process survived the pre-warm launch.`
- The Maestro flow then failed after ~64 s on `Assertion is false: "Today" is visible` (the first 60-second `extendedWaitUntil` expired).
- Screenshot `step-004-assertCondition-Today.png` shows React Native's error screen: `Unable to load script. Make sure you're running Metro or that your bundle 'index.android.bundle' is packaged correctly for release` (`loadJSBundleFromAssets` failure).
- Root cause (verified against the generated `android/app/build.gradle` and `gradle-build.log`): the React Native Gradle plugin skips JS bundling for debuggable variants — the template's `/* Variants */` block documents `debuggableVariants` defaulting to `["debug"]`, and the build log contains `Task :app:assembleDebug` with **no `bundleDebugJsAndAssets` task**. CI has no Metro server, so the debug APK booted without any JavaScript. The first run's startup ANR had masked this.
- Conclusion: again a CI artifact/config problem, not an app defect — the installed APK was never the artifact the flow was written for.
- Fix: the workflow now builds `assembleRelease` (step renamed `Build Android release APK`, same x86_64-only flag). The generated release build type is debug-signed by the Expo template (`signingConfig signingConfigs.debug`, minify off by default), so `app-release.apk` installs with plain `adb install` and embeds the Hermes bundle via `bundleReleaseJsAndAssets`. The smoke script and artifact upload now use `android/app/build/outputs/apk/release/app-release.apk`.
- New limitation: in release builds, JS `console.*` output may not reach logcat's `ReactNativeJS` tag, so the post-flow JS-error grep is weaker than in debug builds; the gate relies on the flow's assertions, `AndroidRuntime:E` crash capture, and the post-flow process check.

## Stabilization changes

- Workflow: added the KVM udev-rule step (`Enable KVM group perms`) before the emulator step.
- Workflow: added `.github/scripts/**` to the push/pull-request path filters (review P2: a script-only fix previously would not have re-triggered CI).
- Workflow: emulator step timeout 30 → 40 minutes and job timeout 70 → 85 minutes (review P2: pre-warm worst case plus the 10-minute Maestro budget could previously exceed the step budget and kill the evidence trap).
- Maestro flow: the three `assertVisible: "Today"` checks after cold/resumed launches now use `extendedWaitUntil` (60 s / 30 s / 60 s) so slow-but-alive startups are waited for instead of asserted against a 7-second budget.
- Smoke script: added a bounded pre-warm launch (up to 3 attempts; the inner loop breaks as soon as a launched process dies so attempts don't sleep out the full budget; the step fails early with evidence if the process never stabilizes) before Maestro, plus a HOME press and best-effort system-dialog dismissal so the flow's `clearState: true` relaunch starts from a quiet system with warm page caches.
- Smoke script: the logcat buffer is cleared just before the flow so post-flow crash detection covers the flow window only (review P3); a crashing pre-warm attempt is retried or fails the step with its own captured evidence.
- Kept the x86_64-only `reactNativeArchitectures` build flag (uncommitted change from the previous Codex session) so the APK only builds the emulator's ABI.

## Independent review

A separate OpenCode review agent inspected the actual diff on 2026-11-15 and verified the shell guards, YAML validity, `extendedWaitUntil` schema, KVM step necessity, artifact list, and Maestro selector/app source alignment. Verdict: **approved** (no P0/P1). Both P2 findings (paths filter gap; step-timeout/evidence budget) and two P3s (dead-process wait; crash-window scoping) were fixed in this change set. Remaining accepted P3 notes: the `pidof`-based pre-warm check proves the process is alive but not that UI rendered (mitigated by the flow's `clearState` relaunch), and `assertVisible: "Banana · 50 g"` still uses the 7-second default — convert it to `extendedWaitUntil` only if the next run flakes there.

## Remote run history

- Emulator run 42821624609 (analysis above): failed at the Maestro step with the startup ANR.
- Emulator run 43736769918 (fix commit `f43e400`): **cancelled after 4 minutes** by the concurrency group when a later push re-queued the workflow. Cause: `pull_request` path filters evaluate the cumulative PR diff, so every push to PR #1 re-queues the emulator run and `cancel-in-progress` kills the in-flight one — a docs-only push (`e53f0c3`) did this. Push discipline going forward: batch changes and push once; never push while a gate run is in flight.
- Emulator run 43737148375 (head `e53f0c3`): failed at the Maestro step — KVM and pre-warm worked, but the debug APK shipped without a JS bundle (analysis above). Fixed by the release-APK build switch; the next run is the gate.

## Failures and follow-up

- The next emulator-smoke run is the verification gate for both fixes (KVM and the release-APK build); this report must be updated with its result.
- Success criteria for the next run: `gradle-build.log` contains `Task :app:bundleReleaseJsAndAssets`, the screenshot shows the dashboard's "Today" heading, and the JUnit result is green.
- If `bundleReleaseJsAndAssets` is still missing from the build log, the bundling assumption is wrong — investigate the release variant config before further retries.

## Screenshots and logs

- `android-smoke-42821624609` artifact (PR #1, run 42821624609): `android-smoke.png` (System UI ANR dialog on home screen), `maestro-output/.../foundation-smoke/logs/device-logcat.txt` (startup ANR trace), `maestro-output/.../foundation-smoke/logs/maestro.log`, `gradle-build.log`, `maestro-test-results.xml`.
- `android-smoke-43737148375` artifact (PR #1, run 43737148375): `maestro-output/.../step-004-assertCondition-Today.png` (RN "Unable to load script" error screen), `gradle-build.log` (`assembleDebug` with no JS-bundle task), device logcat, maestro logs.

## Review coverage note

The KVM fix (commit `f43e400`) was independently reviewed and approved (no P0/P1) — see the "Independent review" section above. The migration runner (`src/migrations.ts`) was independently reviewed and approved (no P0/P1) before the P2/P3 fixes below were applied; those fixes are mechanical and verified by the local gate (typecheck, lint, 5 suites / 18 tests). The release-APK smoke switch in this batch could not be reviewed by the free review agent (usage limit reached); it is small and was verified against the actual generated `android/app/build.gradle` (release build type uses `signingConfig signingConfigs.debug`, minify off by default) and the run's `gradle-build.log` (no `bundleDebugJsAndAssets` task, confirming the root cause).

## Known limitations

- Physical-device usability is untested.
- A passing JS export or local Gradle version check is not evidence of an APK or emulator run; only a green emulator-smoke workflow with reviewed artifacts counts.
- The dashboard renders only after local storage initialization; if startup ever legitimately fails, the flow's retry state (not "Today") is expected and the smoke flow would need an explicit error-state journey.
