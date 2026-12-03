import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../src/app.module';
import { CLOCK } from '../../../src/common/clock';
import { configureApp } from '../../../src/bootstrap';
import { runSeed } from '../../../src/database/seed/seed';
import { startDb } from '../../integration/setup/pg';

export async function createTestApp(): Promise<{
  app: INestApplication;
  ds: DataSource;
  stop(): Promise<void>;
}> {
  const db = await startDb();
  await runSeed(db.dataSource);
  // AppModule reads DATABASE_URL lazily (forRootAsync).
  process.env.DATABASE_URL = db.url;
  const mod = await Test.createTestingModule({
    imports: [AppModule],
  })
    // Fixed arrivals are in March 2027; pin "now" so the suite does not rot.
    .overrideProvider(CLOCK)
    .useValue({ now: () => Date.parse('2027-02-28T00:00:00+07:00') })
    .compile();
  const app = mod.createNestApplication();
  configureApp(app);
  await app.init();
  return {
    app,
    ds: db.dataSource,
    async stop() {
      await app.close();
      await db.stop();
    },
  };
}
