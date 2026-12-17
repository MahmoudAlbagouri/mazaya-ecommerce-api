import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Response } from 'express';
import { I18nService } from 'nestjs-i18n';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiResponse } from '../interfaces/api-response.interface';

/** Wraps every controller result in the `{ success, message, data }` envelope. */
@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<
  T,
  ApiResponse<T>
> {
  constructor(private readonly i18n: I18nService) {}

  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiResponse<T>> {
    const response = context.switchToHttp().getResponse<Response>();

    return next.handle().pipe(
      map((data) =>
        // Files (invoices, exports) are streamed untouched.
        data instanceof StreamableFile
          ? (data as unknown as ApiResponse<T>)
          : {
              success: true as const,
              statusCode: response.statusCode,
              message: this.i18n.t('common.SUCCESS_OPERATION'),
              data,
            },
      ),
    );
  }
}
