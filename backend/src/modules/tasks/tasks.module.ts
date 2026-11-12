import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { EMPLOYEE_MODEL, EmployeeSchema } from '../employees/schemas/employee.schema.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { TASK_MODEL, TaskSchema } from './schemas/task.schema.js';
import { TasksController } from './tasks.controller.js';
import { TasksService } from './tasks.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: TASK_MODEL, schema: TaskSchema }]),
    MongooseModule.forFeature([{ name: EMPLOYEE_MODEL, schema: EmployeeSchema }]),
    ProjectsModule,
    AuditModule,
  ],
  controllers: [TasksController],
  providers: [TasksService],
  exports: [TasksService],
})
export class TasksModule {}
