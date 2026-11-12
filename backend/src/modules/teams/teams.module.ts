import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { EMPLOYEE_MODEL, EmployeeSchema } from '../employees/schemas/employee.schema.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { TEAM_MODEL, TeamSchema } from './schemas/team.schema.js';
import { TeamsController } from './teams.controller.js';
import { TeamsService } from './teams.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: TEAM_MODEL, schema: TeamSchema }]),
    MongooseModule.forFeature([{ name: EMPLOYEE_MODEL, schema: EmployeeSchema }]),
    ProjectsModule,
    AuditModule,
  ],
  controllers: [TeamsController],
  providers: [TeamsService],
  exports: [TeamsService],
})
export class TeamsModule {}
