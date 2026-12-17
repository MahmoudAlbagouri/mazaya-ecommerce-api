import { ClassSerializerInterceptor, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { I18nModule } from 'nestjs-i18n';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { ClientIpThrottlerGuard } from './common/guards/client-ip-throttler.guard';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { UploadUrlInterceptor } from './common/interceptors/upload-url.interceptor';
import appConfig from './config/app.config';
import authConfig from './config/auth.config';
import databaseConfig from './config/database.config';
import { validateEnv } from './config/env.validation';
import { i18nConfig } from './config/i18n.config';
import { DatabaseModule } from './database/database.module';
import { InitialDataSeed } from './database/seeds/initial-data.seed';
import { AuthModule } from './modules/auth/auth.module';
import { AccessTokenGuard } from './modules/auth/guards/accessToken.guard';
import { BannersModule } from './modules/banners/banners.module';
import { CartModule } from './modules/cart/cart.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { FilesModule } from './modules/files/files.module';
import { HealthModule } from './modules/health/health.module';
import { HomeModule } from './modules/home/home.module';
import { MediaModule } from './modules/media/media.module';
import { OrdersModule } from './modules/orders/orders.module';
import { ProductsModule } from './modules/products/products.module';
import { SettingsModule } from './modules/settings/settings.module';
import { UsersModule } from './modules/users/users.module';

/**
 * Deliberately small: a catalog, orders that need nothing but a mobile number
 * (collected and paid for at the branch), and one kind of account: the admin.
 */
@Module({
  imports: [
    // --- Infrastructure ---
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      load: [appConfig, authConfig, databaseConfig],
      validate: validateEnv,
    }),
    DatabaseModule,
    I18nModule.forRoot(i18nConfig),
    // Default budget for every route; sensitive routes tighten it with @Throttle.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    FilesModule,
    HealthModule,

    // --- Storefront ---
    SettingsModule,
    CategoriesModule,
    ProductsModule,
    BannersModule,
    HomeModule,
    CartModule,
    OrdersModule,

    // --- Back office ---
    UsersModule,
    AuthModule,
    MediaModule,
    DashboardModule,
  ],
  providers: [
    // Every route needs an admin token unless it is marked @Public().
    { provide: APP_GUARD, useClass: ClientIpThrottlerGuard },
    { provide: APP_GUARD, useClass: AccessTokenGuard },

    // Interceptors wrap outermost-first; on the way out the last one runs first:
    // serialize entities (@Exclude) -> absolutize upload URLs -> wrap envelope.
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    { provide: APP_INTERCEPTOR, useClass: UploadUrlInterceptor },
    { provide: APP_INTERCEPTOR, useClass: ClassSerializerInterceptor },

    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    InitialDataSeed,
  ],
})
export class AppModule {}
