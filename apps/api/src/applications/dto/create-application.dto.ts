import {
  IsEmail,
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  APPLICATION_SOURCES,
  APPLICATION_STATUSES,
  WORK_MODES,
  type ApplicationSource,
  type ApplicationStatus,
  type WorkMode,
} from '../application.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Body accepted by `POST /applications`. The global ValidationPipe rejects any
 * request that breaks these rules (or sends unknown properties) with a 400
 * before it reaches the service.
 */
export class CreateApplicationDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  company: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  position: string;

  @IsIn(APPLICATION_STATUSES)
  status: ApplicationStatus;

  /** Calendar date, e.g. `2026-12-01`. */
  @Matches(DATE_ONLY, { message: 'appliedAt must be a date in YYYY-MM-DD format' })
  @IsISO8601({ strict: true })
  appliedAt: string;

  @IsOptional()
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(2048)
  jobUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  location?: string | null;

  @IsOptional()
  @IsIn(WORK_MODES)
  workMode?: WorkMode | null;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  salaryRange?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  contactName?: string | null;

  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  contactEmail?: string | null;

  @IsOptional()
  @IsIn(APPLICATION_SOURCES)
  source?: ApplicationSource | null;
}
