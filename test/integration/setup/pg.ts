import { PostgreSqlContainer } from '@testcontainers/postgresql';
import { DataSource } from 'typeorm';
import { dataSourceOptions } from '../../../src/database/data-source';

export async function startDb() {
  const container = await new PostgreSqlContainer('postgres:17-alpine').start();
  const url = container.getConnectionUri();
  const dataSource = new DataSource(dataSourceOptions(url));
  await dataSource.initialize();
  await dataSource.runMigrations();
  return {
    url,
    dataSource,
    async stop() {
      await dataSource.destroy();
      await container.stop();
    },
  };
}

export async function truncateAll(ds: DataSource): Promise<void> {
  const rows: { tablename: string }[] = await ds.query(
    `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'migrations'`,
  );
  if (rows.length)
    await ds.query(
      `TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(',')} CASCADE`,
    );
}
