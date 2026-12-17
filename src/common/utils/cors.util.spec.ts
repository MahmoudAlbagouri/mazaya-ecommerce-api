import { allowedOrigins, LOOPBACK_ORIGIN } from './cors.util';

const list = ['https://mazaya.example'];

describe('allowedOrigins', () => {
  it('is exactly the list in production', () => {
    expect(allowedOrigins({ corsOrigins: list, isProduction: true })).toEqual(
      list,
    );
  });

  it('adds this machine in development', () => {
    expect(allowedOrigins({ corsOrigins: list, isProduction: false })).toEqual([
      ...list,
      LOOPBACK_ORIGIN,
    ]);
  });

  it('keeps "everything" when no list was given', () => {
    expect(allowedOrigins({ corsOrigins: true, isProduction: false })).toBe(
      true,
    );
  });
});

describe('LOOPBACK_ORIGIN', () => {
  it.each([
    'http://localhost:3000',
    'http://localhost:3001',
    'http://localhost',
    'http://127.0.0.1:3001',
    'http://[::1]:3001',
    'https://localhost:3001',
  ])('accepts %s', (origin) => {
    expect(LOOPBACK_ORIGIN.test(origin)).toBe(true);
  });

  it.each([
    'http://localhost.evil.test',
    'http://localhost:3001.evil.test',
    'http://evil.test/?http://localhost:3001',
    'http://192.168.1.5:3001',
    'https://evil.test',
    'null',
    '',
  ])('rejects %s', (origin) => {
    expect(LOOPBACK_ORIGIN.test(origin)).toBe(false);
  });
});
