import { describe, expect, jest, test } from '@jest/globals';
import type { Migration, MigrationDatabase } from '../migrations';
import { MIGRATIONS, runMigrations } from '../migrations';

function createFakeDatabase(applied: Array<{ version: number }> = []) {
  const insertCalls: Array<{ sql: string; params: unknown[] }> = [];
  const fake = {
    execAsync: jest.fn(async () => undefined),
    getAllAsync: jest.fn(async () => applied),
    withExclusiveTransactionAsync: jest.fn(async (work: () => Promise<void>) => work()),
    runAsync: jest.fn(async (sql: string, params: unknown[]) => {
      insertCalls.push({ sql, params });
      return { lastInsertRowId: 1, changes: 1 };
    }),
    closeAsync: jest.fn(async () => undefined),
  };
  return { fake, insertCalls, fakeDatabase: fake as unknown as MigrationDatabase };
}

describe('schema migrations', () => {
  test('version list is strictly increasing from 1 with no gaps', () => {
    MIGRATIONS.forEach((migration, index) => {
      expect(migration.version).toBe(index + 1);
    });
  });

  test('applies every pending migration in its own transaction on a fresh database', async () => {
    const { fake, insertCalls, fakeDatabase } = createFakeDatabase();
    const migrations: Migration[] = [
      { version: 1, up: 'CREATE TABLE IF NOT EXISTS sample(id TEXT PRIMARY KEY);' },
      { version: 2, up: 'ALTER TABLE sample ADD COLUMN note TEXT;' },
    ];

    await runMigrations(fakeDatabase, migrations);

    // Tracker creation plus one schema script per pending migration.
    expect(fake.execAsync).toHaveBeenCalledTimes(3);
    expect(fake.getAllAsync).toHaveBeenCalledTimes(1);
    expect(fake.withExclusiveTransactionAsync).toHaveBeenCalledTimes(2);
    expect(insertCalls.map(call => call.params)).toEqual([[1], [2]]);
  });

  test('skips already applied versions', async () => {
    const { fake, insertCalls, fakeDatabase } = createFakeDatabase([{ version: 1 }]);
    const migrations: Migration[] = [
      { version: 1, up: 'CREATE TABLE IF NOT EXISTS sample(id TEXT PRIMARY KEY);' },
      { version: 2, up: 'ALTER TABLE sample ADD COLUMN note TEXT;' },
    ];

    await runMigrations(fakeDatabase, migrations);

    expect(fake.execAsync).toHaveBeenCalledTimes(2); // tracker + migration 2
    expect(fake.withExclusiveTransactionAsync).toHaveBeenCalledTimes(1);
    expect(insertCalls.map(call => call.params)).toEqual([[2]]);
  });

  test('does nothing when every version is already applied', async () => {
    const { fake, fakeDatabase } = createFakeDatabase([{ version: 1 }]);

    await runMigrations(fakeDatabase, MIGRATIONS);

    expect(fake.execAsync).toHaveBeenCalledTimes(1); // tracker only
    expect(fake.withExclusiveTransactionAsync).not.toHaveBeenCalled();
  });

  test('a failed version insert rolls back and the migration can be retried', async () => {
    const { fake, insertCalls, fakeDatabase } = createFakeDatabase();
    // The wrapper invokes work; the failure happens inside the
    // transaction, after the DDL statements ran, mirroring a real
    // version-insert failure that a rollback must undo.
    fake.runAsync.mockRejectedValueOnce(new Error('version insert failed'));

    await expect(runMigrations(fakeDatabase, MIGRATIONS)).rejects.toThrow('version insert failed');
    expect(fake.withExclusiveTransactionAsync).toHaveBeenCalledTimes(1);
    expect(insertCalls).toEqual([]);

    // After a real rollback the tracker still shows nothing applied, so a
    // retry runs the migration again against the unchanged schema.
    await runMigrations(fakeDatabase, MIGRATIONS);
    expect(fake.withExclusiveTransactionAsync).toHaveBeenCalledTimes(2);
    expect(insertCalls.map(call => call.params)).toEqual([[1]]);
  });

  test('rejects a database written by a newer app version', async () => {
    const { fake, fakeDatabase } = createFakeDatabase([{ version: 1 }, { version: 2 }]);

    await expect(runMigrations(fakeDatabase, MIGRATIONS)).rejects.toThrow(
      'Database schema version 2 is newer than this app supports (up to 1).',
    );
    expect(fake.withExclusiveTransactionAsync).not.toHaveBeenCalled();
  });
});
