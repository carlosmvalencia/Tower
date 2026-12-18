import { Module } from '@nestjs/common';
import { MaintenanceController } from './maintenance.controller';
import { MaintenanceService } from './maintenance.service';
import { PreOpController } from './preop.controller';
import { PreOpService } from './preop.service';
import { RoutinesController } from './routines.controller';
import { RoutinesService } from './routines.service';

@Module({
  controllers: [MaintenanceController, PreOpController, RoutinesController],
  providers: [MaintenanceService, PreOpService, RoutinesService],
  exports: [RoutinesService],
})
export class MaintenanceModule {}
