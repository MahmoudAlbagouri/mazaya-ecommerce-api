import {
  escapeLike,
  normalizeSearchText,
  parseSearch,
  searchParams,
} from './search.util';

describe('normalizeSearchText', () => {
  it('unifies hamza forms, taa marbuta and alef maqsura', () => {
    expect(normalizeSearchText('أريكة')).toBe('اريكه');
    expect(normalizeSearchText('إضاءة')).toBe('اضاءه');
    expect(normalizeSearchText('كرسى')).toBe('كرسي');
    expect(normalizeSearchText('مؤثث')).toBe('موثث');
  });

  it('removes tashkeel and tatweel', () => {
    expect(normalizeSearchText('كُرْسِيّ')).toBe('كرسي');
    expect(normalizeSearchText('ســـرير')).toBe('سرير');
  });

  it('drops the article from words that stay long enough', () => {
    expect(normalizeSearchText('السرير الكبير')).toBe('سرير كبير');
    expect(normalizeSearchText('الم')).toBe('الم');
  });

  it('lower-cases, maps Arabic digits and collapses spaces', () => {
    expect(normalizeSearchText('  Sofa   BED ')).toBe('sofa bed');
    expect(normalizeSearchText('٣ مقاعد')).toBe('3 مقاعد');
  });
});

describe('parseSearch', () => {
  it('splits into distinct words and ignores single letters', () => {
    expect(parseSearch('سرير و  كنبة سرير')).toEqual({
      phrase: 'سرير و كنبه سرير',
      tokens: ['سرير', 'كنبه'],
    });
  });

  it('keeps a lone single letter', () => {
    expect(parseSearch('و')?.tokens).toEqual(['و']);
  });

  it('returns null for blank input', () => {
    expect(parseSearch('   ')).toBeNull();
    expect(parseSearch(undefined)).toBeNull();
  });
});

describe('searchParams', () => {
  it('escapes LIKE wildcards in every pattern', () => {
    expect(escapeLike('50%_off')).toBe('50\\%\\_off');
    const params = searchParams(parseSearch('سرير 50%')!);
    expect(params.searchPrefix).toBe('سرير 50\\%%');
    expect(params.searchWordPrefix).toBe('% سرير 50\\%%');
    expect(params.searchPatterns).toEqual(['%سرير%', '%50\\%%']);
  });
});
