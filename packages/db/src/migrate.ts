import path from 'node:path';
import dotenv from 'dotenv';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

dotenv.config({ path: path.resolve(import.meta.dirname, '../../../.env') });

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:55432/ecommerce_dev';

async function main() {
  const sql = postgres(databaseUrl, { max: 1 });
  const db = drizzle(sql);
  console.log('Running Drizzle migrations...');
  await migrate(db, {
    migrationsFolder: path.resolve(import.meta.dirname, '../drizzle'),
  });
  console.log('Migrations completed successfully.');
  await sql.end();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
