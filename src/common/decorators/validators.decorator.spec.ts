import { normalizeSaudiMobile, toLatinDigits } from './validators.decorator';

describe('normalizeSaudiMobile', () => {
  it.each([
    '0501234567',
    '501234567',
    '966501234567',
    '+966501234567',
    '00966501234567',
    '+966 50 123 4567',
    '050-123-4567',
    '٠٥٠١٢٣٤٥٦٧',
    '+٩٦٦ ٥٠ ١٢٣ ٤٥٦٧',
    '۰۵۰۱۲۳۴۵۶۷',
    '+9660501234567',
    '‪+966 50 123 4567‬',
  ])('accepts %s', (phone) => {
    expect(normalizeSaudiMobile(phone)).toBe('+966501234567');
  });

  it.each([
    '',
    'abc',
    '05012345',
    '05012345678',
    '0112345678',
    '+201012345678',
    '0401234567',
    '1501234567',
  ])('rejects %s', (phone) => {
    expect(normalizeSaudiMobile(phone)).toBeNull();
  });
});

describe('toLatinDigits', () => {
  it('converts Arabic and Persian digits only', () => {
    expect(toLatinDigits('طلب ٤٨١٩٢٧ / ۱۲۳ / 45')).toBe(
      'طلب 481927 / 123 / 45',
    );
  });
});
