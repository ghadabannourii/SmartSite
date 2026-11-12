import { ApiProperty } from '@nestjs/swagger';
import { ArrayUnique, IsArray, IsBoolean, IsIn, IsOptional } from 'class-validator';
import { PERMISSIONS } from '../../../common/constants/permissions.js';

export class UpdateRolePermissionsDto {
  @ApiProperty({ type: [String], description: 'Liste complète des permissions du rôle' })
  @IsArray()
  @ArrayUnique()
  @IsIn(PERMISSIONS as unknown as string[], { each: true })
  permissions!: string[];
}

export class ToggleRolePermissionDto {
  @ApiProperty({ example: 'projects.read' })
  @IsIn(PERMISSIONS as unknown as string[])
  permission!: string;

  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;
}

export class GroupRolePermissionsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayUnique()
  @IsIn(PERMISSIONS as unknown as string[], { each: true })
  permissions!: string[];

  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;
}

export class SetUserOverrideDto {
  @ApiProperty({ type: [String], required: false })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(PERMISSIONS as unknown as string[], { each: true })
  granted?: string[];

  @ApiProperty({ type: [String], required: false })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(PERMISSIONS as unknown as string[], { each: true })
  revoked?: string[];
}
