import { Controller, Get, Param } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Permissions } from '../../common/decorators/index.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { AuditService, type AuditQueryDto } from './audit.service.js';
import { Query } from '@nestjs/common';
import { BusinessException } from '../../common/exceptions/business.exception.js';

@ApiTags('Audit')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @Permissions('audit.read')
  list(@Query() query: AuditQueryDto) {
    return this.auditService.list(query);
  }

  @Get('modules')
  @Permissions('audit.read')
  modules() {
    return this.auditService.modules();
  }

  @Get(':id')
  @Permissions('audit.read')
  async findOne(@Param('id', ParseObjectIdPipe) id: string) {
    const log = await this.auditService.findOne(id);
    if (!log) throw BusinessException.notFound("Entrée d'audit");
    return log;
  }
}
