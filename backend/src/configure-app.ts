import { type INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import { OriginCheckMiddleware } from './common/middleware/origin-check.middleware.js';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware.js';
import { SanitizeMiddleware } from './common/middleware/sanitize.middleware.js';

export interface ConfigureApplicationOptions {
  /** Swagger UI is enabled by default outside production. */
  swagger?: boolean;
}

/**
 * Single source of truth for the HTTP pipeline. Bootstrapping and e2e tests use
 * the same function so tests exercise exactly what production runs.
 */
export function configureApplication(
  app: INestApplication,
  options: ConfigureApplicationOptions = {},
): void {
  const logger = new Logger('Bootstrap');
  const config = app.get(ConfigService);
  const isProduction = config.get<boolean>('app.isProduction') ?? false;
  const apiPrefix = config.get<string>('app.apiPrefix') ?? 'api/v1';
  const bodyLimit = config.get<string>('app.bodyLimit') ?? '1mb';
  const corsOrigins = config.get<string[]>('app.corsOrigins') ?? [];
  const swaggerEnabled = options.swagger ?? config.get<boolean>('app.swaggerEnabled') ?? !isProduction;

  const express = app.getHttpAdapter().getInstance();
  express.disable('x-powered-by');
  if (config.get<boolean>('app.trustProxy')) {
    express.set('trust proxy', 1);
  }

  app.use(json({ limit: bodyLimit }));
  app.use(urlencoded({ extended: true, limit: bodyLimit }));
  app.use(cookieParser());

  const requestId = new RequestIdMiddleware();
  const sanitize = new SanitizeMiddleware();
  const originCheck = new OriginCheckMiddleware(config);
  app.use(requestId.use.bind(requestId));
  app.use(sanitize.use.bind(sanitize));
  app.use(originCheck.use.bind(originCheck));

  app.use(
    helmet({
      contentSecurityPolicy: swaggerEnabled
        ? false
        : {
            directives: {
              defaultSrc: ["'self'"],
              scriptSrc: ["'self'"],
              styleSrc: ["'self'", "'unsafe-inline'"],
              imgSrc: ["'self'", 'data:'],
              objectSrc: ["'none'"],
              frameAncestors: ["'none'"],
              baseUri: ["'self'"],
            },
          },
      crossOriginEmbedderPolicy: false,
      referrerPolicy: { policy: 'no-referrer' },
      hsts: isProduction ? { maxAge: 31_536_000, includeSubDomains: true } : false,
    }),
  );

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (error: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin || corsOrigins.includes(origin)) return callback(null, true);
      return callback(new Error('Origine non autorisée par CORS.'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'Content-Disposition'],
    maxAge: 600,
  });

  app.setGlobalPrefix(apiPrefix);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
      validationError: { target: false, value: false },
      stopAtFirstError: false,
    }),
  );
  app.enableShutdownHooks();

  if (swaggerEnabled) {
    const swaggerPath = config.get<string>('app.swaggerPath') ?? 'api/docs';
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('SmartSite AI API')
        .setDescription(
          'API REST de la plateforme intelligente de gestion de chantiers SmartSite AI. ' +
            'Authentification JWT (access court) + refresh token rotatif en cookie HttpOnly, ' +
            'RBAC serveur, OTP email obligatoire à la connexion.',
        )
        .setVersion('1.0.0')
        .addServer(`/${apiPrefix}`, 'API v1')
        .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'bearer')
        .addCookieAuth(config.get<string>('cookies.refreshName') ?? 'smartsite_rt')
        .build(),
      { deepScanRoutes: true },
    );
    SwaggerModule.setup(swaggerPath, app, document, {
      swaggerOptions: { persistAuthorization: true, tagsSorter: 'alpha' },
      customSiteTitle: 'SmartSite AI API',
    });
    logger.log(`Swagger UI available at /${swaggerPath}`);
  }
}
