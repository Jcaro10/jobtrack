import { IsIn } from 'class-validator';
import { APPLICATION_STATUSES, type ApplicationStatus } from '../application.js';

/**
 * Body accepted by `PATCH /applications/:id/status`. Only the value is
 * validated here; whether the pipeline allows the move is a business rule
 * checked by the service (409 Conflict when it does not).
 */
export class ChangeStatusDto {
  @IsIn(APPLICATION_STATUSES)
  status: ApplicationStatus;
}
