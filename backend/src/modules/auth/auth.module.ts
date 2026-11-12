import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MongooseModule } from '@nestjs/mongoose';
import { PassportModule } from '@nestjs/passport';
import { AuditModule } from '../audit/audit.module.js';
import { PermissionsModule } from '../permissions/permissions.module.js';
import { UsersModule } from '../users/users.module.js';
import { USER_MODEL, UserSchema } from '../users/schemas/user.schema.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { CaptchaService } from './captcha.service.js';
import { JwtStrategy } from './jwt.strategy.js';
import { LoginThrottleService } from './login-throttle.service.js';
import { OtpService } from './otp.service.js';
import { IP_THROTTLE_MODEL, IpThrottleSchema } from './schemas/ip-throttle.schema.js';
import { LOGIN_ATTEMPT_MODEL, LoginAttemptSchema } from './schemas/login-attempt.schema.js';
import {
  OTP_CHALLENGE_MODEL,
  OtpChallengeSchema,
} from './schemas/otp-challenge.schema.js';
import {
  PASSWORD_RESET_TICKET_MODEL,
  PasswordResetTicketSchema,
} from './schemas/password-reset-ticket.schema.js';
import { REFRESH_TOKEN_MODEL, RefreshTokenSchema } from './schemas/refresh-token.schema.js';
import { TokenService } from './token.service.js';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.register({}),
    MongooseModule.forFeature([
      { name: USER_MODEL, schema: UserSchema },
      { name: REFRESH_TOKEN_MODEL, schema: RefreshTokenSchema },
      { name: LOGIN_ATTEMPT_MODEL, schema: LoginAttemptSchema },
      { name: OTP_CHALLENGE_MODEL, schema: OtpChallengeSchema },
      { name: PASSWORD_RESET_TICKET_MODEL, schema: PasswordResetTicketSchema },
      { name: IP_THROTTLE_MODEL, schema: IpThrottleSchema },
    ]),
    UsersModule,
    PermissionsModule,
    AuditModule,
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    TokenService,
    OtpService,
    CaptchaService,
    LoginThrottleService,
    JwtStrategy,
  ],
  exports: [AuthService, TokenService, OtpService],
})
export class AuthModule {}
