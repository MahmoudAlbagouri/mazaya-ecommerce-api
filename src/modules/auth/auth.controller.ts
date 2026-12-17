import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../../common/interfaces/jwt-payload.interface';
import { AuthService } from './auth.service';
import { GetUser } from './decorators/get-user.decorator';
import { Public } from './decorators/public.decorator';
import { ChangePasswordDto, SignInDto } from './dto/auth.dto';
import { RefreshTokenGuard } from './guards/refreshToken.guard';

/** Tight limit for what attackers like to brute-force. */
const STRICT_LIMIT = { default: { limit: 10, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Throttle(STRICT_LIMIT)
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: SignInDto) {
    return this.auth.signIn(dto);
  }

  @Public()
  @UseGuards(RefreshTokenGuard)
  @Post('refresh-token')
  @HttpCode(HttpStatus.OK)
  refresh(@GetUser() user: AuthUser) {
    return this.auth.refresh(user);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@GetUser() user: AuthUser) {
    return this.auth.signOut(user);
  }

  @Get('me')
  me(@GetUser() user: AuthUser) {
    return this.auth.me(user);
  }

  @Throttle(STRICT_LIMIT)
  @Patch('password')
  changePassword(@GetUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(user, dto);
  }
}
