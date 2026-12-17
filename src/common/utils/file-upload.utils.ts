import { BadRequestException } from '@nestjs/common';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { randomUUID } from 'crypto';
import { existsSync, mkdirSync } from 'fs';
import { diskStorage } from 'multer';
import { basename, join, resolve, sep } from 'path';
import { Request } from 'express';

/** Folders clients may upload into. Anything else is rejected. */
export const UPLOAD_FOLDERS = [
  'products',
  'categories',
  'banners',
  'general',
] as const;
export type UploadFolder = (typeof UPLOAD_FOLDERS)[number];

export const UPLOAD_ROOT = resolve(process.cwd(), 'uploads');

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/avif': '.avif',
};

export const IMAGE_FILE_PATTERN = /\.(jpe?g|png|webp|avif|gif|svg)$/i;

export function isUploadFolder(value: string): value is UploadFolder {
  return (UPLOAD_FOLDERS as readonly string[]).includes(value);
}

export function assertUploadFolder(value: string): UploadFolder {
  if (!isUploadFolder(value)) {
    throw new BadRequestException(
      `Invalid upload folder. Allowed: ${UPLOAD_FOLDERS.join(', ')}`,
    );
  }
  return value;
}

/**
 * Builds an absolute path inside `uploads/<folder>` and guarantees it cannot
 * escape that directory (no `../`, no absolute paths, no nested folders).
 */
export function resolveUploadPath(folder: string, fileName?: string): string {
  const safeFolder = assertUploadFolder(folder);
  const dir = join(UPLOAD_ROOT, safeFolder);
  if (!fileName) return dir;

  const safeName = basename(fileName);
  if (
    !safeName ||
    safeName.startsWith('.') ||
    !IMAGE_FILE_PATTERN.test(safeName)
  ) {
    throw new BadRequestException('Invalid file name');
  }

  const full = resolve(dir, safeName);
  if (!full.startsWith(dir + sep)) {
    throw new BadRequestException('Invalid file path');
  }
  return full;
}

/**
 * Normalizes an image reference coming from a client to the relative path we
 * store (`products/x.webp`), accepting full URLs produced by this API.
 */
export function toUploadPath(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  const base = process.env.UPLOAD_BASE_URL?.trim().replace(/\/$/, '');
  if (base && trimmed.startsWith(`${base}/`)) {
    return trimmed.slice(base.length + 1);
  }
  const match = /^https?:\/\/[^/]+\/uploads\/(.+)$/i.exec(trimmed);
  if (match) return match[1];
  return trimmed.replace(/^\/?uploads\//, '');
}

/** Multer options shared by every image upload endpoint. */
export function imageUploadOptions(options: {
  folder?: UploadFolder;
  maxSizeBytes: number;
}): MulterOptions {
  return {
    storage: diskStorage({
      destination: (req: Request, _file, cb) => {
        try {
          const folder = options.folder ?? String(req.params.folder ?? '');
          const dir = resolveUploadPath(folder);
          if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
          cb(null, dir);
        } catch (error) {
          cb(error as Error, '');
        }
      },
      filename: (_req, file, cb) => {
        const ext = MIME_EXTENSIONS[file.mimetype] ?? '.jpg';
        cb(null, `${Date.now()}-${randomUUID()}${ext}`);
      },
    }),
    fileFilter: (_req, file, cb) => {
      if (!MIME_EXTENSIONS[file.mimetype]) {
        cb(
          new BadRequestException(
            'Only JPG, PNG, WEBP and AVIF images are allowed',
          ),
          false,
        );
        return;
      }
      cb(null, true);
    },
    limits: { fileSize: options.maxSizeBytes, files: 10 },
  };
}
