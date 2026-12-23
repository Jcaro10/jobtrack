import { Module } from '@nestjs/common';
import { ApplicationsController } from './applications.controller.js';
import { ApplicationsService } from './applications.service.js';
import { ApplicationsRepository } from './repositories/applications.repository.js';
import { PrismaApplicationsRepository } from './repositories/prisma-applications.repository.js';

@Module({
  controllers: [ApplicationsController],
  providers: [
    ApplicationsService,
    // Whoever asks for ApplicationsRepository receives the Prisma implementation.
    { provide: ApplicationsRepository, useClass: PrismaApplicationsRepository },
  ],
  exports: [ApplicationsRepository],
})
export class ApplicationsModule {}
