import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { StockModule } from '../stock/stock.module';
import { ReceiptsController } from './receipts.controller';
import { ReceiptsService } from './receipts.service';

@Module({
  imports: [SettingsModule, StockModule],
  controllers: [ReceiptsController],
  providers: [ReceiptsService],
  exports: [ReceiptsService],
})
export class ReceiptsModule {}
