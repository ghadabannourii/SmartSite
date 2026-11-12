import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { ProjectsController } from './projects.controller.js';
import { ProjectsService } from './projects.service.js';
import { PROJECT_MODEL, ProjectSchema } from './schemas/project.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: PROJECT_MODEL, schema: ProjectSchema }]),
    AuditModule,
  ],
  controllers: [ProjectsController],
  providers: [ProjectsService],
  exports: [ProjectsService],
})
export class ProjectsModule {}
