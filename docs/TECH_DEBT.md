# Technical debt and release blockers

## P1 — Release blockers

- **Native Android build unverified:** no Android SDK, emulator, `adb`, or generated APK in the environment. Build on an Android-enabled machine before distribution.
- **Requested product scope incomplete:** recipes, meal planning, bulk retrospective logging, workouts with sets, measurement/photo protection, reminders, Health Connect, secure Drive backup / restore, data export, and automation are not implemented. See `STATUS.md`.
- **Data provenance:** seeded nutrition values are estimates and not independently reconciled against the source record. Replace / verify the seed set before presenting it as authoritative.

## P1 — Release blockers (resolved since first assessment, kept visible until verified on device)

- **Database upgrades:** a forward-only migration runner with transactional application, version tracking, and tests now exists (`src/migrations.ts`, `src/__tests__/migrations.test.ts`, 2026-11-15). Before the first released schema change, verify a real upgrade path on device from a pre-runner database.

## P2 — Architecture / workflow

- Route screen modules still combine loading, validation, business calls, and view markup in single files. Split reusable field/list pieces as workflows grow. (Re-verified 2026-11-15: no SQL or `any` remains in screens — that earlier debt is closed; screens live in `app/` and all SQL is confined to the six typed repositories.)
- Per-screen recoverable states exist on dashboard, food, progress, and activity; audit the remaining screens (prep, custom food, settings) for the same loading / error consistency and preserve entered values on storage errors.
- Food entry supports grams only; add ml, servings, custom units, favorites, saved meals, and edit/delete with snapshot-preserving updates.
- The app currently has no offline conflict model because there is no synchronization layer yet.

## P3 — Polish / observability

- No on-device performance measurements, accessibility audit, or chart design yet.
- Nutrition value display and units need a localization / preference layer.
- Add structured, privacy-safe diagnostics for recoverable database and integration failures.

## Deferred until implementation

Do not claim any backup encryption, Android Keystore protection, Health Connect integration, Google authentication, notification delivery, or photo encryption until device tests and independent review cover the actual implementation.
