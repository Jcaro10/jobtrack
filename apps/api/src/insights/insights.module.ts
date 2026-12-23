import { Module } from '@nestjs/common';
import { ApplicationsModule } from '../applications/applications.module.js';
import { InsightsController } from './insights.controller.js';

@Module({
  imports: [ApplicationsModule],
  controllers: [InsightsController],
})
export class InsightsModule {}
