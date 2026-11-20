/**
 * Environment contract for SmartSite AI backend.
 * Every value is read from the process environment; secrets never live in code.
 */
export interface AppConfiguration {
  app: {
    env: 'development' | 'test' | 'production';
    isProduction: boolean;
    port: number;
    apiPrefix: string;
    swaggerEnabled: boolean;
    swaggerPath: string;
    trustProxy: boolean;
    corsOrigins: string[];
    bodyLimit: string;
  };
  database: {
    uri: string;
    dbName?: string;
    transactions: boolean;
  };
  jwt: {
    accessSecret: string;
    refreshSecret: string;
    accessExpiresIn: string;
    refreshExpiresIn: string;
    issuer: string;
    audience: string;
    exposeRefreshTokenInBody: boolean;
  };
  /** Shared secret for internal service-to-service calls (never exposed to browsers). */
  internal: {
    serviceToken?: string;
  };
  argon2: {
    memoryCost: number;
    timeCost: number;
    parallelism: number;
  };
  cookies: {
    secure: boolean;
    sameSite: 'strict' | 'lax' | 'none';
    domain?: string;
    refreshName: string;
  };
  recaptcha: {
    enabled: boolean;
    siteKey?: string;
    secretKey?: string;
    minScore: number;
    expectedHostname?: string;
    verifyUrl: string;
  };
  mail: {
    transport: 'smtp' | 'console' | 'memory';
    host?: string;
    port: number;
    user?: string;
    password?: string;
    from: string;
    secure: boolean;
    outboxDir: string;
  };
  otp: {
    hashSecret: string;
    length: number;
    ttlSeconds: number;
    maxAttempts: number;
    resendCooldownSeconds: number;
    maxResends: number;
  };
  auth: {
    maxFailedAttempts: number;
    lockSeconds: number;
    failureWindowSeconds: number;
    progressiveLock: boolean;
    requireEmailVerification: boolean;
    passwordResetTtlSeconds: number;
    invitationTtlSeconds: number;
  };
  throttle: {
    ttlSeconds: number;
    limit: number;
    authLimit: number;
  };
  storage: {
    driver: 'local' | 's3';
    localDir: string;
    maxUploadMb: number;
  };
  audit: {
    retentionDays: number;
  };
}

const toBool = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
};

