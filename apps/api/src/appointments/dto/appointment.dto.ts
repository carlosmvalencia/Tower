import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AppointmentPurpose, AppointmentStatus } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MinLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination.dto';

export class CreateAppointmentDto {
  @ApiProperty()
  @IsString()
  dockId!: string;

  @ApiProperty({ enum: AppointmentPurpose })
  @IsEnum(AppointmentPurpose)
  purpose!: AppointmentPurpose;

  @ApiProperty({ description: 'Inicio (ISO, hora local de la bodega)' })
  @IsDateString()
  startAt!: string;

  @ApiProperty({ description: 'Fin (ISO)' })
  @IsDateString()
  endAt!: string;

  @ApiProperty({ description: 'Proveedor / transportador que llega' })
  @IsString()
  @MinLength(2)
  partyName!: string;

  @ApiPropertyOptional({ description: 'Cliente de Tower relacionado' })
  @IsOptional()
  @IsString()
  customerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vehiclePlate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  driverName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactPhone?: string;

  @ApiPropertyOptional({ description: 'Mercancía esperada, ej: 24 estibas / 800 cajas' })
  @IsOptional()
  @IsString()
  expected?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateAppointmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dockId?: string;

  @ApiPropertyOptional({ enum: AppointmentPurpose })
  @IsOptional()
  @IsEnum(AppointmentPurpose)
  purpose?: AppointmentPurpose;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  partyName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customerId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  vehiclePlate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  driverName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  expected?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdateDockDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  restriction?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class ListAppointmentsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Día AAAA-MM-DD (agenda del día)' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;

  @ApiPropertyOptional({ enum: AppointmentStatus })
  @IsOptional()
  @IsEnum(AppointmentStatus)
  status?: AppointmentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dockId?: string;
}
