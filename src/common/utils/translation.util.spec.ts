import { mergeTranslations, pickTranslation } from './translation.util';

describe('pickTranslation', () => {
  const list = [
    { languageCode: 'ar', name: 'كرسي' },
    { languageCode: 'en', name: 'Chair' },
  ];

  it('returns the requested language', () => {
    expect(pickTranslation(list, 'en')?.name).toBe('Chair');
  });

  it('falls back to the first translation', () => {
    expect(pickTranslation(list, 'fr')?.name).toBe('كرسي');
  });

  it('handles empty input', () => {
    expect(pickTranslation([], 'ar')).toBeUndefined();
  });
});

describe('mergeTranslations', () => {
  it('updates matching languages in place, adds new ones and drops missing ones', () => {
    const ar = { id: 1, languageCode: 'ar', name: 'قديم' };
    const fr = { id: 2, languageCode: 'fr', name: 'Vieux' };

    const merged = mergeTranslations(
      [ar, fr],
      [
        { languageCode: 'ar', name: 'جديد' },
        { languageCode: 'en', name: 'New' },
      ],
    );

    expect(merged).toHaveLength(2);
    expect(merged[0]).toBe(ar);
    expect(merged[0]).toMatchObject({ id: 1, name: 'جديد' });
    expect(merged[1]).toEqual({ languageCode: 'en', name: 'New' });
  });
});
