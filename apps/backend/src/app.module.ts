import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import configuration from './config/configuration';
import {
  TeamAwareThrottlerGuard,
  extractClientIp,
} from './common/guards/team-aware-throttler.guard';
import { HealthModule } from './health/health.module';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { AdminModule } from './admin/admin.module';
import { CompetitionModule } from './competition/competition.module';
import { CodeExecutionModule } from './code-execution/code-execution.module';
import { WorkspaceModule } from './workspace/workspace.module';
import { AnnouncementModule } from './announcement/announcement.module';
import { ProctoringModule } from './proctoring/proctoring.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: ['../../.env', '.env'],
    }),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60000,
        limit: 1200, // Generous baseline so 50-team NAT polling/autosaving is never blocked
      },
      {
        name: 'ipSpray',
        ttl: 60000,
        limit: 2000, // High baseline; tightened on auth routes to stop multi-account spraying
        getTracker: (req) => extractClientIp(req),
      },
    ]),
    DatabaseModule,
    HealthModule,
    AuthModule,
    AdminModule,
    CompetitionModule,
    CodeExecutionModule,
    WorkspaceModule,
    AnnouncementModule,
    ProctoringModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: TeamAwareThrottlerGuard,
    },
  ],
})
export class AppModule {}
