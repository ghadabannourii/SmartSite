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
  CreateEmployeeDto,
  ListEmployeesQueryDto,
  UpdateEmployeeDto,
} from './dto/employees.dto.js';
import { EmployeesService } from './employees.service.js';

@ApiTags('Employees')
@ApiBearerAuth()
@Controller('employees')
export class EmployeesController {
  constructor(
    private readonly employees: EmployeesService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @Permissions('employees.read')
  stats() {
    return this.employees.stats();
  }

  @Get('all')
  @Permissions('employees.read')
  findAll() {
    return this.employees.findAll();
  }

  @Get()
  @Permissions('employees.read')
  list(@Query() query: ListEmployeesQueryDto) {
    return this.employees.list(query);
  }

  @Post()
  @Permissions('employees.create')
  async create(
    @Body() dto: CreateEmployeeDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const employee = await this.employees.create(dto, actor);
    await this.audit.record(
      {
        action: 'CREATE',
        module: 'Employees',
        resourceId: String(employee.id),
        resourceType: 'Employee',
        description: `Création de l'employé ${dto.firstName} ${dto.lastName}`,
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return employee;
  }

  @Get(':id')
  @Permissions('employees.read')
  findOne(@Param('id', ParseObjectIdPipe) id: string) {
    return this.employees.findOne(id);
  }

  @Patch(':id')
  @Permissions('employees.update')
  async update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const employee = await this.employees.update(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Employees',
        resourceId: id,
        resourceType: 'Employee',
        description: `Mise à jour de l'employé ${id}`,
        after: { ...dto },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return employee;
  }

  @Delete(':id')
  @Permissions('employees.delete')
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const result = await this.employees.remove(id, actor);
    await this.audit.record(
      {
        action: 'DELETE',
        module: 'Employees',
        resourceId: id,
        resourceType: 'Employee',
        description: `Suppression logique de l'employé ${id}`,
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return result;
  }
}
