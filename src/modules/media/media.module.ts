import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { imageUploadOptions } from '../../common/utils/file-upload.utils';
import { APP_CONFIG, AppConfig } from '../../config/app.config';
import { MediaController } from './media.controller';

/** FilesService comes from the global FilesModule. */
@Module({
  imports: [
    MulterModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) =>
        imageUploadOptions({
          maxSizeBytes:
            config.getOrThrow<AppConfig>(APP_CONFIG).uploads.maxSizeBytes,
        }),
    }),
  ],
  controllers: [MediaController],
})
export class MediaModule {}
