import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';

/** Imports JSON de asistencias pueden superar el default ~100kb de Express. */
const BODY_LIMIT = process.env.JSON_BODY_LIMIT || '50mb';

function resolveCorsOrigins(): string | string[] | boolean {
  if (process.env.NODE_ENV !== 'production') {
    // En local permitir cualquier origen (Vite puede saltar de puerto)
    return true;
  }
  const multi = process.env.FRONTEND_URLS;
  if (multi) {
    return multi.split(',').map((s) => s.trim()).filter(Boolean);
  }
  const single = process.env.FRONTEND_URL || 'http://localhost:5173';
  const actividades =
    process.env.ACTIVIDADES_PUBLIC_URL || 'http://localhost:5174';
  const origins = Array.from(new Set([single, actividades]));
  return origins.length === 1 ? origins[0] : origins;
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  app.use(json({ limit: BODY_LIMIT }));
  app.use(urlencoded({ extended: true, limit: BODY_LIMIT }));

  app.setGlobalPrefix('api');

  app.enableCors({
    origin: resolveCorsOrigins(),
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  const port = Number(process.env.PORT) || 3001;
  await app.listen(port, '0.0.0.0');
  console.log(`LRJAS API listening on 0.0.0.0:${port} (JSON body ≤ ${BODY_LIMIT})`);
}
bootstrap();
