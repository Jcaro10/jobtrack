import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_PIPE } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { ApplicationsModule } from './applications/applications.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    // Loads apps/api/.env (if present) into process.env; real environment
    // variables always win, which is how CI and production configure the API.
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    ApplicationsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Registered as a provider (not in main.ts) so e2e tests get it too.
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({
        whitelist: true, // strip properties without validation decorators...
        forbidNonWhitelisted: true, // ...and reject the request when any are sent
      }),
    },
  ],
})
export class AppModule {}
