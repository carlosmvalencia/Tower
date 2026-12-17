import { Body, Controller, Get, Param, Patch, Post, Query, UploadedFiles, UseGuards, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { RequireModules } from '../auth/decorators/modules.decorator';
import { AuthenticatedUser } from '../auth/types';
import { ChangeReturnStatusDto, CreateReturnDto, ListReturnsQueryDto, UpdateReturnDto } from './dto/return.dto';
import { ReturnsService } from './returns.service';

const photos = () => FilesInterceptor('photos', 10, { limits: { fileSize: 10 * 1024 * 1024 } });

@ApiTags('returns')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireModules('RETURNS')
@Controller('returns')
export class ReturnsController {
  constructor(private readonly returns: ReturnsService) {}

  @Get()
  list(@Query() query: ListReturnsQueryDto) {
    return this.returns.list(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.returns.findById(id);
  }

  @Post()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(photos())
  create(
    @Body() dto: CreateReturnDto,
    @UploadedFiles() files: Express.Multer.File[],
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.returns.create(dto, files, user);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateReturnDto, @CurrentUser() user: AuthenticatedUser) {
    return this.returns.update(id, dto, user);
  }

  // Los permisos dependen del cambio (ver return-flow.ts), no de la ruta.
  @Post(':id/status')
  changeStatus(@Param('id') id: string, @Body() dto: ChangeReturnStatusDto, @CurrentUser() user: AuthenticatedUser) {
    return this.returns.changeStatus(id, dto, user);
  }

  @Post(':id/photos')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(photos())
  addPhotos(
    @Param('id') id: string,
    @UploadedFiles() files: Express.Multer.File[],
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.returns.addPhotos(id, files, user);
  }
}
