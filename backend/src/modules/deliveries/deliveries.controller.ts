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
  CreateDeliveryDto,
  DeliveryActionDto,
  ListDeliveriesQueryDto,
  ReceiveDeliveryDto,
  TransitionDeliveryDto,
} from './dto/deliveries.dto.js';
import { DeliveriesService } from './deliveries.service.js';

@ApiTags('Deliveries')
@ApiBearerAuth()
@Controller('deliveries')
export class DeliveriesController {
  constructor(
    private readonly deliveries: DeliveriesService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @Permissions('deliveries.read')
  stats(@CurrentUser() actor: AuthenticatedUser) {
    return this.deliveries.stats(actor);
  }

  @Get()
  @Permissions('deliveries.read')
  list(@Query() query: ListDeliveriesQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.deliveries.list(query, actor);
  }

  @Post()
  @Permissions('deliveries.receive')
  async create(
    @Body() dto: CreateDeliveryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const delivery = await this.deliveries.create(dto, actor);
    await this.audit.record(
      {
        action: 'CREATE',
        module: 'Deliveries',
        resourceId: String(delivery.id),
        resourceType: 'Delivery',
        description: `Planification de la livraison ${String(delivery.reference)}`,
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return delivery;
  }

  @Get(':id')
  @Permissions('deliveries.read')
  findOne(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.deliveries.findOne(id, actor);
  }

  @Patch(':id/transition')
  @Permissions('deliveries.receive')
  async transition(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: TransitionDeliveryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const delivery = await this.deliveries.transition(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Deliveries',
        resourceId: id,
        resourceType: 'Delivery',
        description: `Passage de la livraison ${id} au statut ${dto.status}`,
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return delivery;
  }

  @Post(':id/receive')
  @Permissions('deliveries.receive')
  async receive(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: ReceiveDeliveryDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const delivery = await this.deliveries.receive(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'Deliveries',
        resourceId: id,
        resourceType: 'Delivery',
        description: `Réception de la livraison ${id}`,
        after: {
          items: dto.items.map((item) => ({
            materialId: item.materialId,
            acceptedQuantity: item.acceptedQuantity,
          })),
        },
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return delivery;
  }

  @Post(':id/dispatch')
  @Permissions('deliveries.receive')
  dispatch(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: DeliveryActionDto,
  ) {
    return this.deliveries.transition(id, { status: 'IN_TRANSIT', note: body?.note }, actor);
  }

  @Post(':id/inspect')
  @Permissions('deliveries.receive')
  inspect(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: DeliveryActionDto,
  ) {
    return this.deliveries.transition(
      id,
      { status: 'INSPECTION_PENDING', note: body?.note },
      actor,
    );
  }

  @Post(':id/reject')
  @Permissions('deliveries.receive')
  reject(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: DeliveryActionDto,
  ) {
    return this.deliveries.transition(id, { status: 'REJECTED', note: body?.note }, actor);
  }

  @Delete(':id')
  @Permissions('deliveries.receive')
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const result = await this.deliveries.remove(id, actor);
    await this.audit.record(
      {
        action: 'DELETE',
        module: 'Deliveries',
        resourceId: id,
        resourceType: 'Delivery',
        description: `Suppression logique de la livraison ${id}`,
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return result;
  }
}
