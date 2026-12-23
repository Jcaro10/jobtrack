import { Controller, Get } from '@nestjs/common';
import { ApplicationsRepository } from '../applications/repositories/applications.repository.js';
import { CurrentUserId } from '../auth/current-user-id.decorator.js';
import { computeInsights, type Insights } from './insights.js';

/** Read-only statistics of the logged-in user's applications, computed on every request. */
@Controller('insights')
export class InsightsController {
  constructor(private readonly applications: ApplicationsRepository) {}

  @Get()
  async find(@CurrentUserId() userId: string): Promise<Insights> {
    return computeInsights(await this.applications.findTimelines(userId));
  }
}
