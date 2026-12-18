import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireModules } from '../auth/decorators/modules.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuthenticatedUser } from '../auth/types';
import { CancelDto } from '../common/cancel.dto';
import {
  CreateForkliftTaskDto,
  FinishForkliftTaskDto,
  ListForkliftTasksQueryDto,
  UpdateForkliftTaskDto,
} from './dto/forklift-task.dto';
import { ForkliftTasksService } from './forklift-tasks.service';

@ApiTags('forklift-tasks')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireModules('FORKLIFT_TASKS')
@Controller('forklift-tasks')
export class ForkliftTasksController {
  constructor(private readonly tasks: ForkliftTasksService) {}

  @Get()
  list(@Query() query: ListForkliftTasksQueryDto) {
    return this.tasks.list(query);
  }

  @Get('operators')
  operators() {
    return this.tasks.operators();
  }

  @Get('forklifts')
  forklifts() {
    return this.tasks.forklifts();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.tasks.findById(id);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @Post()
  create(@Body() dto: CreateForkliftTaskDto, @CurrentUser() user: AuthenticatedUser) {
    return this.tasks.create(dto, user);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateForkliftTaskDto) {
    return this.tasks.update(id, dto);
  }

  // Solo el montacarguista asignado inicia y termina: lo valida el servicio.
  @Post(':id/start')
  start(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.tasks.start(id, user);
  }

  @Post(':id/finish')
  finish(@Param('id') id: string, @Body() dto: FinishForkliftTaskDto, @CurrentUser() user: AuthenticatedUser) {
    return this.tasks.finish(id, dto, user);
  }

  @Roles(UserRole.ADMIN)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.tasks.remove(id);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @Post(':id/cancel')
  cancel(@Param('id') id: string, @Body() dto: CancelDto, @CurrentUser() user: AuthenticatedUser) {
    return this.tasks.cancel(id, dto.reason, user);
  }
}
