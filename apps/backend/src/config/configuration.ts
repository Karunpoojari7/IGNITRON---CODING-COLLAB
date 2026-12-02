export interface AuthConfig {
  jwtSecret: string;
  jwtExpiresIn: string;
  adminEmail: string;
  adminPassword: string;
  adminFullName: string;
}

export interface AppConfig {
  nodeEnv: string;
  port: number;
  apiPrefix: string;
  databaseUrl?: string;
  auth: AuthConfig;
}

export default (): { app: AppConfig } => {
  const port = parseInt(process.env.PORT || process.env.BACKEND_PORT || '4000', 10);
  const nodeEnv = process.env.NODE_ENV || 'development';
  const apiPrefix = process.env.API_PREFIX || 'api';
  const databaseUrl = process.env.DATABASE_URL;

  const jwtSecret = (process.env.JWT_SECRET || '').trim();
  if (nodeEnv === 'production' && jwtSecret.length < 32) {
    throw new Error(
      'FATAL: JWT_SECRET must be explicitly configured with at least 32 characters in production.',
    );
  }

  const auth: AuthConfig = {
    jwtSecret:
      jwtSecret ||
      (nodeEnv === 'production'
        ? ''
        : 'ignitron-2k26-secret-development-key-change-in-production'),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
    adminEmail: process.env.ADMIN_EMAIL || (nodeEnv === 'production' ? '' : 'admin@ignitron.local'),
    adminPassword: process.env.ADMIN_PASSWORD || '',
    adminFullName:
      process.env.ADMIN_FULL_NAME || 'IGNITRON System Administrator',
  };

  return {
    app: {
      nodeEnv,
      port,
      apiPrefix,
      databaseUrl,
      auth,
    },
  };
};
