import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SystemModule, UserRole } from '@prisma/client';
import { NormalizeEmail } from '../../common/transforms';
import { ArrayUnique, IsArray, IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateUserDto {
  @ApiProperty()
  @NormalizeEmail()
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  fullName!: string;

  @ApiProperty({ enum: UserRole })
  @IsEnum(UserRole)
  role!: UserRole;

  @ApiPropertyOptional({ enum: SystemModule, isArray: true, description: 'Módulos habilitados. El ADMIN los tiene todos.' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(SystemModule, { each: true })
  modules?: SystemModule[];

  /**
   * Si no se especifica, el backend genera una contraseña temporal aleatoria
   * y la devuelve UNA SOLA VEZ en la respuesta para entregársela al usuario.
   */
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
