import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { assertUploadFolder } from '../../common/utils/file-upload.utils';
import { FilesService } from '../files/files.service';

/** Image library used by the admin panel. */
@Controller('media')
export class MediaController {
  constructor(private readonly filesService: FilesService) {}

  @Post('upload/:folder')
  // Storage, file filter and size limit come from MulterModule (media.module.ts).
  @UseInterceptors(FilesInterceptor('files', 10))
  upload(
    @Param('folder') folder: string,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    const safeFolder = assertUploadFolder(folder);
    if (!files?.length) {
      throw new BadRequestException(
        'No files were uploaded (use the "files" field)',
      );
    }
    return files.map((file) =>
      this.filesService.toStoredFile(safeFolder, file),
    );
  }

  @Get('list/:folder')
  list(@Param('folder') folder: string) {
    return this.filesService.list(assertUploadFolder(folder));
  }

  @Delete('delete/:folder/:fileName')
  async remove(
    @Param('folder') folder: string,
    @Param('fileName') fileName: string,
  ) {
    const deleted = await this.filesService.delete(
      assertUploadFolder(folder),
      fileName,
    );
    if (!deleted) throw new NotFoundException('File not found');
    return { deleted: true };
  }
}
