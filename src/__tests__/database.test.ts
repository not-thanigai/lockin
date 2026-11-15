import { describe, expect, jest, test } from '@jest/globals';
import * as SQLite from 'expo-sqlite';
import { initializeDatabase } from '../database';

jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));

const openDatabase = jest.mocked(SQLite.openDatabaseAsync);
const fakeDatabase = {
  execAsync: jest.fn(async () => undefined),
  getAllAsync: jest.fn(async () => [] as Array<{ version: number }>),
  withTransactionAsync: jest.fn(async (work: () => Promise<void>) => work()),
  withExclusiveTransactionAsync: jest.fn(async (work: () => Promise<void>) => work()),
  runAsync: jest.fn(async () => ({ lastInsertRowId: 1, changes: 1 })),
  closeAsync: jest.fn(async () => undefined),
} as unknown as SQLite.SQLiteDatabase;
const execAsync = jest.mocked(fakeDatabase.execAsync);
const withExclusiveTransactionAsync = jest.mocked(fakeDatabase.withExclusiveTransactionAsync);

describe('database initialization', () => {
  test('shares concurrent initialization, closes on setup failure, and allows retry', async () => {
    openDatabase.mockRejectedValueOnce(new Error('temporary open failure'));
    await expect(initializeDatabase()).rejects.toThrow('temporary open failure');

    openDatabase.mockResolvedValueOnce(fakeDatabase);
    execAsync.mockRejectedValueOnce(new Error('temporary schema failure'));
    await expect(initializeDatabase()).rejects.toThrow('temporary schema failure');
    expect(fakeDatabase.closeAsync).toHaveBeenCalledTimes(1);

    openDatabase.mockResolvedValueOnce(fakeDatabase);
    const first = initializeDatabase();
    const concurrent = initializeDatabase();
    expect(concurrent).toBe(first);
    await Promise.all([first, concurrent]);

    expect(openDatabase).toHaveBeenCalledTimes(3);
    // Pragmas run on every attempt; the successful attempt also creates
    // the migration tracker and applies migration 1.
    expect(execAsync).toHaveBeenCalledTimes(4);
    // One exclusive transaction for migration 1 and one plain transaction
    // for reference-food seeding.
    expect(withExclusiveTransactionAsync).toHaveBeenCalledTimes(1);
    expect(fakeDatabase.withTransactionAsync).toHaveBeenCalledTimes(1);
  });
});
