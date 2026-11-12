import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApplication } from './configure-app.js';

async function bootstrap(): Promise<void> {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
    bufferLogs: true,
  });

  configureApplication(app);

  const config = app.get(ConfigService);
  const port = config.get<number>('app.port') ?? 3000;
  const apiPrefix = config.get<string>('app.apiPrefix') ?? 'api/v1';

  await app.listen(port, '0.0.0.0');
  logger.log(`SmartSite AI API listening on http://localhost:${port}/${apiPrefix}`);
  logger.log(`Environment: ${config.get<string>('app.env') ?? 'development'}`);
}

await bootstrap();