const toInt = (value: string | undefined, fallback: number): number => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const csv = (value: string | undefined, fallback: string[]): string[] => {
  if (!value) return fallback;
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

export const configuration = (): AppConfiguration => {
  const env = (process.env.NODE_ENV ?? 'development') as AppConfiguration['app']['env'];
  const isProduction = env === 'production';

  return {
    app: {
      env,
      isProduction,
      port: toInt(process.env.PORT, 3000),
      apiPrefix: process.env.API_PREFIX ?? 'api/v1',
      swaggerEnabled: toBool(process.env.SWAGGER_ENABLED, !isProduction),
      swaggerPath: process.env.SWAGGER_PATH ?? 'api/docs',
      trustProxy: toBool(process.env.TRUST_PROXY, false),
      corsOrigins: csv(process.env.CORS_ORIGINS, [
        'http://localhost:5173',
        'http://localhost:8080',
      ]),
      bodyLimit: process.env.BODY_LIMIT ?? '1mb',
    },
    database: {
      uri: process.env.MONGODB_URI ?? 'mongodb://localhost:27017/smartsite_ai',
      dbName: process.env.MONGODB_DB_NAME || undefined,
      transactions: toBool(process.env.MONGODB_TRANSACTIONS, false),
    },
    jwt: {
      accessSecret: process.env.JWT_ACCESS_SECRET ?? '',
      refreshSecret: process.env.JWT_REFRESH_SECRET ?? '',
      accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '10m',
      refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '7d',
      issuer: process.env.JWT_ISSUER ?? 'smartsite-ai',
      audience: process.env.JWT_AUDIENCE ?? 'smartsite-web',
      exposeRefreshTokenInBody: toBool(
        process.env.AUTH_REFRESH_TOKEN_IN_BODY,
        !isProduction,
      ),
    },
    internal: {
      serviceToken: process.env.INTERNAL_SERVICE_TOKEN || undefined,
    },
    argon2: {
      memoryCost: toInt(process.env.ARGON2_MEMORY_COST, 19456),
      timeCost: toInt(process.env.ARGON2_TIME_COST, 2),
      parallelism: toInt(process.env.ARGON2_PARALLELISM, 1),
    },
    cookies: {
      secure: toBool(process.env.COOKIE_SECURE, isProduction),
      sameSite: (process.env.COOKIE_SAME_SITE ?? 'strict') as AppConfiguration['cookies']['sameSite'],
      domain: process.env.COOKIE_DOMAIN || undefined,
      refreshName: process.env.COOKIE_REFRESH_NAME ?? 'smartsite_rt',
    },
    recaptcha: {
      enabled: toBool(process.env.RECAPTCHA_ENABLED, false),
      siteKey: process.env.RECAPTCHA_SITE_KEY || undefined,
      secretKey: process.env.RECAPTCHA_SECRET_KEY || undefined,
      minScore: Number.parseFloat(process.env.RECAPTCHA_MIN_SCORE ?? '0.5'),
      expectedHostname: process.env.RECAPTCHA_EXPECTED_HOSTNAME || undefined,
      verifyUrl:
        process.env.RECAPTCHA_VERIFY_URL ??
        'https://www.google.com/recaptcha/api/siteverify',
    },
    mail: {
      transport: (process.env.MAIL_TRANSPORT ?? 'console') as AppConfiguration['mail']['transport'],
      host: process.env.MAIL_HOST || undefined,
      port: toInt(process.env.MAIL_PORT, 587),
      user: process.env.MAIL_USER || undefined,
      password: process.env.MAIL_PASSWORD || undefined,
      from: process.env.MAIL_FROM ?? 'SmartSite AI <no-reply@smartsite.local>',
      secure: toBool(process.env.MAIL_SECURE, false),
      outboxDir: process.env.MAIL_OUTBOX_DIR ?? 'var/mail-outbox',
    },
    otp: {
      hashSecret: process.env.OTP_HASH_SECRET ?? '',
      length: toInt(process.env.OTP_LENGTH, 6),
      ttlSeconds: toInt(process.env.OTP_TTL_SECONDS, 300),
      maxAttempts: toInt(process.env.OTP_MAX_ATTEMPTS, 5),
      resendCooldownSeconds: toInt(process.env.OTP_RESEND_COOLDOWN_SECONDS, 60),
      maxResends: toInt(process.env.OTP_MAX_RESENDS, 3),
    },
    auth: {
      maxFailedAttempts: toInt(process.env.AUTH_MAX_FAILED_ATTEMPTS, 5),
      lockSeconds: toInt(process.env.AUTH_LOCK_SECONDS, 30),
      failureWindowSeconds: toInt(process.env.AUTH_FAILURE_WINDOW_SECONDS, 900),
      progressiveLock: toBool(process.env.AUTH_PROGRESSIVE_LOCK, true),
      requireEmailVerification: toBool(process.env.AUTH_REQUIRE_EMAIL_VERIFICATION, false),
      passwordResetTtlSeconds: toInt(process.env.PASSWORD_RESET_TTL_SECONDS, 600),
      invitationTtlSeconds: toInt(process.env.INVITATION_TTL_SECONDS, 86400),
    },
    throttle: {
      ttlSeconds: toInt(process.env.THROTTLE_TTL_SECONDS, 60),
      limit: toInt(process.env.THROTTLE_LIMIT, 120),
      authLimit: toInt(process.env.THROTTLE_AUTH_LIMIT, 10),
    },
    storage: {
      driver: (process.env.STORAGE_DRIVER ?? 'local') as AppConfiguration['storage']['driver'],
      localDir: process.env.STORAGE_LOCAL_DIR ?? 'var/uploads',
      maxUploadMb: toInt(process.env.MAX_UPLOAD_MB, 10),
    },
    audit: {
      retentionDays: toInt(process.env.AUDIT_RETENTION_DAYS, 365),
    },
  };
};

/**
 * Fail-fast validation. A production deployment must never boot with missing
 * secrets, a disabled CAPTCHA or an in-memory mail transport.
 */
export function validateEnvironment(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const errors: string[] = [];
  const isProduction = (env.NODE_ENV ?? 'development') === 'production';

  const required = (key: string, minLength = 1): void => {
    const value = env[key];
    if (!value || value.trim().length < minLength) {
      errors.push(`${key} is required (min length ${minLength})`);
    }
  };

  required('MONGODB_URI');
  required('JWT_ACCESS_SECRET', 32);
  required('JWT_REFRESH_SECRET', 32);
  required('OTP_HASH_SECRET', 32);

  if (env.JWT_ACCESS_SECRET && env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
    errors.push('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must differ');
  }

  if (isProduction) {
    required('CORS_ORIGINS');
    required('RECAPTCHA_SECRET_KEY');
    required('RECAPTCHA_SITE_KEY');
    if (!toBool(env.RECAPTCHA_ENABLED, false)) {
      errors.push('RECAPTCHA_ENABLED must be true in production');
    }
    if ((env.MAIL_TRANSPORT ?? '') !== 'smtp') {
      errors.push('MAIL_TRANSPORT must be "smtp" in production');
    }
    required('MAIL_HOST');
    required('MAIL_FROM');
    if (!toBool(env.COOKIE_SECURE, false)) {
      errors.push('COOKIE_SECURE must be true in production');
    }
    if (env.AUTH_REFRESH_TOKEN_IN_BODY === 'true') {
      errors.push('AUTH_REFRESH_TOKEN_IN_BODY must be false in production');
    }
  }

  const mailTransport = env.MAIL_TRANSPORT ?? 'console';
  if (!['smtp', 'console', 'memory'].includes(mailTransport)) {
    errors.push('MAIL_TRANSPORT must be one of smtp, console, memory');
  }
  if (mailTransport === 'memory' && isProduction) {
    errors.push('MAIL_TRANSPORT=memory is forbidden in production');
  }

  if (Number(env.AUTH_MAX_FAILED_ATTEMPTS ?? '5') < 5) {
    errors.push('AUTH_MAX_FAILED_ATTEMPTS must be >= 5');
  }
  if (Number(env.AUTH_LOCK_SECONDS ?? '30') < 30) {
    errors.push('AUTH_LOCK_SECONDS must be >= 30');
  }

  if (errors.length > 0) {
    throw new Error(`Invalid environment configuration:\n- ${errors.join('\n- ')}`);
  }

  return env;
}
