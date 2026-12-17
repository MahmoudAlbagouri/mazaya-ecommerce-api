import slugify from 'slugify';
import { transliterate } from 'transliteration';
import { FindOptionsWhere, Not, ObjectLiteral, Repository } from 'typeorm';

interface NamedTranslation {
  languageCode: string;
  name: string;
}

export function slugifyText(text: string): string {
  return slugify(transliterate(text), {
    lower: true,
    strict: true,
    trim: true,
  });
}

/**
 * Picks the text a slug is generated from: an explicit slug wins, then the
 * English name, then the Arabic name (transliterated), then the fallback.
 */
export function buildBaseSlug(
  explicit: string | undefined,
  translations: NamedTranslation[] | undefined,
  fallback: string,
): string {
  const byLang = (code: string) =>
    translations?.find((t) => t.languageCode === code)?.name?.trim();
  const source = explicit?.trim() || byLang('en') || byLang('ar') || fallback;
  return slugifyText(source) || slugifyText(fallback);
}

/** Appends `-1`, `-2`, ... until the slug is free in the given table. */
export async function generateUniqueSlug<
  T extends ObjectLiteral & { id: string; slug: string },
>(repo: Repository<T>, base: string, excludeId?: string): Promise<string> {
  let candidate = base;
  for (let counter = 1; ; counter++) {
    const where = {
      slug: candidate,
      ...(excludeId ? { id: Not(excludeId) } : {}),
    } as FindOptionsWhere<T>;
    const exists = await repo.exists({ where });
    if (!exists) return candidate;
    candidate = `${base}-${counter}`;
  }
}
