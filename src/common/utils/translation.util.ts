import { BadRequestException } from '@nestjs/common';
import { I18nContext } from 'nestjs-i18n';
import { DEFAULT_LANGUAGE } from '../../config/i18n.config';

/** Language of the current request (from `lang` header / Accept-Language / ?lang). */
export function currentLang(): string {
  return I18nContext.current()?.lang ?? DEFAULT_LANGUAGE;
}

/** Picks the translation for `lang`, falling back to the first one available. */
export function pickTranslation<T extends { languageCode: string }>(
  translations: T[] | undefined | null,
  lang: string = currentLang(),
): T | undefined {
  if (!translations?.length) return undefined;
  return (
    translations.find((t) => t.languageCode === lang) ??
    translations.find((t) => t.languageCode === DEFAULT_LANGUAGE) ??
    translations[0]
  );
}

/** Arabic is the store's main language, and no language may appear twice. */
export function assertTranslations(
  translations: { languageCode: string }[],
): void {
  const codes = translations.map((t) => t.languageCode);
  if (!codes.includes(DEFAULT_LANGUAGE)) {
    throw new BadRequestException('The Arabic translation is required');
  }
  if (new Set(codes).size !== codes.length) {
    throw new BadRequestException(
      'Each language may only appear once in translations',
    );
  }
}

/**
 * Applies incoming translations onto the loaded ones, matching by language:
 * existing rows are updated in place (keeping their ids), new languages are
 * appended and languages missing from `incoming` are dropped (pair this with
 * `orphanedRowAction: 'delete'` on the translation relation).
 */
export function mergeTranslations<T extends { languageCode: string }>(
  current: T[] | undefined,
  incoming: Array<Partial<T> & { languageCode: string }>,
): T[] {
  return incoming.map((patch) => {
    const existing = current?.find(
      (t) => t.languageCode === patch.languageCode,
    );
    return existing ? Object.assign(existing, patch) : (patch as T);
  });
}
