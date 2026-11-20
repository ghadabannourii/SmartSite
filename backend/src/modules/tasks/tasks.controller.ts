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
  CreateTaskCommentDto,
  CreateTaskDto,
  ListTasksQueryDto,
  TransitionTaskDto,
  UpdateTaskDto,
} from './dto/tasks.dto.js';
import { TasksService } from './tasks.service.js';

@ApiTags('Tasks')
@ApiBearerAuth()
@Controller('tasks')
export class TasksController {
  constructor(
    private readonly tasks: TasksService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @Permissions('tasks.read')
  stats(@CurrentUser() actor: AuthenticatedUser) {
    return this.tasks.stats(actor);
  }

  @Get('my')
  @Permissions('tasks.read')
  myTasks(@CurrentUser() actor: AuthenticatedUser) {
    return this.tasks.myTasks(actor);
  }

  @Get()
  @Permissions('tasks.read')
  list(@Query() query: ListTasksQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.tasks.list(query, actor);
  }

  @Post()
  @Permissions('tasks.create')
  async create(
    @Body() dto: CreateTaskDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const task = await this.tasks.create(dto, actor);
    await this.audit.record(
      {
        action: 'CREATE',
        module: 'Tasks',
        resourceId: String(task.id),
        resourceType: 'Task',
        description: `Création de la tâche ${dto.title}`,
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return task;
  }

  @Get(':id')
  @Permissions('tasks.read')
  findOne(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.tasks.findOne(id, actor);
  }

  @Patch(':id')
  @Permissions('tasks.update')
  async update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateTaskDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const task = await this.tasks.update(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Tasks',
        resourceId: id,
        resourceType: 'Task',
        description: `Mise à jour de la tâche ${id}`,
        after: { ...dto },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return task;
  }

  @Patch(':id/status')
  @Permissions('tasks.update')
  async transition(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: TransitionTaskDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const task = await this.tasks.transition(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Tasks',
        resourceId: id,
        resourceType: 'Task',
        description: `Passage de la tâche ${id} au statut ${dto.status}`,
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return task;
  }

  @Get(':id/comments')
  @Permissions('tasks.read')
  listComments(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.tasks.listComments(id, actor);
  }

  @Post(':id/comments')
  @Permissions('tasks.update')
  addComment(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: CreateTaskCommentDto,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.tasks.addComment(id, dto, actor);
  }

  @Delete(':id/comments/:commentId')
  @Permissions('tasks.update')
  removeComment(
    @Param('id', ParseObjectIdPipe) id: string,
    @Param('commentId', ParseObjectIdPipe) commentId: string,
    @CurrentUser() actor: AuthenticatedUser,
  ) {
    return this.tasks.removeComment(id, commentId, actor);
  }

  @Delete(':id')
  @Permissions('tasks.delete')
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const result = await this.tasks.remove(id, actor);
    await this.audit.record(
      {
        action: 'DELETE',
        module: 'Tasks',
        resourceId: id,
        resourceType: 'Task',
        description: `Suppression logique de la tâche ${id}`,
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return result;
  }
}
