import { BadRequestException } from '@nestjs/common';
import { join } from 'path';
import {
  resolveUploadPath,
  toUploadPath,
  UPLOAD_ROOT,
} from './file-upload.utils';

describe('resolveUploadPath', () => {
  it('resolves a file inside an allowed folder', () => {
    expect(resolveUploadPath('products', 'a.webp')).toBe(
      join(UPLOAD_ROOT, 'products', 'a.webp'),
    );
  });

  it.each(['../secrets', 'products/../../etc', '', 'unknown'])(
    'rejects the folder %p',
    (folder) => {
      expect(() => resolveUploadPath(folder, 'a.webp')).toThrow(
        BadRequestException,
      );
    },
  );

  it('strips directory traversal from file names', () => {
    expect(resolveUploadPath('products', '../../../main.webp')).toBe(
      join(UPLOAD_ROOT, 'products', 'main.webp'),
    );
  });

  it.each(['.env', 'script.js', 'notes.txt'])(
    'rejects the file name %p',
    (name) => {
      expect(() => resolveUploadPath('products', name)).toThrow(
        BadRequestException,
      );
    },
  );
});

describe('toUploadPath', () => {
  it('turns absolute upload URLs back into relative paths', () => {
    expect(
      toUploadPath('https://api.example.com/uploads/products/a.webp'),
    ).toBe('products/a.webp');
    expect(toUploadPath('/uploads/categories/b.png')).toBe('categories/b.png');
  });

  it('keeps relative paths and external URLs untouched', () => {
    expect(toUploadPath('products/a.webp')).toBe('products/a.webp');
    expect(toUploadPath('https://cdn.example.com/a.webp')).toBe(
      'https://cdn.example.com/a.webp',
    );
  });
});
