import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { allowedOrigins } from './common/utils/cors.util';
import { UPLOAD_ROOT } from './common/utils/file-upload.utils';
import { APP_CONFIG, AppConfig } from './config/app.config';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
  });
  const logger = new Logger('Bootstrap');
  const config = app.get(ConfigService).getOrThrow<AppConfig>(APP_CONFIG);

  configureApp(app);

  app.use(
    helmet({
      // Images are served to the storefront on another origin.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );

  if (config.corsOrigins === true && config.isProduction) {
    logger.warn(
      'CORS_ORIGINS is not set: every origin is allowed. Set it in production.',
    );
  }
  app.enableCors({
    origin: allowedOrigins(config),
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Accept',
      'lang',
      'Accept-Language',
    ],
    exposedHeaders: ['Content-Disposition'],
    credentials: true,
    maxAge: 86_400,
  });

  app.useStaticAssets(UPLOAD_ROOT, {
    prefix: '/uploads/',
    dotfiles: 'deny',
    index: false,
    maxAge: '30d',
    immutable: true,
  });

  app.enableShutdownHooks();

  await app.listen(config.port, '0.0.0.0');
  logger.log(
    `API listening on http://localhost:${config.port} (${config.env})`,
  );
}

bootstrap().catch((error: unknown) => {
  new Logger('Bootstrap').error(
    'Failed to start the application',
    error as Error,
  );
  process.exit(1);
});
