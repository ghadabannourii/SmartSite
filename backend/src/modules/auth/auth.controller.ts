import { timingSafeEqual } from 'node:crypto';
import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Ip,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import {
  authThrottle,
  internalThrottle,
  refreshThrottle,
  strictThrottle,
} from '../../config/throttle.js';
import { CurrentUser, Public } from '../../common/decorators/index.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { BusinessException, ERROR_CODES } from '../../common/exceptions/business.exception.js';
import { AuthService } from './auth.service.js';
import type { IssuedTokens } from './token.service.js';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  IntrospectSessionDto,
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
  ResendOtpDto,
  ResetPasswordDto,
  VerifyLoginOtpDto,
  VerifyResetOtpDto,
} from './dto/auth.dto.js';
import { TokenService } from './token.service.js';

const AUTH_THROTTLE = authThrottle();
const STRICT_THROTTLE = strictThrottle();
const REFRESH_THROTTLE = refreshThrottle();
const INTERNAL_THROTTLE = internalThrottle();

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly tokenService: TokenService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Throttle(STRICT_THROTTLE)
  @Post('register')
  register(@Body() dto: RegisterDto, @Ip() ip: string, @Headers('user-agent') userAgent?: string) {
    return this.authService.register(dto, { ip, userAgent });
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @HttpCode(200)
  @Post('login')
  login(@Body() dto: LoginDto, @Ip() ip: string, @Headers('user-agent') userAgent?: string) {
    return this.authService.login(dto, { ip, userAgent });
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @HttpCode(200)
  @Post('verify-login-otp')
  async verifyLoginOtp(
    @Body() dto: VerifyLoginOtpDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.verifyLoginOtp(dto, { ip, userAgent });
    this.setRefreshCookie(res, result.tokens);
    return { user: result.user, tokens: this.exposeTokens(result.tokens) };
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @HttpCode(200)
  @Post('resend-otp')
  resendOtp(
    @Body() dto: ResendOtpDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.resendOtp(dto, { ip, userAgent });
  }

  @Public()
  @Throttle(REFRESH_THROTTLE)
  @HttpCode(200)
  @Post('refresh')
  async refresh(
    @Body() dto: RefreshTokenDto,
    @Req() req: Request,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const cookieName = this.config.get<string>('cookies.refreshName') ?? 'smartsite_rt';
    const fromCookie = (req.cookies as Record<string, string> | undefined)?.[cookieName];
    const result = await this.authService.refresh(dto.refreshToken ?? fromCookie, {
      ip,
      userAgent,
    });
    this.setRefreshCookie(res, result.tokens);
    return { user: result.user, tokens: this.exposeTokens(result.tokens) };
  }

  @ApiBearerAuth()
  @HttpCode(200)
  @Post('logout')
  async logout(
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.logout(user, { ip, userAgent });
    this.clearRefreshCookie(res);
    return result;
  }

  @ApiBearerAuth()
  @HttpCode(200)
  @Post('logout-all')
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.logoutAll(user, { ip, userAgent });
    this.clearRefreshCookie(res);
    return result;
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.me(user);
  }

  @ApiBearerAuth()
  @Get('sessions')
  sessions(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.sessions(user);
  }

  @ApiBearerAuth()
  @Get('sessions/history')
  history(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.sessionHistory(user);
  }

  @ApiBearerAuth()
  @Delete('sessions/:sessionId')
  revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId') sessionId: string,
  ) {
    return this.authService.revokeSession(user, sessionId);
  }

  @Public()
  @Throttle(STRICT_THROTTLE)
  @HttpCode(200)
  @Post('forgot-password')
  forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.forgotPassword(dto, { ip, userAgent });
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @HttpCode(200)
  @Post('verify-reset-otp')
  verifyResetOtp(
    @Body() dto: VerifyResetOtpDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.verifyResetOtp(dto, { ip, userAgent });
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @HttpCode(200)
  @Post('reset-password')
  resetPassword(
    @Body() dto: ResetPasswordDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.resetPassword(dto, { ip, userAgent });
  }

  @ApiBearerAuth()
  @Throttle(AUTH_THROTTLE)
  @HttpCode(200)
  @Post('change-password')
  changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ChangePasswordDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.authService.changePassword(user, dto, { ip, userAgent });
  }

  /**
   * Internal only: FastAPI calls this before accepting a JWT `sid`. The shared
   * token is read from the environment and never exposed to browsers.
   */
  @Public()
  @Throttle(INTERNAL_THROTTLE)
  @HttpCode(200)
  @Post('internal/session')
  introspectSession(
    @Body() dto: IntrospectSessionDto,
    @Headers('x-internal-service-token') token?: string,
  ) {
    this.assertInternalToken(token);
    return this.authService.introspectSession(dto);
  }

  private assertInternalToken(provided?: string): void {
    const expected = this.config.get<string>('internal.serviceToken');
    const denied = () => new BusinessException(
      ERROR_CODES.UNAUTHORIZED,
      'Accès interne refusé.',
      401,
    );
    if (!expected || !provided) throw denied();
    const left = Buffer.from(expected, 'utf8');
    const right = Buffer.from(provided, 'utf8');
    if (left.length !== right.length || !timingSafeEqual(left, right)) throw denied();
  }

  private setRefreshCookie(res: Response, tokens: IssuedTokens): void {
    res.cookie(this.cookieName, tokens.refreshToken, {
      httpOnly: true,
      secure: this.config.get<boolean>('cookies.secure') ?? false,
      sameSite: this.config.get<'strict' | 'lax' | 'none'>('cookies.sameSite') ?? 'strict',
      domain: this.config.get<string | undefined>('cookies.domain'),
      path: '/',
      maxAge: tokens.refreshExpiresIn * 1000,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(this.cookieName, {
      httpOnly: true,
      secure: this.config.get<boolean>('cookies.secure') ?? false,
      sameSite: this.config.get<'strict' | 'lax' | 'none'>('cookies.sameSite') ?? 'strict',
      domain: this.config.get<string | undefined>('cookies.domain'),
      path: '/',
    });
  }

  private get cookieName(): string {
    return this.config.get<string>('cookies.refreshName') ?? 'smartsite_rt';
  }

  private exposeTokens(tokens: IssuedTokens) {
    const base = {
      accessToken: tokens.accessToken,
      tokenType: 'Bearer',
      accessExpiresIn: tokens.accessExpiresIn,
      refreshExpiresIn: tokens.refreshExpiresIn,
    };
    if (this.config.get<boolean>('jwt.exposeRefreshTokenInBody')) {
      return { ...base, refreshToken: tokens.refreshToken };
    }
    return base;
  }
}
