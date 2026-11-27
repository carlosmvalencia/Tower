import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CheckItemResult, CheckStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination.dto';

export class CheckItemAnswerDto {
  @ApiProperty({ description: 'key del ítem de la plantilla' })
  @IsString()
  key!: string;

  @ApiProperty({ enum: CheckItemResult })
  @IsEnum(CheckItemResult)
  result!: CheckItemResult;

  @ApiPropertyOptional({ description: 'Obligatoria cuando el resultado es FAIL' })
  @IsOptional()
  @IsString()
  observation?: string;
}

export class CreateCheckDto {
  @ApiProperty()
  @IsString()
  assetId!: string;

  @ApiPropertyOptional({ description: 'Horómetro al momento del chequeo' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  horometer?: number;

  @ApiPropertyOptional({ description: 'Nivel de carga de la batería (%)' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  batteryPct?: number;

  @ApiPropertyOptional({ description: 'Códigos de error que marca el display' })
  @IsOptional()
  @IsString()
  errorCodes?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiProperty({ type: [CheckItemAnswerDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CheckItemAnswerDto)
  items!: CheckItemAnswerDto[];
}

export class ListChecksQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assetId?: string;

  @ApiPropertyOptional({ enum: CheckStatus })
  @IsOptional()
  @IsEnum(CheckStatus)
  status?: CheckStatus;
}
