import { Module } from '@nestjs/common';
import { ExpectedReturnsService } from './expected-returns.service';
import { ExpectedReturnsController, SandorIntegrationController } from './sandor.controller';

@Module({
  controllers: [SandorIntegrationController, ExpectedReturnsController],
  providers: [ExpectedReturnsService],
})
export class SandorModule {}
