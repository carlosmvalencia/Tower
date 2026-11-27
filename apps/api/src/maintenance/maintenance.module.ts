import { Module } from '@nestjs/common';
import { MaintenanceController } from './maintenance.controller';
import { MaintenanceService } from './maintenance.service';
import { PreOpController } from './preop.controller';
import { PreOpService } from './preop.service';

@Module({
  controllers: [MaintenanceController, PreOpController],
  providers: [MaintenanceService, PreOpService],
})
export class MaintenanceModule {}
