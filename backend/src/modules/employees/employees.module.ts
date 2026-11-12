import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { EmployeesController } from './employees.controller.js';
import { EmployeesService } from './employees.service.js';
import { EMPLOYEE_MODEL, EmployeeSchema } from './schemas/employee.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: EMPLOYEE_MODEL, schema: EmployeeSchema }]),
    AuditModule,
  ],
  controllers: [EmployeesController],
  providers: [EmployeesService],
  exports: [EmployeesService],
})
export class EmployeesModule {}
