import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsMongoId,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const PHONE_REGEX = /^\+?[0-9\s().-]{8,25}$/;
const OTP_REGEX = /^[0-9]{4,8}$/;

export class RegisterDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  firstName!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  lastName!: string;

  @ApiProperty()
  @IsEmail()
  @MaxLength(160)
  email!: string;

  @ApiProperty()
  @Matches(PHONE_REGEX, { message: 'Numéro de téléphone invalide.' })
  phone!: string;

  @ApiProperty({ minLength: 10 })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  password!: string;

  /** Accepted for client compatibility; confirmation is enforced client-side. */
  @ApiPropertyOptional({ description: 'Alias de confirmation (ignoré côté serveur)' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  confirm?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  captchaToken?: string;
}

export class LoginDto {
  @ApiProperty()
  @IsEmail()
  @MaxLength(160)
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  captchaToken?: string;
}

export class VerifyLoginOtpDto {
  @ApiProperty()
  @IsMongoId()
  challengeId!: string;

  @ApiProperty({ example: '123456' })
  @Matches(OTP_REGEX, { message: 'Code invalide.' })
  code!: string;
}

export class ResendOtpDto {
  @ApiProperty()
  @IsMongoId()
  challengeId!: string;
}

export class RefreshTokenDto {
  @ApiPropertyOptional({ description: 'Jeton de rafraîchissement (sinon cookie HttpOnly)' })
  @IsOptional()
  @IsString()
  @Length(20, 500)
  refreshToken?: string;
}

export class ForgotPasswordDto {
  @ApiProperty()
  @IsEmail()
  @MaxLength(160)
  email!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  captchaToken?: string;
}

export class VerifyResetOtpDto {
  @ApiProperty()
  @IsMongoId()
  challengeId!: string;

  @ApiProperty()
  @Matches(OTP_REGEX, { message: 'Code invalide.' })
  code!: string;
}

export class IntrospectSessionDto {
  @ApiProperty()
  @IsMongoId()
  userId!: string;

  @ApiProperty({ maxLength: 200 })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  sessionId!: string;
}

export class ResetPasswordDto {
  @ApiProperty()
  @IsString()
  @Length(20, 500)
  resetTicket!: string;

  @ApiProperty({ minLength: 10 })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  confirm?: string;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  currentPassword!: string;

  @ApiProperty({ minLength: 10 })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  newPassword!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(128)
  confirm?: string;
}
