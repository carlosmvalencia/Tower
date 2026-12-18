import { ApiPropertyOptional } from '@nestjs/swagger';
import { SystemModule, UserRole } from '@prisma/client';
import { NormalizeEmail } from '../../common/transforms';
import { ArrayUnique, IsArray, IsBoolean, IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export class UpdateUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @NormalizeEmail()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  fullName?: string;

  @ApiPropertyOptional({ enum: UserRole })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional({ enum: SystemModule, isArray: true, description: 'Módulos habilitados. El ADMIN los tiene todos.' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(SystemModule, { each: true })
  modules?: SystemModule[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Solo rol CLIENTE: la empresa cuyo inventario consulta' })
  @IsOptional()
  @IsString()
  customerId?: string | null;

  @ApiPropertyOptional({ minLength: 8 })
  @IsOptional()
  @IsString()
  @MinLength(8)
  password?: string;
}
