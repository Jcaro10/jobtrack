import { OmitType, PartialType } from '@nestjs/mapped-types';
import {
  IsIn,
  IsISO8601,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { APPLICATION_STATUSES, type ApplicationStatus } from '../application.js';
import { CreateApplicationDto } from './create-application.dto.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const REQUIRED_FIELDS = ['company', 'position', 'status', 'appliedAt'] as const;

/** Validate only when the field is sent; `null` is still rejected. */
const IfPresent = () => ValidateIf((_object, value) => value !== undefined);

/**
 * Body accepted by `PATCH /applications/:id`. Every field is optional.
 * Optional fields can be cleared with `null`; required ones (company,
 * position, status, appliedAt) can be changed but never cleared.
 */
export class UpdateApplicationDto extends PartialType(
  OmitType(CreateApplicationDto, REQUIRED_FIELDS),
) {
  @IfPresent()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  company?: string;

  @IfPresent()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  position?: string;

  @IfPresent()
  @IsIn(APPLICATION_STATUSES)
  status?: ApplicationStatus;

  @IfPresent()
  @Matches(DATE_ONLY, { message: 'appliedAt must be a date in YYYY-MM-DD format' })
  @IsISO8601({ strict: true })
  appliedAt?: string;
}
