import { Module } from '@nestjs/common';
import { StorageControlModule } from '../storage-control/storage-control.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [StorageControlModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
