// Writes openapi.json. Needs the database up (the app connects on boot).
import { NestFactory } from '@nestjs/core';
import { writeFileSync } from 'node:fs';
import { AppModule } from '../src/app.module';
import { buildOpenApiDocument } from '../src/bootstrap';

async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  const doc = buildOpenApiDocument(app);
  writeFileSync('openapi.json', JSON.stringify(doc, null, 2) + '\n');
  await app.close();
}
void main();
