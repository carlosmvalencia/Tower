import { Module } from '@nestjs/common';
import { ForkliftTasksController } from './forklift-tasks.controller';
import { ForkliftTasksService } from './forklift-tasks.service';

@Module({
  controllers: [ForkliftTasksController],
  providers: [ForkliftTasksService],
})
export class ForkliftTasksModule {}
