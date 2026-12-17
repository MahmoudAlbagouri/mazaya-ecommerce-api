import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { i18nValidationMessage } from 'nestjs-i18n';
import {
  IsNormalizedEmail,
  IsStrongPassword,
} from '../../../common/decorators/validators.decorator';

export class SignInDto {
  @IsNormalizedEmail()
  email: string;

  @IsString()
  @IsNotEmpty({ message: i18nValidationMessage('user.PASSWORD_REQUIRED') })
  @MaxLength(128)
  password: string;
}

export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty({ message: i18nValidationMessage('user.PASSWORD_REQUIRED') })
  @MaxLength(128)
  currentPassword: string;

  @IsStrongPassword()
  newPassword: string;
}
