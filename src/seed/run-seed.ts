import { DataSource } from 'typeorm';
import { config } from '../common/config';
import { dataSourceOptions } from '../common/data-source';
import { runSeed } from './seed';

async function main() {
  const ds = new DataSource(dataSourceOptions(config.databaseUrl));
  await ds.initialize();
  try {
    await ds.runMigrations();
    await runSeed(ds);
    console.log('Seed complete');
  } finally {
    await ds.destroy();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
