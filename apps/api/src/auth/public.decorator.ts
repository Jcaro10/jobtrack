import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';

/**
 * Opts a route out of the global JwtAuthGuard. Every other route requires a session, so a new
 * endpoint is protected by default and forgetting a decorator fails closed.
 */
export const Public = () => SetMetadata(IS_PUBLIC, true);
