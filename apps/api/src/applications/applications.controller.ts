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
import type { StatusChange } from './application.js';
import type { ApplicationView } from './application-view.js';
import { ApplicationsService } from './applications.service.js';
import { ChangeStatusDto } from './dto/change-status.dto.js';
import { CreateApplicationDto } from './dto/create-application.dto.js';
import { UpdateApplicationDto } from './dto/update-application.dto.js';

/** HTTP layer: maps routes to the service. No business rules live here. */
@Controller('applications')
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Post()
  create(@Body() body: CreateApplicationDto): Promise<ApplicationView> {
    return this.applications.create(body);
  }

  @Get()
  findAll(): Promise<ApplicationView[]> {
    return this.applications.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string): Promise<ApplicationView> {
    return this.applications.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateApplicationDto,
  ): Promise<ApplicationView> {
    return this.applications.update(id, body);
  }

  @Patch(':id/status')
  changeStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ChangeStatusDto,
  ): Promise<ApplicationView> {
    return this.applications.changeStatus(id, body.status);
  }

  @Get(':id/status-history')
  statusHistory(@Param('id', ParseUUIDPipe) id: string): Promise<StatusChange[]> {
    return this.applications.statusHistory(id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.applications.remove(id);
  }
}
