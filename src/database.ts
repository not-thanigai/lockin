import * as SQLite from 'expo-sqlite';
import { runMigrations } from './migrations';

let db: SQLite.SQLiteDatabase | null = null;
let dbInitialization: Promise<SQLite.SQLiteDatabase> | null = null;

export function initializeDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (db) return Promise.resolve(db);
  if (dbInitialization) return dbInitialization;
  dbInitialization = (async () => {
    const opened = await SQLite.openDatabaseAsync('lockin.db');
    try {
      await opened.execAsync('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
      await runMigrations(opened);
      await seedFoods(opened);
      db = opened;
      return opened;
    } catch (error) {
      await opened.closeAsync().catch(() => undefined);
      throw error;
    }
  })().finally(() => { if (!db) dbInitialization = null; });
  return dbInitialization;
}

export function database(): Promise<SQLite.SQLiteDatabase> {
  return db ? Promise.resolve(db) : initializeDatabase();
}

async function seedFoods(d: SQLite.SQLiteDatabase) {
  const rows = [
    ['egg', 'Egg, whole', 'raw', 143, 12.6, .7, 9.5],
    ['chicken_raw', 'Chicken breast', 'raw', 120, 22.5, 0, 2.6],
    ['chicken_cooked', 'Chicken breast', 'cooked, skinless', 165, 31, 0, 3.6],
    ['rice_raw', 'White rice', 'raw, uncooked', 365, 7.1, 80, .7],
    ['rice_cooked', 'White rice', 'cooked', 130, 2.7, 28.2, .3],
    ['curd', 'Curd, plain', 'as sold', 61, 3.5, 4.7, 3.3],
    ['oats', 'Oats, rolled', 'dry', 389, 16.9, 66.3, 6.9],
    ['banana', 'Banana', 'raw', 89, 1.1, 22.8, .3],
    ['milk', 'Milk, 2%', 'as sold', 50, 3.3, 4.8, 2],
    ['roti', 'Roti, whole wheat', 'cooked', 297, 9.6, 46, 7.4],
    ['whey', 'Whey protein powder', 'dry', 400, 80, 8, 6],
    ['almonds', 'Almonds', 'raw', 579, 21.2, 21.6, 49.9],
    ['dal', 'Toor dal', 'cooked', 121, 6.8, 20, 1.5],
    ['salmon', 'Salmon', 'cooked', 206, 22.1, 0, 12.4],
    ['spinach', 'Spinach', 'raw', 23, 2.9, 3.6, .4],
    ['oil', 'Olive oil', 'as sold', 884, 0, 0, 100],
  ] as const;
  await d.withTransactionAsync(async () => {
    for (const [id, name, state, kcal, protein, carbs, fat] of rows) {
      await d.runAsync(
        'INSERT OR IGNORE INTO foods(id,name,state,kcal,protein,carbs,fat,source,verified) VALUES(?,?,?,?,?,?,?,?,0)',
        [id, name, state, kcal, protein, carbs, fat, 'USDA FDC reference estimate'],
      );
    }
  });
}
