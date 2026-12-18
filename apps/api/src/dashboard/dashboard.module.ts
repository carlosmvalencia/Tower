import { Module } from '@nestjs/common';
import { MaintenanceModule } from '../maintenance/maintenance.module';
import { StorageControlModule } from '../storage-control/storage-control.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [StorageControlModule, MaintenanceModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
