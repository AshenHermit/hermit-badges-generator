import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { getWebpEncodingOptions } from './config/env';

async function bootstrap(): Promise<void> {
  // Fail fast on invalid operator settings before Nest starts listening.
  getWebpEncodingOptions();
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  await app.listen(Number(process.env.PORT ?? 3000));
}

bootstrap();
