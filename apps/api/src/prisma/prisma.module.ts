import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

/** Shares one PrismaService (one connection pool) across the whole API. */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
