import {
  AcceptLanguageResolver,
  HeaderResolver,
  I18nOptions,
  QueryResolver,
} from 'nestjs-i18n';
import * as path from 'path';

export const SUPPORTED_LANGUAGES = ['ar', 'en'] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];
export const DEFAULT_LANGUAGE: SupportedLanguage = 'ar';

export const i18nConfig: I18nOptions = {
  fallbackLanguage: DEFAULT_LANGUAGE,
  loaderOptions: {
    // Resolved relative to the compiled file so it works from `dist/` in every mode.
    path: path.join(__dirname, '..', 'i18n'),
    watch: process.env.NODE_ENV !== 'production',
  },
  resolvers: [
    new HeaderResolver(['lang']),
    AcceptLanguageResolver,
    new QueryResolver(['lang']),
  ],
};
