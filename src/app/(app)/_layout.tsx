import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { useContext } from 'react';

import { BraceProvider } from '@/ble/brace-context';
import AppTabs from '@/components/app-tabs';
import { recoverOpenSessions } from '@/db/recovery';
import { DemoContext } from '@/hooks/use-user';
import { DATABASE_NAME, migrateDatabase } from '@/db/schema';

async function initDatabase(db: SQLiteDatabase) {
  await migrateDatabase(db);
  await recoverOpenSessions(db);
}

export default function AuthenticatedLayout() {
  const demo = useContext(DemoContext);
  return (
    <SQLiteProvider databaseName={demo ? 'smart-rehab-demo.db' : DATABASE_NAME} onInit={initDatabase}>
      <BraceProvider>
        <AppTabs />
      </BraceProvider>
    </SQLiteProvider>
  );
}
