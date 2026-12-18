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
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireModules } from '../auth/decorators/modules.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuthenticatedUser } from '../auth/types';
import {
  CreateRoutinePlanDto,
  FinishRoutineTaskDto,
  ListRoutineTasksQueryDto,
  ReassignRoutineTaskDto,
  SkipRoutineTaskDto,
  UpdateRoutinePlanDto,
} from './dto/routine.dto';
import { RoutinesService } from './routines.service';

const MAX_PHOTO_BYTES = 10 * 1024 * 1024;

/** Cronograma de aseo y preventivos del CEDI (dentro del módulo Mantenimiento). */
@ApiTags('routines')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireModules('MAINTENANCE')
@Controller('routines')
export class RoutinesController {
  constructor(private readonly routines: RoutinesService) {}

  // ---- Planes ----
  @Get('plans')
  plans() {
    return this.routines.listPlans();
  }

  @Get('people')
  people() {
    return this.routines.people();
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @Post('plans')
  createPlan(@Body() dto: CreateRoutinePlanDto, @CurrentUser() user: AuthenticatedUser) {
    return this.routines.createPlan(dto, user);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @Patch('plans/:id')
  updatePlan(@Param('id') id: string, @Body() dto: UpdateRoutinePlanDto) {
    return this.routines.updatePlan(id, dto);
  }

  @Roles(UserRole.ADMIN)
  @Delete('plans/:id')
  removePlan(@Param('id') id: string) {
    return this.routines.removePlan(id);
  }

  // ---- Tareas ----
  @Get('summary')
  summary(@CurrentUser() user: AuthenticatedUser) {
    return this.routines.summary(user);
  }

  @Get('tasks')
  tasks(@Query() query: ListRoutineTasksQueryDto, @CurrentUser() user: AuthenticatedUser) {
    return this.routines.listTasks(query, user);
  }

  @Get('tasks/:id')
  task(@Param('id') id: string) {
    return this.routines.findTask(id);
  }

  // Solo el responsable la marca hecha: lo valida el servicio.
  @Post('tasks/:id/done')
  finish(@Param('id') id: string, @Body() dto: FinishRoutineTaskDto, @CurrentUser() user: AuthenticatedUser) {
    return this.routines.finish(id, dto, user);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @Post('tasks/:id/skip')
  skip(@Param('id') id: string, @Body() dto: SkipRoutineTaskDto, @CurrentUser() user: AuthenticatedUser) {
    return this.routines.skip(id, dto.reason, user);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @Patch('tasks/:id')
  reassign(@Param('id') id: string, @Body() dto: ReassignRoutineTaskDto) {
    return this.routines.reassign(id, dto.responsibleId);
  }

  @Post('tasks/:id/photos')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: MAX_PHOTO_BYTES } }))
  addPhoto(
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.routines.addPhoto(id, file, user);
  }

  @Delete('tasks/:id/photos/:photoId')
  removePhoto(@Param('id') id: string, @Param('photoId') photoId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.routines.removePhoto(id, photoId, user);
  }
}
