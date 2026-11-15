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
| `bash -n .github/scripts/android-smoke.sh` | Passed | Shell syntax check after pre-warm edit |
| YAML parse: workflow + `maestro/foundation-smoke.yaml` | Passed | PyYAML parse (workflow 1 doc, flow 2 docs) |
| `npm run typecheck` | Passed | Unchanged app code; recorded for the gate |
| `npm run lint` | Passed | Full-project ESLint clean |
| `npm test` | Passed | 4 suites / 12 tests |
| `npx expo export --platform android` | Passed | Node 22.13.1 (per `.nvmrc`, installed to `~/.local/opt/node-v22.13.1-linux-x64`); bundle `entry-86105343da34bb28fb71cf898932ef83.hbc` matches the previous session's hash |
| Android emulator / Maestro locally | Not available | Environment lacks Android SDK / KVM tooling |

## Failure analysis of run 42821624609

- The `Build Android debug APK` step passed (30-minute budget, x86_64-only native build).
- Maestro installed and the flow started; `foundation-smoke` failed after 2m 2s on `Assertion is false: "Today" is visible` (default 7-second assertion timeout).
- Device logcat: emulator boot took ~367 s; `/proc/pressure/cpu` showed `some avg10=86.9` during app startup; `system_server` 34% + `com.android.systemui` 13% + `dev.mobile.maestro` 12% CPU; kernel time 59%.
- `ANR in com.lockin.fitness — Reason: Process failed to complete startup`, then `Killing 3484:com.lockin.fitness (adj 0): bg anr` while React Native native libraries were still being loaded. The process was killed before any JS could render; the screenshot shows the home screen with a `System UI isn't responding` dialog.
- The workflow never enabled KVM for the Linux runner. `reactivecircus/android-emulator-runner` documents that a udev rule step is required on Linux; without it the emulator falls back to software emulation, which matches the boot time and CPU thrash.
- Conclusion: environment problem, not an app defect. No `FATAL EXCEPTION` or JS error was present.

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

## Failures and follow-up

- The next emulator-smoke run is the verification gate; this report must be updated with its result.
- If KVM is still unavailable on the runner, follow-up options are a lighter API-level image (e.g. API 30/33) or a smaller hardware profile; do not mask the issue by retrying indefinitely.

## Screenshots and logs

- `android-smoke-42821624609` artifact (PR #1, run 42821624609): `android-smoke.png` (System UI ANR dialog on home screen), `maestro-output/.../foundation-smoke/logs/device-logcat.txt` (startup ANR trace), `maestro-output/.../foundation-smoke/logs/maestro.log`, `gradle-build.log`, `maestro-test-results.xml`.

## Known limitations

- Physical-device usability is untested.
- A passing JS export or local Gradle version check is not evidence of an APK or emulator run; only a green emulator-smoke workflow with reviewed artifacts counts.
- The dashboard renders only after local storage initialization; if startup ever legitimately fails, the flow's retry state (not "Today") is expected and the smoke flow would need an explicit error-state journey.
