import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { IncidentsController } from './incidents.controller.js';
import { IncidentsService } from './incidents.service.js';
import { INCIDENT_MODEL, IncidentSchema } from './schemas/incident.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: INCIDENT_MODEL, schema: IncidentSchema }]),
    ProjectsModule,
    AuditModule,
  ],
  controllers: [IncidentsController],
  providers: [IncidentsService],
  exports: [IncidentsService],
})
export class IncidentsModule {}
