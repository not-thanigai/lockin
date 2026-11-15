import type * as SQLite from 'expo-sqlite';

// The database surface the migration runner needs. Structural on
// purpose so tests can supply a minimal fake implementation.
export type MigrationDatabase = Pick<
  SQLite.SQLiteDatabase,
  'execAsync' | 'getAllAsync' | 'runAsync' | 'withExclusiveTransactionAsync'
>;

export interface Migration {
  /** Forward-only, monotonically increasing schema version. */
  version: number;
  /**
   * Idempotent SQL applied inside one transaction. Never edit an
   * applied migration after release; append a new one instead.
   */
  up: string;
}

// Created outside the migration list so applied versions can be read
// before any migration runs; safe on both fresh and legacy databases.
const SCHEMA_TRACKER =
  'CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);';

export const MIGRATIONS: readonly Migration[] = Object.freeze<Migration[]>([
  {
    version: 1,
    up: `CREATE TABLE IF NOT EXISTS profile(id INTEGER PRIMARY KEY CHECK(id=1),name TEXT NOT NULL DEFAULT 'You',age INTEGER NOT NULL DEFAULT 21,sex TEXT NOT NULL DEFAULT 'Male',height_cm REAL NOT NULL DEFAULT 180,weight_kg REAL NOT NULL DEFAULT 113,target_weight_kg REAL NOT NULL DEFAULT 90,calorie_target INTEGER NOT NULL DEFAULT 2300,protein_target REAL NOT NULL DEFAULT 190,carbs_target REAL NOT NULL DEFAULT 228,fat_target REAL NOT NULL DEFAULT 70,steps_target INTEGER NOT NULL DEFAULT 8000,water_target_ml INTEGER NOT NULL DEFAULT 3000);
INSERT OR IGNORE INTO profile(id) VALUES(1);
CREATE TABLE IF NOT EXISTS foods(id TEXT PRIMARY KEY,name TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'as sold',unit TEXT NOT NULL DEFAULT 'g',kcal REAL NOT NULL,protein REAL NOT NULL,carbs REAL NOT NULL,fat REAL NOT NULL,fibre REAL NOT NULL DEFAULT 0,source TEXT NOT NULL DEFAULT 'User entered',verified INTEGER NOT NULL DEFAULT 0,archived INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS foods_name_idx ON foods(name);
CREATE TABLE IF NOT EXISTS food_logs(id TEXT PRIMARY KEY,food_id TEXT,food_name TEXT NOT NULL,prep_state TEXT NOT NULL,amount REAL NOT NULL,unit TEXT NOT NULL,kcal REAL NOT NULL,protein REAL NOT NULL,carbs REAL NOT NULL,fat REAL NOT NULL,fibre REAL NOT NULL DEFAULT 0,meal TEXT NOT NULL,consumed_at TEXT NOT NULL,local_date TEXT NOT NULL,estimated INTEGER NOT NULL DEFAULT 0,notes TEXT NOT NULL DEFAULT '',FOREIGN KEY(food_id) REFERENCES foods(id) ON DELETE SET NULL);
CREATE INDEX IF NOT EXISTS food_logs_date_idx ON food_logs(local_date,consumed_at);
CREATE TABLE IF NOT EXISTS water_logs(id TEXT PRIMARY KEY,amount_ml INTEGER NOT NULL,consumed_at TEXT NOT NULL,local_date TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS weight_logs(id TEXT PRIMARY KEY,weight_kg REAL NOT NULL,measured_at TEXT NOT NULL,local_date TEXT NOT NULL,note TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS workouts(id TEXT PRIMARY KEY,name TEXT NOT NULL,duration_min INTEGER NOT NULL DEFAULT 0,completed_at TEXT NOT NULL,local_date TEXT NOT NULL,notes TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS activity_logs(id TEXT PRIMARY KEY,steps INTEGER NOT NULL DEFAULT 0,active_minutes INTEGER NOT NULL DEFAULT 0,logged_at TEXT NOT NULL,local_date TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS activity_logs_date_idx ON activity_logs(local_date,logged_at);
CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,title TEXT NOT NULL,detail TEXT NOT NULL DEFAULT '',due_at TEXT,status TEXT NOT NULL DEFAULT 'open',priority TEXT NOT NULL DEFAULT 'normal',source TEXT NOT NULL DEFAULT 'user',local_date TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS inventory(id TEXT PRIMARY KEY,name TEXT NOT NULL,amount REAL NOT NULL DEFAULT 0,unit TEXT NOT NULL DEFAULT 'g',expires_on TEXT,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`,
  },
]);

export async function runMigrations(
  db: MigrationDatabase,
  migrations: readonly Migration[] = MIGRATIONS,
): Promise<void> {
  await db.execAsync(SCHEMA_TRACKER);
  const appliedRows = await db.getAllAsync<{ version: number }>(
    'SELECT version FROM schema_migrations ORDER BY version',
  );
  const applied = new Set(appliedRows.map(row => row.version));
  // A database written by a newer app version (for example after a
  // downgrade) must fail loudly instead of being served by schema code
  // that does not know it.
  const maxKnownVersion = migrations.length > 0 ? migrations[migrations.length - 1].version : 0;
  for (const version of applied) {
    if (version > maxKnownVersion) {
      throw new Error(
        `Database schema version ${version} is newer than this app supports (up to ${maxKnownVersion}).`,
      );
    }
  }
  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    // Apply the schema change and record the version in the same
    // exclusive transaction so a failure leaves the schema and tracker
    // unchanged and a retry can run the migration again. Exclusive
    // matters here: expo-sqlite's plain async transaction can be
    // interrupted by other async queries on the same handle.
    await db.withExclusiveTransactionAsync(async () => {
      await db.execAsync(migration.up);
      await db.runAsync('INSERT INTO schema_migrations(version) VALUES(?)', [migration.version]);
    });
  }
}
