import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../src/app.module';
import { configureApp } from '../../../src/bootstrap';
import { runSeed } from '../../../src/seed/seed';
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
  }).compile();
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
