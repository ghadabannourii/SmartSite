import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../../common/decorators/index.js';
import { DatabaseService } from '../../database/database.service.js';

interface HealthPayload {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  checks: {
    api: 'up';
    database: 'up' | 'down';
  };
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly database: DatabaseService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Liveness probe (public)' })
  live(): HealthPayload {
    return {
      status: 'ok',
      service: 'smartsite-ai-backend',
      version: process.env.npm_package_version ?? '1.0.0',
      environment: process.env.NODE_ENV ?? 'development',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      checks: { api: 'up', database: this.database.db.readyState === 1 ? 'up' : 'down' },
    };
  }

  @Public()
  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe including MongoDB connectivity' })
  async ready(@Res({ passthrough: true }) response: Response): Promise<HealthPayload> {
    const databaseUp = await this.database.ping();
    if (!databaseUp) response.status(HttpStatus.SERVICE_UNAVAILABLE);
    return {
      status: databaseUp ? 'ok' : 'degraded',
      service: 'smartsite-ai-backend',
      version: process.env.npm_package_version ?? '1.0.0',
      environment: process.env.NODE_ENV ?? 'development',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
      checks: { api: 'up', database: databaseUp ? 'up' : 'down' },
    };
  }
}
