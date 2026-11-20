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
import { CurrentUser, Permissions, RequireAnyPermissions } from '../../common/decorators/index.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import { AuditService } from '../audit/audit.service.js';
import {
  CreatePurchaseOrderDto,
  ListPurchaseOrdersQueryDto,
  PurchaseOrderActionDto,
  TransitionPurchaseOrderDto,
  UpdatePurchaseOrderDto,
} from './dto/purchase-orders.dto.js';
import { PurchaseOrdersService } from './purchase-orders.service.js';

@ApiTags('Purchase orders')
@ApiBearerAuth()
@Controller('purchase-orders')
export class PurchaseOrdersController {
  constructor(
    private readonly orders: PurchaseOrdersService,
    private readonly audit: AuditService,
  ) {}

  @Get('stats')
  @Permissions('orders.read')
  stats(@CurrentUser() actor: AuthenticatedUser) {
    return this.orders.stats(actor);
  }

  @Get()
  @Permissions('orders.read')
  list(@Query() query: ListPurchaseOrdersQueryDto, @CurrentUser() actor: AuthenticatedUser) {
    return this.orders.list(query, actor);
  }

  @Post()
  @Permissions('orders.create')
  async create(
    @Body() dto: CreatePurchaseOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const order = await this.orders.create(dto, actor);
    await this.audit.record(
      {
        action: 'CREATE',
        module: 'PurchaseOrders',
        resourceId: String(order.id),
        resourceType: 'PurchaseOrder',
        description: `Création du bon de commande ${String(order.reference)}`,
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return order;
  }

  @Get(':id')
  @Permissions('orders.read')
  findOne(@Param('id', ParseObjectIdPipe) id: string, @CurrentUser() actor: AuthenticatedUser) {
    return this.orders.findOne(id, actor);
  }

  @Patch(':id')
  @Permissions('orders.create')
  async update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdatePurchaseOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const order = await this.orders.update(id, dto, actor);
    await this.audit.record(
      {
        action: 'UPDATE',
        module: 'PurchaseOrders',
        resourceId: id,
        resourceType: 'PurchaseOrder',
        description: `Mise à jour du bon de commande ${id}`,
        after: { ...dto },
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return order;
  }

  @Patch(':id/transition')
  @RequireAnyPermissions('orders.create', 'orders.approve', 'orders.cancel')
  async transition(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: TransitionPurchaseOrderDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const order = await this.orders.transition(id, dto, actor);
    await this.audit.record(
      {
        action:
          dto.status === 'APPROVED' ? 'APPROVE' : dto.status === 'REJECTED' ? 'REJECT' : 'UPDATE',
        module: 'PurchaseOrders',
        resourceId: id,
        resourceType: 'PurchaseOrder',
        description: `Passage du bon de commande ${id} au statut ${dto.status}`,
        severity: dto.status === 'CANCELLED' || dto.status === 'REJECTED' ? 'warning' : 'info',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return order;
  }

  @Post(':id/submit')
  @Permissions('orders.create')
  submit(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: PurchaseOrderActionDto,
  ) {
    return this.orders.transition(id, { status: 'PENDING_APPROVAL', note: body?.note }, actor);
  }

  @Post(':id/approve')
  @Permissions('orders.approve')
  approve(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: PurchaseOrderActionDto,
  ) {
    return this.orders.transition(id, { status: 'APPROVED', note: body?.note }, actor);
  }

  @Post(':id/reject')
  @Permissions('orders.approve')
  reject(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: PurchaseOrderActionDto,
  ) {
    return this.orders.transition(id, { status: 'REJECTED', note: body?.note }, actor);
  }

  @Post(':id/send')
  @Permissions('orders.create')
  send(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: PurchaseOrderActionDto,
  ) {
    return this.orders.transition(id, { status: 'SENT', note: body?.note }, actor);
  }

  @Post(':id/close')
  @Permissions('orders.approve')
  close(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: PurchaseOrderActionDto,
  ) {
    return this.orders.transition(id, { status: 'CLOSED', note: body?.note }, actor);
  }

  @Post(':id/cancel')
  @Permissions('orders.cancel')
  cancel(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Body() body: PurchaseOrderActionDto,
  ) {
    return this.orders.transition(id, { status: 'CANCELLED', note: body?.note }, actor);
  }

  @Delete(':id')
  @Permissions('orders.create')
  async remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: AuthenticatedUser,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    const result = await this.orders.remove(id, actor);
    await this.audit.record(
      {
        action: 'DELETE',
        module: 'PurchaseOrders',
        resourceId: id,
        resourceType: 'PurchaseOrder',
        description: `Suppression logique du bon de commande ${id}`,
        severity: 'warning',
        ipAddress: ip,
        userAgent,
      },
      actor,
    );
    return result;
  }
}
