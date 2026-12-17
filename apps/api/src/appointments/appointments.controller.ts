import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { RequireModules } from '../auth/decorators/modules.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser } from '../auth/types';
import { AppointmentsService } from './appointments.service';
import {
  CreateAppointmentDto,
  ListAppointmentsQueryDto,
  UpdateAppointmentDto,
  UpdateDockDto,
} from './dto/appointment.dto';

@ApiTags('appointments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireModules('APPOINTMENTS')
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  // ---- Muelles ----
  @Get('docks')
  listDocks() {
    return this.appointments.listDocks();
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @Patch('docks/:id')
  updateDock(@Param('id') id: string, @Body() dto: UpdateDockDto) {
    return this.appointments.updateDock(id, dto);
  }

  // ---- Citas ----
  @Get('agenda')
  agenda(@Query('date') date: string) {
    return this.appointments.dayAgenda(date);
  }

  @Get()
  list(@Query() query: ListAppointmentsQueryDto) {
    return this.appointments.list(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.appointments.findById(id);
  }

  @Post()
  create(@Body() dto: CreateAppointmentDto, @CurrentUser() user: AuthenticatedUser) {
    return this.appointments.create(dto, user.id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateAppointmentDto) {
    return this.appointments.update(id, dto);
  }

  @Post(':id/arrive')
  arrive(@Param('id') id: string) {
    return this.appointments.markArrived(id);
  }

  @Post(':id/complete')
  complete(@Param('id') id: string) {
    return this.appointments.complete(id);
  }

  @Post(':id/no-show')
  noShow(@Param('id') id: string) {
    return this.appointments.markNoShow(id);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string) {
    return this.appointments.cancel(id);
  }
}
