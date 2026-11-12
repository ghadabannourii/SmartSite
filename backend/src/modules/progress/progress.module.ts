import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { TASK_MODEL, TaskSchema } from '../tasks/schemas/task.schema.js';
import { TasksModule } from '../tasks/tasks.module.js';
import { ProgressController } from './progress.controller.js';
import { ProgressService } from './progress.service.js';
import {
  PROGRESS_UPDATE_MODEL,
  ProgressUpdateSchema,
} from './schemas/progress-update.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PROGRESS_UPDATE_MODEL, schema: ProgressUpdateSchema },
    ]),
    MongooseModule.forFeature([{ name: TASK_MODEL, schema: TaskSchema }]),
    TasksModule,
    ProjectsModule,
    AuditModule,
  ],
  controllers: [ProgressController],
  providers: [ProgressService],
  exports: [ProgressService],
})
export class ProgressModule {}
