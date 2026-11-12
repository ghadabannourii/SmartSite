import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Ip,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Permissions } from '../../common/decorators/index.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { AuditService } from '../audit/audit.service.js';
import {
  CreateProjectDto,
  ListProjectsQueryDto,
  UpdateProjectPatchDto,
} from './dto/projects.dto.js';
import { ProjectsService } from './projects.service.js';

@ApiTags('Projects')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @Permissions('projects.read')
  stats(@CurrentUser() user: AuthenticatedUser) {
    return this.projects.stats(user);
  }

  @Get('all')
  @Permissions('projects.read')
  findAll(@CurrentUser() user: AuthenticatedUser) {
    return this.projects.findAll(user);
  }

  @Get()
  @Permissions('projects.read')
  list(@Query() query: ListProjectsQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.projects.list(query, user);
  }

  @Post()
  @Permissions('projects.create')
  async create(
    @Body() dto: CreateProjectDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const project = await this.projects.create(dto, actor);
    await this.audit.record(
      {
        action: 'CREATE',
        module: 'Projects',
        resourceId: String(project.id),
        resourceType: 'Project',
        description: `Création du projet ${String(project.name)} (${String(project.code)})`,
        after: { name: project.name, code: project.code, status: project.status },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return project;
  }

  @Get(':id')
  @Permissions('projects.read')
  findOne(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.projects.findOne(id, user);
  }

  @Patch(':id')
  @Permissions('projects.update')
  async update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateProjectPatchDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const project = await this.projects.update(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Projects',
        resourceId: id,
        resourceType: 'Project',
        description: `Mise à jour du projet ${String(project.name)}`,
        after: { ...dto },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return project;
  }

  @Delete(':id')
  @Permissions('projects.delete')
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const result = await this.projects.remove(id, actor);
    await this.audit.record(
      {
        action: 'DELETE',
        module: 'Projects',
        resourceId: id,
        resourceType: 'Project',
        description: `Suppression logique du projet ${id}`,
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return result;
  }
}
