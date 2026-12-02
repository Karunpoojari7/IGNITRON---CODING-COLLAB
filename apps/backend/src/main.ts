import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('app.port') || 4000;
  const apiPrefix = configService.get<string>('app.apiPrefix') || 'api';

  // Trust Render / reverse-proxy TLS headers only for configured proxy hops (1 in production, 0 in direct local dev)
  const isProdEnv = configService.get<string>('app.nodeEnv') === 'production';
  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS ?? (isProdEnv ? 1 : 0));
  const httpAdapter = app.getHttpAdapter();
  if (httpAdapter?.getInstance && trustProxyHops > 0) {
    httpAdapter.getInstance().set('trust proxy', trustProxyHops);
  }

  // Global API route prefix
  app.setGlobalPrefix(apiPrefix);

  // Prevent browser caching on all API endpoints (anti-bfcache, logout protection)
  app.use((_req: any, res: any, next: any) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // Cookie parser middleware for HttpOnly JWT session tokens
  app.use(cookieParser());

  // CORS configuration for explicitly approved production/staging and local dev origins
  const frontendUrlEnv = process.env.FRONTEND_URL || process.env.ALLOWED_ORIGINS;
  const configuredOrigins = frontendUrlEnv
    ? frontendUrlEnv.split(',').map((u) => u.trim().replace(/\/+$/, '')).filter(Boolean)
    : [];
  const isProduction = configService.get<string>('app.nodeEnv') === 'production';

  // Apply Helmet browser security headers
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'", ...configuredOrigins],
        },
      },
    }),
  );

  app.enableCors({
    origin: (origin, callback) => {
      // Allow requests with no origin (server-to-server, health checks, curl)
      if (!origin) {
        return callback(null, true);
      }

      // Allow explicitly configured FRONTEND_URL / ALLOWED_ORIGINS
      if (configuredOrigins.includes(origin)) {
        return callback(null, true);
      }

      // Allow local development origins only outside production
      if (
        !isProduction &&
        (/^http:\/\/localhost:(5173|3000|4000)$/.test(origin) ||
          /^http:\/\/127\.0\.0\.1:(5173|3000|4000)$/.test(origin))
      ) {
        return callback(null, true);
      }

      callback(new Error(`CORS error: Origin ${origin} not permitted`));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Accept', 'X-Requested-With'],
    credentials: true,
  });

  // Global request validation pipeline
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Global exception filter and request logging interceptor
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new LoggingInterceptor());

  await app.listen(port);
  logger.log(`====================================================`);
  logger.log(`IGNITRON 2K26 Backend Server running`);
  logger.log(`Environment: ${configService.get<string>('app.nodeEnv')}`);
  logger.log(`Base URL:    http://localhost:${port}/${apiPrefix}`);
  logger.log(`Health API:  http://localhost:${port}/${apiPrefix}/health`);
  logger.log(`====================================================`);
}

bootstrap().catch((err) => {
  console.error('Fatal error during backend bootstrapping:', err);
  process.exit(1);
});

