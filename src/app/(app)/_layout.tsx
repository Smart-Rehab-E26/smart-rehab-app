import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';

import { BraceProvider } from '@/ble/brace-context';
import AppTabs from '@/components/app-tabs';
import { recoverOpenSessions } from '@/db/recovery';
import { DATABASE_NAME, migrateDatabase } from '@/db/schema';

async function initDatabase(db: SQLiteDatabase) {
  await migrateDatabase(db);
  await recoverOpenSessions(db);
}

export default function AuthenticatedLayout() {
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={initDatabase}>
      <BraceProvider>
        <AppTabs />
      </BraceProvider>
    </SQLiteProvider>
  );
}
