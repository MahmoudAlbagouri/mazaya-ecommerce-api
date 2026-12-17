import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { i18nValidationErrorFactory } from 'nestjs-i18n';

/** HTTP behaviour shared by the real server and the end-to-end tests. */
export function configureApp(app: NestExpressApplication): void {
  // Behind nginx / a load balancer, trust the first proxy for client IPs.
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.useBodyParser('json', { limit: '1mb' });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      exceptionFactory: i18nValidationErrorFactory,
    }),
  );
}
