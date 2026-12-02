import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { HealthService } from './health.service';
import { HealthResponse, ReadinessResponse } from '@ignitron/shared';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @HttpCode(HttpStatus.OK)
  getHealth(): HealthResponse {
    return this.healthService.getHealth();
  }

  @Get('ready')
  async getReadiness(
    @Res({ passthrough: true }) res: Response,
  ): Promise<ReadinessResponse> {
    const { isReady, response } = await this.healthService.getReadiness();
    res.status(isReady ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return response;
  }

  @Get('details')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @HttpCode(HttpStatus.OK)
  async getSystemDetails() {
    const details = await this.healthService.getSystemDetails();
    return { success: true, data: details };
  }
}
