import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiExcludeController, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { RequireModules } from '../auth/decorators/modules.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuthenticatedUser } from '../auth/types';
import { DiscardExpectedDto, SandorCancelDto, SandorReturnDto } from './dto/sandor-return.dto';
import { ExpectedReturnsService } from './expected-returns.service';
import { SandorGuard } from './sandor.guard';

/** Entrada para la API de Sandor (no la usa la web). */
@ApiExcludeController()
@UseGuards(SandorGuard)
@Controller('integrations/sandor')
export class SandorIntegrationController {
  constructor(private readonly expected: ExpectedReturnsService) {}

  @Get('ping')
  ping() {
    return { ok: true };
  }

  @Post('returns')
  @HttpCode(HttpStatus.OK)
  report(@Body() dto: SandorReturnDto) {
    return this.expected.report(dto);
  }

  @Post('returns/cancel')
  @HttpCode(HttpStatus.OK)
  cancel(@Body() dto: SandorCancelDto) {
    return this.expected.cancel(dto);
  }
}

/** Devoluciones en camino, vistas desde bodega. */
@ApiTags('returns')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@RequireModules('RETURNS')
@Controller('expected-returns')
export class ExpectedReturnsController {
  constructor(private readonly expected: ExpectedReturnsService) {}

  @Get()
  list() {
    return this.expected.listPending();
  }

  @Get('late')
  late() {
    return this.expected.countLate();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.expected.findById(id);
  }

  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @Post(':id/discard')
  discard(@Param('id') id: string, @Body() dto: DiscardExpectedDto, @CurrentUser() user: AuthenticatedUser) {
    return this.expected.discard(id, dto.note, user);
  }
}
