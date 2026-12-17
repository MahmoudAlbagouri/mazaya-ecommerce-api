import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { APP_CONFIG, AppConfig } from '../../config/app.config';

const IMAGE_PATH = /\.(jpe?g|png|webp|gif|svg|bmp|avif)$/i;
/** Keys holding a storage path that clients use for round-tripping, not display. */
const SKIPPED_KEYS = new Set(['filename']);

/**
 * Images are stored as relative paths (`products/x.webp`); this turns them
 * into absolute URLs on the way out so clients never build URLs themselves.
 * Runs after ClassSerializerInterceptor, so it only sees plain objects.
 */
@Injectable()
export class UploadUrlInterceptor implements NestInterceptor {
  private readonly baseUrl: string;

  constructor(config: ConfigService) {
    this.baseUrl = config.getOrThrow<AppConfig>(APP_CONFIG).uploads.baseUrl;
  }

  intercept(
    _context: ExecutionContext,
    next: CallHandler,
  ): Observable<unknown> {
    return next.handle().pipe(map((data: unknown) => this.transform(data)));
  }

  private toUrl(value: string): string {
    if (/^(https?:)?\/\//i.test(value) || value.startsWith('data:'))
      return value;
    return `${this.baseUrl}/${value.replace(/^\/?(uploads\/)?/, '')}`;
  }

  private transform(data: unknown, seen = new WeakSet<object>()): unknown {
    if (typeof data === 'string') {
      return IMAGE_PATH.test(data) ? this.toUrl(data) : data;
    }
    if (!data || typeof data !== 'object' || data instanceof Date) return data;
    if (
      Buffer.isBuffer(data) ||
      data instanceof StreamableFile ||
      seen.has(data)
    ) {
      return data;
    }
    seen.add(data);

    if (Array.isArray(data)) {
      return data.map((item) => this.transform(item, seen));
    }

    const record = data as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      if (SKIPPED_KEYS.has(key)) continue;
      record[key] = this.transform(record[key], seen);
    }
    return record;
  }
}
