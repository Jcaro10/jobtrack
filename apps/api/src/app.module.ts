import { type MiddlewareConsumer, Module, type NestModule, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_PIPE } from '@nestjs/core';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import cookieParser from 'cookie-parser';
import { ApplicationsModule } from './applications/applications.module.js';
import { AuthModule } from './auth/auth.module.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { InsightsModule } from './insights/insights.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    // Loads apps/api/.env (if present) into process.env; real environment
    // variables always win, which is how CI and production configure the API.
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    AuthModule,
    ApplicationsModule,
    InsightsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Every route requires a session unless marked @Public() (fails closed for new routes).
    { provide: APP_GUARD, useExisting: JwtAuthGuard },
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
export class AppModule implements NestModule {
  // Applied here (not in main.ts) so e2e tests get it too. Fills request.cookies.
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(cookieParser()).forRoutes('*path');
  }
}
