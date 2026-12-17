import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { SUPPORTED_LANGUAGES } from '../../config/i18n.config';

/** Base for every `{ languageCode, ... }` translation payload. */
export class TranslationDto {
  @IsIn(SUPPORTED_LANGUAGES)
  languageCode: string;
}

/** Translation that carries at least a display name. */
export class NameTranslationDto extends TranslationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;
}
