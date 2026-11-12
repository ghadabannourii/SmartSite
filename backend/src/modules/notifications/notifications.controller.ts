import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Permissions } from '../../common/decorators/index.js';
import type { AuthenticatedUser } from '../../common/interfaces/authenticated-user.interface.js';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe.js';
import {
  CreateNotificationDto,
  ListNotificationsQueryDto,
  MarkReadDto,
} from './dto/notifications.dto.js';
import { NotificationsService } from './notifications.service.js';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get('count')
  @ApiOperation({ summary: "Nombre de notifications non lues pour l'utilisateur connecte" })
  @Permissions('notifications.read')
  unreadCount(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.unreadCount(user.id).then((count) => ({ count }));
  }

  @Get()
  @ApiOperation({ summary: "Liste paginee des notifications de l'utilisateur connecte" })
  @Permissions('notifications.read')
  list(@Query() query: ListNotificationsQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.notifications.list(query, user);
  }

  @Post()
  @ApiOperation({ summary: 'Creer une notification (admin uniquement)' })
  @Permissions('notifications.manage')
  create(@Body() dto: CreateNotificationDto) {
    return this.notifications.create(dto);
  }

  @Get(':id')
  @ApiOperation({ summary: "Detail d'une notification" })
  @Permissions('notifications.read')
  findOne(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.notifications.findOne(id, user);
  }

  @Patch('mark-read')
  @ApiOperation({ summary: 'Marquer plusieurs notifications comme lues' })
  @Permissions('notifications.read')
  markRead(@Body() dto: MarkReadDto, @CurrentUser() user: AuthenticatedUser) {
    return this.notifications.markRead(dto.ids, user);
  }

  @Patch('mark-all-read')
  @ApiOperation({ summary: 'Marquer toutes les notifications comme lues' })
  @Permissions('notifications.read')
  markAllRead(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.markAllRead(user);
  }

  @Patch(':id/mark-unread')
  @ApiOperation({ summary: 'Marquer une notification comme non lue' })
  @Permissions('notifications.read')
  markUnread(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.notifications.markUnread(id, user);
  }

  @Delete('all')
  @ApiOperation({ summary: 'Supprimer (logiquement) toutes ses notifications' })
  @Permissions('notifications.read')
  removeAll(@CurrentUser() user: AuthenticatedUser) {
    return this.notifications.removeAll(user);
  }

  @Delete(':id')
  @ApiOperation({ summary: "Supprimer (logiquement) une notification" })
  @Permissions('notifications.read')
  remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.notifications.remove(id, user);
  }
}
