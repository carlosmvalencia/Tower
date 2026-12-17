import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { RequireModules } from '../auth/decorators/modules.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/types';
import { PreOpService } from './preop.service';
import { CreateCheckDto, ListChecksQueryDto } from './dto/preop.dto';

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

@ApiTags('preop-checks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireModules('MAINTENANCE')
@Controller('preop-checks')
export class PreOpController {
  constructor(private readonly preop: PreOpService) {}

  @Get('template')
  template() {
    return this.preop.template();
  }

  @Get()
  list(@Query() query: ListChecksQueryDto) {
    return this.preop.list(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.preop.findById(id);
  }

  @Post()
  create(@Body() dto: CreateCheckDto, @CurrentUser() user: AuthenticatedUser) {
    return this.preop.create(dto, user);
  }

  @Post(':id/create-corrective')
  createCorrective(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.preop.createCorrective(id, user);
  }

  @Post(':id/photos')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_PHOTO_BYTES } }))
  addPhoto(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.preop.addPhoto(id, file, user.id);
  }
}
