import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { CurrentUserId } from '../auth/current-user-id.decorator.js';
import type { StatusChange } from './application.js';
import type { ApplicationView } from './application-view.js';
import { ApplicationsService } from './applications.service.js';
import { ChangeStatusDto } from './dto/change-status.dto.js';
import { CreateApplicationDto } from './dto/create-application.dto.js';
import { UpdateApplicationDto } from './dto/update-application.dto.js';

/**
 * HTTP layer: maps routes to the service. No business rules live here.
 * Every route requires a session (global JwtAuthGuard) and acts for the logged-in user.
 */
@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Post()
  create(
    @CurrentUserId() userId: string,
    @Body() body: CreateApplicationDto,
  ): Promise<ApplicationView> {
    return this.applications.create(userId, body);
  }

  @Get()
  findAll(@CurrentUserId() userId: string): Promise<ApplicationView[]> {
    return this.applications.findAll(userId);
  }

  @Get(':id')
  findOne(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApplicationView> {
    return this.applications.findOne(userId, id);
  }

  @Patch(':id')
  update(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateApplicationDto,
  ): Promise<ApplicationView> {
    return this.applications.update(userId, id, body);
  }

  @Patch(':id/status')
  changeStatus(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ChangeStatusDto,
  ): Promise<ApplicationView> {
    return this.applications.changeStatus(userId, id, body.status);
  }

  @Get(':id/status-history')
  statusHistory(
    @CurrentUserId() userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<StatusChange[]> {
    return this.applications.statusHistory(userId, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@CurrentUserId() userId: string, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.applications.remove(userId, id);
  }
}
