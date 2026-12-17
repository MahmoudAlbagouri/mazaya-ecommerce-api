import { Injectable, Logger } from '@nestjs/common';
import { promises as fs } from 'fs';
import {
  IMAGE_FILE_PATTERN,
  resolveUploadPath,
  UploadFolder,
} from '../../common/utils/file-upload.utils';

export interface StoredFile {
  /** Relative path stored in the database (`products/x.webp`). */
  filename: string;
  /** Same path; turned into an absolute URL by UploadUrlInterceptor. */
  url: string;
  size?: number;
  mimetype?: string;
  createdAt?: Date;
}

@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  toStoredFile(folder: UploadFolder, file: Express.Multer.File): StoredFile {
    const filename = `${folder}/${file.filename}`;
    return {
      filename,
      url: filename,
      size: file.size,
      mimetype: file.mimetype,
    };
  }

  /** Lists images in a folder, newest first. */
  async list(folder: UploadFolder): Promise<StoredFile[]> {
    const dir = resolveUploadPath(folder);
    try {
      const names = (await fs.readdir(dir)).filter((n) =>
        IMAGE_FILE_PATTERN.test(n),
      );
      const files = await Promise.all(
        names.map(async (name) => {
          const stat = await fs.stat(resolveUploadPath(folder, name));
          const filename = `${folder}/${name}`;
          return {
            filename,
            url: filename,
            size: stat.size,
            createdAt: stat.mtime,
          };
        }),
      );
      return files.sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
      );
    } catch {
      return [];
    }
  }

  /** Deletes `uploads/<folder>/<name>`; accepts `name` or `folder/name`. */
  async delete(folder: UploadFolder, fileName: string): Promise<boolean> {
    try {
      await fs.unlink(resolveUploadPath(folder, fileName));
      return true;
    } catch (error) {
      this.logger.warn(
        `Could not delete ${folder}/${fileName}: ${(error as Error).message}`,
      );
      return false;
    }
  }

  /** Deletes a file by its stored relative path (`products/x.webp`). */
  async deleteByPath(storedPath: string): Promise<boolean> {
    const [folder, ...rest] = storedPath
      .replace(/^\/?uploads\//, '')
      .split('/');
    if (!folder || rest.length !== 1) return false;
    try {
      return await this.delete(folder as UploadFolder, rest[0]);
    } catch {
      return false;
    }
  }
}
