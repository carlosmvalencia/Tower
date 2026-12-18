import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Response } from 'express';
import { ClientPortal } from '../auth/decorators/client-portal.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AnyModule } from '../auth/decorators/modules.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuthenticatedUser } from '../auth/types';
import { PortalInventoryQueryDto } from './portal.dto';
import { PortalService } from './portal.service';

/** Portal de clientes: solo consulta de su propio inventario. */
@ApiTags('portal')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@ClientPortal()
@Roles(UserRole.CLIENTE)
@AnyModule()
@Controller('portal')
export class PortalController {
  constructor(private readonly portal: PortalService) {}

  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.portal.me(user);
  }

  @Get('inventory')
  inventory(@CurrentUser() user: AuthenticatedUser, @Query() query: PortalInventoryQueryDto) {
    return this.portal.inventory(user, query);
  }

  @Get('inventory/export')
  async export(@CurrentUser() user: AuthenticatedUser, @Res() res: Response) {
    const { filename, buffer } = await this.portal.exportInventory(user);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"; filename*=UTF-8''${encodeURIComponent(filename)}`);
    res.send(buffer);
  }
}
