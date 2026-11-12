import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Ip,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Permissions } from '../../common/decorators/index.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { AuditService } from '../audit/audit.service.js';
import { CreateProgressUpdateDto, ListProgressQueryDto } from './dto/progress.dto.js';
import { ProgressService } from './progress.service.js';

@ApiTags('Progress')
@ApiBearerAuth()
@Controller('progress')
export class ProgressController {
  constructor(
    private readonly progress: ProgressService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @Permissions('tasks.read')
  stats(@CurrentUser() actor: AuthenticatedUser, @Query('projectId') projectId?: string) {
    return this.progress.stats(actor, projectId);
  }

  @Get()
  @Permissions('tasks.read')
  list(@Query() query: ListProgressQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.progress.list(query, actor);
  }

  @Post()
  @Permissions('tasks.update')
  async create(
    @Body() dto: CreateProgressUpdateDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const update = await this.progress.create(dto, actor);
    await this.audit.record(
      {
        action: 'CREATE',
        module: 'Progress',
        resourceId: String(update.id),
        resourceType: 'ProgressUpdate',
        description: `Rapport d’avancement ${dto.progressPercent}%`,
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return update;
  }

  @Get(':id')
  @Permissions('tasks.read')
  findOne(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.progress.findOne(id, actor);
  }

  @Post(':id/validate')
  @Permissions('tasks.update')
  async validate(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const update = await this.progress.validate(id, actor);
    await this.audit.record(
      {
        action: 'APPROVE',
        module: 'Progress',
        resourceId: id,
        resourceType: 'ProgressUpdate',
        description: `Validation du rapport d’avancement ${id}`,
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return update;
  }

  @Delete(':id')
  @Permissions('tasks.update')
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const result = await this.progress.remove(id, actor);
    await this.audit.record(
      {
        action: 'DELETE',
        module: 'Progress',
        resourceId: id,
        resourceType: 'ProgressUpdate',
        description: `Suppression du rapport d’avancement ${id}`,
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return result;
  }
}
