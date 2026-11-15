# Handoff

Last updated: 2026-11-15.

## Last completed task

Foundation implementation plus independent review/fix cycle for startup initialization, step readings, and editable weight progress. Reviewer confirmed those targeted findings. A second fix pass moved Activity and Dashboard SQL into typed repositories. On 2026-11-15 the user transferred the handoff from Codex to OpenCode; OpenCode took ownership of the phase-01 gate tasks on this branch.

## Current work

- Branch: `codex/phase01-quality`.
- Feature branch is pushed to `origin/codex/phase01-quality`; draft PR #1 is open against `main`.
- Owner: OpenCode (transferred from Codex on user request, 2026-11-15). Working in the original checkout, not a separate worktree, because the previous owner session has ended.
- CI run 42821624609 (PR #1) review: quality passed; emulator-smoke failed. Root cause: the workflow never enabled KVM on the Linux runner, so the emulator ran in software emulation; the app was ANR-killed during startup ("failed to complete startup") and Maestro's 7-second assertion timeout expired while the process was dead. Evidence and analysis are in `docs/testing/reports/2026-11-15-android-smoke.md`.
- Stabilization fix reviewed by an independent review agent (verdict: approved, no P0/P1) and updated with its P2/P3 findings: KVM udev step, `.github/scripts/**` path filters, step/job timeouts 40/85 min, `extendedWaitUntil` timeouts (60/30/60 s) in `maestro/foundation-smoke.yaml`, and a bounded pre-warm launch loop in `.github/scripts/android-smoke.sh`. The x86_64-only Gradle build flag left uncommitted by Codex is included.
- CI lesson (2026-11-15): a docs-only push to PR #1 cancelled the in-flight emulator run (`pull_request` path filters use the cumulative PR diff; `cancel-in-progress` kills the prior run). Batch pushes; never push during a gate run.
- Second CI root cause (2026-11-15, run 43737148375): the debug APK shipped without a JS bundle — the RN Gradle plugin skips bundling for debuggable variants and CI has no Metro. Fix: CI now builds `assembleRelease` (debug-signed by the Expo template, embedded Hermes bundle) and installs `app-release.apk`. Analysis in `docs/testing/reports/2026-11-15-android-smoke.md`.
- Third CI root cause (2026-11-15, run 43740674607 re-run): with edge-to-edge enforced by targetSdk 35, the bottom tab bar overlapped the system nav bar, so Maestro's tab-food tap hit the system back button and backgrounded the app. Fix: `app/(tabs)/_layout.tsx` now uses `useSafeAreaInsets()` to lift the tab bar above the nav bar (also fixes real Android 15 usability). Typecheck and lint pass.
- **Verification gate green (2026-11-15):** emulator-smoke run `43744015498` passed (12m24s, all steps). The full foundation Maestro flow (cold start → "Today" → Food tab → banana 50 g log → "45 / 2300 kcal" → resume after Home → restart) ran on the release APK. All three environment/config root causes are resolved and verified: KVM enablement, release-APK bundling, and safe-area insets for edge-to-edge. FND-001's verification items are closed; QA-001's foundation smoke journey is green. Remaining deferred work is in `docs/TECH_DEBT.md`.
- Fix committed as `f43e400` (`Stabilize Android emulator smoke run`) and pushed to the PR; the post-fix emulator-smoke run is the pending verification gate.
- Model routing verified 2026-11-15 per `docs/workflows/model-routing.md`: session model `opencode/glm-5.3-flash-free` (free, active) used for this work; escalation to a capable paid model is required by routing for AUTH-002, HC-001, and SYNC-001, and after two failed attempts on harder debugging; paid-ID billing on the account is not yet verified.

## Verification evidence

- Fix agent reported `npm run typecheck` passed, `npm test` passed (11 tests), and focused ESLint passed for Activity/Dashboard and their repositories.
- Independent reviewer re-reviewed the DB initialization, step reading, and weight baseline fixes and confirmed those findings resolved.
- Latest local checks: clean `npm ci`, typecheck, ESLint, and Jest passed (4 suites / 12 tests); Expo Android prebuild and `bash ./gradlew --version` from `android/` passed; workflow and Maestro YAML parsed.
- OpenCode session checks on 2026-11-15: typecheck, full lint, Jest (4 suites / 12 tests), `bash -n` on the smoke script, and PyYAML parse of the workflow and flow files all passed. `npx expo export --platform android` passed on Node 22.13.1 (installed to `~/.local/opt/node-v22.13.1-linux-x64` per `.nvmrc`; system Node 18 is unsupported by Expo SDK 58), reproducing the prior session's Hermes bundle hash.
- Native Android build and emulator launch were not run locally; the environment lacks Android SDK/`adb`/Gradle. CI emulator runs are the verification gate.
- Do not report a JS export as APK verification.

## Known issues and blockers

- Full product remains far from the master spec's definition of done; see `CURRENT_STATE.md` and `docs/TECH_DEBT.md`.
- GitHub remote is configured and both branches are pushed. Draft PR #1 is open at `https://github.com/not-thanigai/lockin/pull/1`. Quality checks pass. The emulator-smoke workflow has not yet had a green run; two environment causes were found and fixed (missing KVM; debug APK without JS bundle), and the next run is the gate. See `docs/testing/reports/2026-11-15-android-smoke.md`.
- A GitHub Projects board and branch protection are not configured. The connected GitHub tool set does not expose project-board creation; branch protection still requires repository settings access.
- Android build, emulator and Maestro testing are not available locally.

## Next steps

1. Push the prepared batch (migration runner + release-APK smoke fix + docs) once no emulator run is in flight; watch the new emulator-smoke run and inspect artifacts.
2. Success criteria for the gate: `gradle-build.log` shows `bundleReleaseJsAndAssets`, the screenshot shows the dashboard's "Today" heading, JUnit green. Then close FND-001's verification items.
3. Complete independent review of the phase and close any remaining P0/P1 findings (see `docs/reviews/phase-01-foundation-review.md`; full-project lint is now clean, the P2 direct-SQL / `any` findings remain deferred in `docs/TECH_DEBT.md`).
4. Create a GitHub Projects board and configure branch protection manually when those GitHub settings are available; issue/PR workflows remain usable in the meantime.
5. Resume `AUTH-001` onboarding only after the foundation gate. The user requested a premium onboarding/splash and Google-only sign-in; no credentials are currently configured.

## Resume instructions

Read `AGENTS.md`, `MASTER_SPEC.md`, `CURRENT_STATE.md`, `TASKS.md`, `HANDOFF.md`, the latest `docs/reviews/` report, and `docs/TECH_DEBT.md`. Inspect `git status` before editing. `TASKS.md` records OpenCode as the owner of FND-001 and QA-001 on `codex/phase01-quality`; continue that work or coordinate a handoff before starting elsewhere.
