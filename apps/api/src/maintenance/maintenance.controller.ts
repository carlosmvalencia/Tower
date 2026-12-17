import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { RequireModules } from '../auth/decorators/modules.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/types';
import { MaintenanceService } from './maintenance.service';
import {
  AddPartDto,
  CompleteMaintenanceDto,
  CreateAssetDto,
  CreateMaintenanceDto,
  ListAssetsQueryDto,
  ListMaintenancesQueryDto,
  UpdateAssetDto,
  UpdateMaintenanceDto,
} from './dto/maintenance.dto';

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

@ApiTags('maintenance')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireModules('MAINTENANCE')
@Controller('maintenance')
export class MaintenanceController {
  constructor(private readonly maintenance: MaintenanceService) {}

  // ---- Equipos ----
  @Get('assets')
  listAssets(@Query() query: ListAssetsQueryDto) {
    return this.maintenance.listAssets(query);
  }

  @Get('assets/options')
  assetOptions() {
    return this.maintenance.assetOptions();
  }

  @Get('assets/:id')
  findAsset(@Param('id') id: string) {
    return this.maintenance.findAssetById(id);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @Post('assets')
  createAsset(@Body() dto: CreateAssetDto) {
    return this.maintenance.createAsset(dto);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @Patch('assets/:id')
  updateAsset(@Param('id') id: string, @Body() dto: UpdateAssetDto) {
    return this.maintenance.updateAsset(id, dto);
  }

  // ---- Mantenimientos ----
  @Get()
  list(@Query() query: ListMaintenancesQueryDto) {
    return this.maintenance.listMaintenances(query);
  }

  @Get('alerts')
  alerts() {
    return this.maintenance.alerts();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.maintenance.findMaintenanceById(id);
  }

  @Post()
  create(@Body() dto: CreateMaintenanceDto, @CurrentUser() user: AuthenticatedUser) {
    return this.maintenance.createMaintenance(dto, user.id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateMaintenanceDto) {
    return this.maintenance.updateMaintenance(id, dto);
  }

  @Post(':id/complete')
  complete(
    @Param('id') id: string,
    @Body() dto: CompleteMaintenanceDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.maintenance.complete(id, dto, user.id);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @Post(':id/cancel')
  cancel(@Param('id') id: string) {
    return this.maintenance.cancel(id);
  }

  // ---- Repuestos ----
  @Post(':id/parts')
  addPart(@Param('id') id: string, @Body() dto: AddPartDto) {
    return this.maintenance.addPart(id, dto);
  }

  @Delete(':id/parts/:partId')
  removePart(@Param('id') id: string, @Param('partId') partId: string) {
    return this.maintenance.removePart(id, partId);
  }

  // ---- Fotos ----
  @Post(':id/photos')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_PHOTO_BYTES } }))
  addPhoto(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.maintenance.addPhoto(id, file, user.id);
  }

  @Delete(':id/photos/:photoId')
  removePhoto(@Param('id') id: string, @Param('photoId') photoId: string) {
    return this.maintenance.removePhoto(id, photoId);
  }
}
