import type { SQLiteDatabase } from 'expo-sqlite';
import initSqlJs, { type BindParams, type Database } from 'sql.js';

/**
 * Test-only: a real in-memory SQLite engine (sql.js) behind the subset of the
 * expo-sqlite API the app uses, so integration tests run the actual SQL in Jest.
 */
export async function openTestDatabase(): Promise<SQLiteDatabase> {
  const SQL = await initSqlJs();
  return wrap(new SQL.Database());
}

function wrap(db: Database) {
  const all = (sql: string, params: unknown[]) => {
    const stmt = db.prepare(sql);
    stmt.bind(params as BindParams);
    const rows: Record<string, unknown>[] = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows;
  };

  const api = {
    execAsync: async (sql: string) => {
      db.exec(sql);
    },
    runAsync: async (sql: string, ...params: unknown[]) => {
      db.run(sql, params as BindParams);
      return { changes: db.getRowsModified(), lastInsertRowId: 0 };
    },
    getFirstAsync: async (sql: string, ...params: unknown[]) => all(sql, params)[0] ?? null,
    getAllAsync: async (sql: string, ...params: unknown[]) => all(sql, params),
    withTransactionAsync: async (task: () => Promise<void>) => {
      db.exec('BEGIN');
      try {
        await task();
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    closeAsync: async () => db.close(),
  };
  return api as unknown as SQLiteDatabase;
}
