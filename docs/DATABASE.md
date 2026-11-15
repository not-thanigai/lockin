# Database

The app opens `lockin.db` with `expo-sqlite`, enables WAL and foreign keys, creates the initial schema idempotently, and seeds reference foods using `INSERT OR IGNORE`.

## Current tables

`profile`, `foods`, `food_logs`, `water_logs`, `weight_logs`, `workouts`, `activity_logs`, `tasks`, `inventory`, and `schema_migrations`.

Indexed access paths include food-name search and food logs by local date / timestamp. Food logs retain food name, preparation state, amount, and nutrient totals as a historical snapshot. A missing date has no `food_logs` rows and remains untracked rather than being interpreted as zero intake.

## Migration policy

Schema changes are versioned and forward-only. `src/migrations.ts` holds the ordered `MIGRATIONS` list; the runner creates the `schema_migrations` tracker, reads applied versions, and applies each pending version inside its own transaction together with the version insert, so a failed migration leaves the schema unchanged and retries safely. Fresh databases run every migration; databases created before the runner keep their recorded version and only receive newer ones. Rules: never edit an applied migration's SQL after release, append a new migration instead, and keep each migration idempotent so a legacy database with partially applied tables upgrades cleanly. `src/__tests__/migrations.test.ts` covers ordering, skipping applied versions, retry after a rollback, and fresh-database application.

## Date and numeric rules

- Store event instants as ISO UTC strings.
- Store the device-local `YYYY-MM-DD` consumption date separately for day views.
- Nutrients are currently stored as floating point totals per logged row; display rounding happens in the UI.
- Seed and custom food nutrition uses a per-100-gram basis in the current UI. Millilitre, serving, and custom unit conversion is not implemented yet.
