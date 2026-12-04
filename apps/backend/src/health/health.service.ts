import { Injectable } from '@nestjs/common';
import { HealthResponse, ReadinessResponse, APPLICATION_METADATA } from '@ignitron/shared';
import { PrismaService } from '../database/prisma.service';
import { Judge0ClientService } from '../code-execution/judge0-client.service';

@Injectable()
export class HealthService {
  private readonly startupTime = Date.now();

  constructor(
    private readonly prisma: PrismaService,
    private readonly judge0Client: Judge0ClientService,
  ) {}

  getHealth(): HealthResponse {
    const rawCommit = (process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || '').trim();
    return {
      status: 'ok',
      application: APPLICATION_METADATA.name,
      service: 'backend',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor((Date.now() - this.startupTime) / 1000),
      environment: process.env.NODE_ENV || 'development',
      version: '2026.12.03-r2-archive',
      buildCommit: rawCommit ? rawCommit.slice(0, 12) : 'local',
    };
  }

  async getReadiness(): Promise<{ isReady: boolean; response: ReadinessResponse }> {
    const isDbConnected = await this.prisma.ping();

    const response: ReadinessResponse = {
      status: isDbConnected ? 'ready' : 'not_ready',
      application: APPLICATION_METADATA.name,
      service: 'backend',
      timestamp: new Date().toISOString(),
      checks: {
        api: 'ok',
        database: isDbConnected ? 'connected' : 'disconnected',
      },
    };

    return {
      isReady: isDbConnected,
      response,
    };
  }

  /**
   * Administrator-only detailed system health (never exposes secrets, URLs, or stack traces)
   */
  async getSystemDetails() {
    const [isDbConnected, judge0Health, activeSessions] = await Promise.all([
      this.prisma.ping(),
      this.judge0Client.getHealth(),
      this.prisma.teamSession.count({ where: { status: 'ACTIVE' } }).catch(() => null),
    ]);

    const mem = process.memoryUsage();
    const queue = this.judge0Client.getQueueMetrics();
    const isJudge0Healthy = judge0Health.status === 'healthy';

    const overallStatus = !isDbConnected
      ? 'unhealthy'
      : !isJudge0Healthy
      ? 'degraded'
      : 'healthy';

    return {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor((Date.now() - this.startupTime) / 1000),
      database: {
        connected: isDbConnected,
      },
      judge0: {
        status: judge0Health.status,
        queue,
      },
      sessions: {
        activeTeamTerminals: activeSessions,
      },
      process: {
        memoryRssMb: Math.round(mem.rss / (1024 * 1024)),
        heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
        heapTotalMb: Math.round(mem.heapTotal / (1024 * 1024)),
      },
    };
  }
}
