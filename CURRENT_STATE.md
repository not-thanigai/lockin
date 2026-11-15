# Current state

Last updated: 2026-11-15.

## Repository

- Local Git repository: `work/lockin/`.
- Current branch: `codex/phase01-quality`.
- Ownership of the phase-01 gate tasks (FND-001, QA-001) transferred from Codex to OpenCode on user request, 2026-11-15; see `TASKS.md`.
- GitHub repository: `not-thanigai/lockin` (public), with `origin` configured. `main` and `codex/phase01-quality` are pushed; draft PR #1 is open.
- CI status: quality workflow passes. Emulator-smoke has had three environment/config root causes, all fixed: (1) run 42821624609 — missing KVM → startup ANR; (2) run 43737148375 — debug APK without JS bundle → now builds `assembleRelease`; (3) run 43740674607 re-run — tab bar overlapped the system nav bar (edge-to-edge) → Maestro's tab tap hit back; fixed via safe-area insets in `app/(tabs)/_layout.tsx`. The next run is the verification gate. See `docs/testing/reports/2026-11-15-android-smoke.md`.
- A versioned forward-only SQLite migration runner (`src/migrations.ts`) now handles schema upgrades with transactional, idempotent migrations and tests (5 suites / 18 tests). A real upgrade from a pre-runner database still needs on-device verification before the first released schema change.
- A GitHub Projects board is not configured; the current tool connection exposes repository/issue/PR actions but no Projects creation action.
- Inspect `git status` before continuing; the session ends with committed work when possible.

## Completed in the application

- Expo SDK 58 / React Native app with dark five-tab navigation.
- Local SQLite schema and estimated reference foods with raw/cooked labels.
- Dashboard, food search/logging for historical dates, custom foods, hydration, manual activity and workout logs, weight entries, editable profile targets, inventory and prep tasks.
- Step readings use latest daily counter reading; weight-goal progress uses editable profile values.
- Dashboard and activity screen data moved into typed repositories.

## Partially completed / not complete

- Google sign-in, onboarding, recipes, weekly bulk food logging, meal planning, generated grocery lists, workouts with sets, encrypted photos, Health Connect, notifications, encrypted Drive backup/restore, export, and automation are not implemented.
- SQLite schema changes are now handled by the versioned forward-only migration runner (`src/migrations.ts`); on-device upgrade verification from a pre-runner database remains open before the first released schema change.
- No successful Android emulator UI run has been recorded yet; the last two runs failed for environment/config reasons (missing KVM; debug APK without JS bundle), both fixed (see the 2026-11-15 report).
- No on-device performance measurements have been collected.

## Latest checks

- OpenCode session (2026-11-15): `npm run typecheck`, `npm run lint`, `npm test` (5 suites / 18 tests) passed; `bash -n` on `.github/scripts/android-smoke.sh` and PyYAML parse of the workflow and Maestro flow passed after the release-APK switch.
- `npm ci` was not rerun this session; the previous Codex session recorded a clean `npm ci` pass and `node_modules` is present and consistent with the lockfile.
- Android build is unavailable locally: Java exists, but Android SDK / `adb` / Gradle are not installed. CI emulator runs are the Android verification gate.

See `HANDOFF.md`, `docs/TECH_DEBT.md`, `docs/reviews/`, and `docs/workflows/` before resuming.
