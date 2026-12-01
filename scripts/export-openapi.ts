// Writes openapi.json. Needs the database up (the app connects on boot).
import { NestFactory } from '@nestjs/core';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { writeFileSync } from 'node:fs';
import { AppModule } from '../src/app.module';

async function main() {
  const app = await NestFactory.create(AppModule, { logger: false });
  const doc = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Unified Service Scheduler API')
      .setVersion('1.0')
      .build(),
  );
  writeFileSync('openapi.json', JSON.stringify(doc, null, 2) + '\n');
  await app.close();
}
void main();
