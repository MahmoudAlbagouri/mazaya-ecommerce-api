import { Transform } from 'class-transformer';
import { toUploadPath } from '../utils/file-upload.utils';

/**
 * Stores image fields as relative upload paths even when the client sends
 * back the absolute URL it received. Works on strings and string arrays.
 */
export const ToUploadPath = (): PropertyDecorator =>
  Transform(({ value }: { value: unknown }) =>
    Array.isArray(value) ? value.map(toUploadPath) : toUploadPath(value),
  );
