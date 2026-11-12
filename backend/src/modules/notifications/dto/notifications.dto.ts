import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsMongoId,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_PRIORITIES,
  type NotificationCategory,
} from '../../../common/constants/enums.js';
import { PaginationQueryDto } from '../../../common/dto/pagination.dto.js';
import type { NotificationPriority } from '../schemas/notification.schema.js';

export class CreateNotificationDto {
  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(1000)
  message!: string;

  @ApiProperty({ enum: NOTIFICATION_CATEGORIES })
  @IsIn(NOTIFICATION_CATEGORIES as unknown as string[])
  category!: NotificationCategory;

  @ApiPropertyOptional({ enum: NOTIFICATION_PRIORITIES })
  @IsOptional()
  @IsIn(NOTIFICATION_PRIORITIES as unknown as string[])
  priority?: NotificationPriority;

  @ApiProperty({ description: 'ID du destinataire (User ObjectId)' })
  @IsMongoId()
  recipientId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsMongoId()
  actorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  link?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  resourceType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  resourceId?: string;
}

export class ListNotificationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: NOTIFICATION_CATEGORIES })
  @IsOptional()
  @IsIn(NOTIFICATION_CATEGORIES as unknown as string[])
  category?: NotificationCategory;

  @ApiPropertyOptional({ enum: NOTIFICATION_PRIORITIES })
  @IsOptional()
  @IsIn(NOTIFICATION_PRIORITIES as unknown as string[])
  priority?: NotificationPriority;

  @ApiPropertyOptional({ description: 'true = non lues seulement' })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  unreadOnly?: boolean;
}

export class MarkReadDto {
  @ApiProperty({ type: [String], description: 'IDs des notifications à marquer comme lues' })
  @IsArray()
  @IsMongoId({ each: true })
  ids!: string[];
}
