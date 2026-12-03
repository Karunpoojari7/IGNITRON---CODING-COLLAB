import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  BadRequestException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import {
  OFFICIAL_JUDGE0_LANGUAGES,
  SupportedLanguageItem,
  Judge0SubmissionResponse,
  NormalizedExecutionStatus,
  EXECUTION_LIMITS,
} from '@ignitron/shared';

export type Judge0DiagnosticCode =
  | 'JUDGE0_CONFIG_MISSING'
  | 'JUDGE0_AUTH_FAILED'
  | 'JUDGE0_RATE_LIMITED'
  | 'JUDGE0_DNS_FAILED'
  | 'JUDGE0_CONNECTION_REFUSED'
  | 'JUDGE0_TIMEOUT'
  | 'JUDGE0_UPSTREAM_ERROR'
  | 'JUDGE0_SUBMISSION_REJECTED'
  | 'JUDGE0_POLLING_FAILED';

@Injectable()
export class Judge0ClientService {
  private readonly logger = new Logger(Judge0ClientService.name);
  private readonly judge0Url: string;
  private readonly judge0AuthToken: string;
  private readonly judge0ApiKey: string;
  private readonly judge0ApiHost: string;
  private readonly maxConcurrent: number;
  private readonly maxQueued: number;
  private activeExecutions = 0;
  private readonly waitQueue: Array<() => void> = [];

  constructor(private readonly configService: ConfigService) {
    const isProd = this.isProduction();
    const configuredUrl = (
      this.configService.get<string>('JUDGE0_API_URL') ||
      process.env.JUDGE0_API_URL ||
      ''
    ).trim();

    this.judge0Url = (configuredUrl || (isProd ? '' : 'http://localhost:2358')).replace(/\/+$/, '');
    this.judge0AuthToken = (
      this.configService.get<string>('JUDGE0_AUTH_TOKEN') ||
      process.env.JUDGE0_AUTH_TOKEN ||
      ''
    ).trim();
    this.judge0ApiKey = (
      this.configService.get<string>('JUDGE0_API_KEY') ||
      process.env.JUDGE0_API_KEY ||
      ''
    ).trim();
    const configuredHost = (
      this.configService.get<string>('JUDGE0_API_HOST') ||
      process.env.JUDGE0_API_HOST ||
      ''
    ).trim();
    this.judge0ApiHost = configuredHost || this.extractHost(this.judge0Url);
    this.maxConcurrent = Math.max(1, Number(process.env.JUDGE0_MAX_CONCURRENT || 4));
    this.maxQueued = Math.max(1, Number(process.env.JUDGE0_MAX_QUEUE || 80));

    if (isProd && this.isInvalidProductionJudge0Url(this.judge0Url)) {
      this.logger.error(
        JSON.stringify({
          event: 'JUDGE0_STARTUP_CONFIG_ERROR',
          code: 'JUDGE0_CONFIG_MISSING',
          host: this.getSanitizedHost(),
          message: 'JUDGE0_API_URL is missing, invalid, or points to loopback in production.',
        }),
      );
    }
  }

  private extractHost(url: string): string {
    if (!url) return '';
    try {
      return new URL(url).hostname;
    } catch {
      return '';
    }
  }

  private getSanitizedHost(): string {
    return this.extractHost(this.judge0Url) || 'unconfigured';
  }

  private isProduction(): boolean {
    return (this.configService.get<string>('app.nodeEnv') || process.env.NODE_ENV) === 'production';
  }

  private isInvalidProductionJudge0Url(url: string): boolean {
    if (!url) return true;
    try {
      const parsed = new URL(url);
      return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '::1';
    } catch {
      return true;
    }
  }

  private getJudge0Headers(extraHeaders?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = { ...(extraHeaders || {}) };
    if (this.judge0AuthToken) {
      headers['X-Auth-Token'] = this.judge0AuthToken;
    }
    if (this.judge0ApiKey) {
      headers['X-RapidAPI-Key'] = this.judge0ApiKey;
      if (this.judge0ApiHost) {
        headers['X-RapidAPI-Host'] = this.judge0ApiHost;
      } else if (this.judge0Url.includes('rapidapi.com')) {
        headers['X-RapidAPI-Host'] = 'judge0-ce.p.rapidapi.com';
      }
    }
    return headers;
  }

  private classifyNetworkError(err: any): Judge0DiagnosticCode {
    const errCode = String(err?.cause?.code || err?.code || '').toUpperCase();
    const errMsg = String(err?.message || '').toLowerCase();

    if (err?.name === 'AbortError' || errCode === 'ETIMEDOUT' || errCode === 'UND_ERR_CONNECT_TIMEOUT' || errMsg.includes('timed out')) {
      return 'JUDGE0_TIMEOUT';
    }
    if (errCode === 'ENOTFOUND' || errCode === 'EAI_AGAIN' || errMsg.includes('enotfound') || errMsg.includes('could not be resolved')) {
      return 'JUDGE0_DNS_FAILED';
    }
    if (errCode === 'ECONNREFUSED' || errMsg.includes('econnrefused')) {
      return 'JUDGE0_CONNECTION_REFUSED';
    }
    return 'JUDGE0_UPSTREAM_ERROR';
  }

  private throwDiagnosticError(
    code: Judge0DiagnosticCode,
    correlationId: string,
    details: { phase: string; httpStatus?: number; reason?: string },
  ): never {
    this.logger.error(
      JSON.stringify({
        event: 'JUDGE0_EXECUTION_FAILURE',
        correlationId,
        code,
        host: this.getSanitizedHost(),
        phase: details.phase,
        ...(details.httpStatus ? { httpStatus: details.httpStatus } : {}),
        ...(details.reason ? { reason: details.reason.slice(0, 200) } : {}),
      }),
    );

    if (code === 'JUDGE0_SUBMISSION_REJECTED') {
      throw new BadRequestException(
        `Code execution request was rejected by the sandbox. (Ref: ${correlationId})`,
      );
    }

    throw new ServiceUnavailableException(
      `Code execution service is temporarily unavailable. Please try again later. (Ref: ${correlationId})`,
    );
  }

  /**
   * Check connection and health of Judge0 CE
   */
  async getHealth(): Promise<{ status: string; judge0Url: string; diagnosticCode?: Judge0DiagnosticCode; details?: any }> {
    if (this.isProduction() && this.isInvalidProductionJudge0Url(this.judge0Url)) {
      return { status: 'unconfigured', judge0Url: 'unconfigured', diagnosticCode: 'JUDGE0_CONFIG_MISSING' };
    }

    const correlationId = `j0-${randomUUID().slice(0, 8)}`;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);

      const res = await fetch(`${this.judge0Url}/about`, {
        headers: this.getJudge0Headers(),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        const data = await res.json().catch(() => ({ version: '1.13.1' }));
        return { status: 'healthy', judge0Url: this.getSanitizedHost(), details: data };
      }

      const diagnosticCode: Judge0DiagnosticCode =
        res.status === 401 || res.status === 403
          ? 'JUDGE0_AUTH_FAILED'
          : res.status === 429
          ? 'JUDGE0_RATE_LIMITED'
          : 'JUDGE0_UPSTREAM_ERROR';
      this.logger.warn(
        JSON.stringify({
          event: 'JUDGE0_HEALTH_CHECK_FAILED',
          correlationId,
          code: diagnosticCode,
          host: this.getSanitizedHost(),
          httpStatus: res.status,
        }),
      );
      return { status: 'unhealthy', judge0Url: this.getSanitizedHost(), diagnosticCode };
    } catch (err: any) {
      const diagnosticCode = this.classifyNetworkError(err);
      this.logger.warn(
        JSON.stringify({
          event: 'JUDGE0_HEALTH_CHECK_UNREACHABLE',
          correlationId,
          code: diagnosticCode,
          host: this.getSanitizedHost(),
          reason: String(err?.cause?.code || err?.message || 'unknown').slice(0, 150),
        }),
      );
      return {
        status: 'unreachable',
        judge0Url: this.getSanitizedHost(),
        diagnosticCode,
      };
    }
  }

  /**
   * Retrieve list of officially supported languages with verified Judge0 IDs
   * Matches strictly by exact official Judge0 ID (never substring-matching names).
   */
  async getSupportedLanguages(): Promise<SupportedLanguageItem[]> {
    const officialCompetitionLangs = OFFICIAL_JUDGE0_LANGUAGES.filter((l) =>
      ['c', 'cpp', 'java', 'python'].includes(l.key),
    );

    if (this.judge0Url) {
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);

        const res = await fetch(`${this.judge0Url}/languages`, {
          headers: this.getJudge0Headers(),
          signal: controller.signal,
        });
        clearTimeout(timeout);

        if (res.ok) {
          const liveLanguages: any[] = await res.json();
          return officialCompetitionLangs.map((official) => {
            const exactMatch = liveLanguages.find((l) => l.id === official.id);
            return {
              ...official,
              id: exactMatch?.id ?? official.id,
              name: exactMatch?.name ?? official.name,
            };
          });
        }
      } catch (err) {
        this.logger.debug(
          `Using static verified Judge0 language mappings: ${err instanceof Error ? err.message : err}`,
        );
      }
    }
    return officialCompetitionLangs;
  }

  private async acquireExecutionSlot(): Promise<void> {
    if (this.activeExecutions < this.maxConcurrent) {
      this.activeExecutions += 1;
      return;
    }

    if (this.waitQueue.length >= this.maxQueued) {
      throw new ServiceUnavailableException(
        'Code execution sandbox is currently at capacity. Please retry in a few seconds.',
      );
    }

    await new Promise<void>((resolve) => {
      this.waitQueue.push(resolve);
    });
    this.activeExecutions += 1;
  }

  private releaseExecutionSlot(): void {
    this.activeExecutions = Math.max(0, this.activeExecutions - 1);
    const next = this.waitQueue.shift();
    if (next) {
      next();
    }
  }

  getQueueMetrics(): { activeExecutions: number; queuedExecutions: number; maxConcurrent: number; maxQueued: number } {
    return {
      activeExecutions: this.activeExecutions,
      queuedExecutions: this.waitQueue.length,
      maxConcurrent: this.maxConcurrent,
      maxQueued: this.maxQueued,
    };
  }

  /**
   * Submit untrusted code to Judge0 CE for sandboxed execution.
   * Uses wait=true with explicit CPU/wall-time limits and bounded fallback polling,
   * distinguishing genuine Judge0 TLE (status.id === 5) from HTTP/network timeouts.
   */
  async execute(
    sourceCode: string,
    languageId: number,
    stdin: string = '',
    cpuTimeLimit: number = EXECUTION_LIMITS.DEFAULT_CPU_TIME_LIMIT_SECONDS,
    memoryLimitKb: number = EXECUTION_LIMITS.DEFAULT_MEMORY_LIMIT_KB,
  ): Promise<Judge0SubmissionResponse> {
    const correlationId = `j0-${randomUUID().slice(0, 8)}`;

    if (this.isProduction() && this.isInvalidProductionJudge0Url(this.judge0Url)) {
      this.throwDiagnosticError('JUDGE0_CONFIG_MISSING', correlationId, {
        phase: 'config',
        reason: 'JUDGE0_API_URL is missing, invalid, or loopback in production',
      });
    }

    const wallTimeLimit = EXECUTION_LIMITS.DEFAULT_WALL_TIME_LIMIT_SECONDS;
    const payload = {
      source_code: sourceCode,
      language_id: languageId,
      stdin: stdin,
      cpu_time_limit: cpuTimeLimit,
      cpu_extra_time: 0.5,
      wall_time_limit: wallTimeLimit,
      memory_limit: memoryLimitKb,
      stack_limit: 64000,
    };

    const httpTimeoutMs = Math.max(20000, (wallTimeLimit + 15) * 1000);
    await this.acquireExecutionSlot();

    try {
      const submitController = new AbortController();
      const submitTimeout = setTimeout(() => submitController.abort(), httpTimeoutMs);

      let submitRes: Response;
      try {
        submitRes = await fetch(
          `${this.judge0Url}/submissions?base64_encoded=false&wait=true`,
          {
            method: 'POST',
            headers: this.getJudge0Headers({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(payload),
            signal: submitController.signal,
          },
        );
      } finally {
        clearTimeout(submitTimeout);
      }

      if (!submitRes.ok) {
        const errorText = await submitRes.text().catch(() => '');
        if (submitRes.status === 401 || submitRes.status === 403) {
          this.throwDiagnosticError('JUDGE0_AUTH_FAILED', correlationId, {
            phase: 'submit',
            httpStatus: submitRes.status,
            reason: 'Authentication rejected by Judge0/API gateway',
          });
        }
        if (submitRes.status === 429) {
          this.throwDiagnosticError('JUDGE0_RATE_LIMITED', correlationId, {
            phase: 'submit',
            httpStatus: submitRes.status,
            reason: 'Upstream Judge0 rate limit exceeded',
          });
        }
        if (submitRes.status === 400 || submitRes.status === 422) {
          this.throwDiagnosticError('JUDGE0_SUBMISSION_REJECTED', correlationId, {
            phase: 'submit',
            httpStatus: submitRes.status,
            reason: errorText,
          });
        }
        this.throwDiagnosticError('JUDGE0_UPSTREAM_ERROR', correlationId, {
          phase: 'submit',
          httpStatus: submitRes.status,
          reason: errorText,
        });
      }

      const submitData = await submitRes.json();

      if (
        submitData.error &&
        typeof submitData.error === 'string' &&
        submitData.error.includes('base64_encoded=true') &&
        submitData.token
      ) {
        const decoded = await this.fetchAndDecodeBase64Submission(submitData.token);
        if (decoded.status && decoded.status.id > 2) {
          return decoded;
        }
      }

      if (typeof submitData?.status?.id === 'number' && submitData.status.id > 2) {
        return this.sanitizeSubmissionResponse(submitData, false);
      }

      const token: string | undefined = submitData?.token;
      if (!token) {
        this.throwDiagnosticError('JUDGE0_UPSTREAM_ERROR', correlationId, {
          phase: 'submit',
          reason: 'Judge0 response did not include a submission token',
        });
      }

      // Bounded fallback polling if Judge0 wait=true returned while still In Queue / Processing
      const pollDeadline = Date.now() + httpTimeoutMs;
      while (Date.now() < pollDeadline) {
        await new Promise((r) => setTimeout(r, 1500));

        const pollController = new AbortController();
        const pollTimeout = setTimeout(() => pollController.abort(), 5000);
        let pollRes: Response;
        try {
          pollRes = await fetch(
            `${this.judge0Url}/submissions/${token}?base64_encoded=true`,
            {
              headers: this.getJudge0Headers(),
              signal: pollController.signal,
            },
          );
        } catch (pollErr: any) {
          clearTimeout(pollTimeout);
          this.throwDiagnosticError('JUDGE0_POLLING_FAILED', correlationId, {
            phase: 'poll',
            reason: String(pollErr?.cause?.code || pollErr?.message || 'Polling request failed'),
          });
        }
        clearTimeout(pollTimeout);

        if (!pollRes.ok) {
          const errText = await pollRes.text().catch(() => '');
          this.throwDiagnosticError('JUDGE0_POLLING_FAILED', correlationId, {
            phase: 'poll',
            httpStatus: pollRes.status,
            reason: errText,
          });
        }

        const data = await pollRes.json();
        const statusId = data?.status?.id;
        if (typeof statusId === 'number' && statusId > 2) {
          return this.sanitizeSubmissionResponse(data, true);
        }
      }

      this.throwDiagnosticError('JUDGE0_POLLING_FAILED', correlationId, {
        phase: 'poll',
        reason: `Bounded polling window (${httpTimeoutMs}ms) exceeded`,
      });
    } catch (err: any) {
      if (err instanceof BadRequestException || err instanceof ServiceUnavailableException) {
        throw err;
      }
      const code = this.classifyNetworkError(err);
      this.throwDiagnosticError(code, correlationId, {
        phase: 'submit',
        reason: String(err?.cause?.code || err?.message || 'Network transport failure'),
      });
    } finally {
      this.releaseExecutionSlot();
    }
  }

  /**
   * Fetch a submission result by token with automatic Base64 decoding fallback
   */
  async getSubmission(token: string): Promise<Judge0SubmissionResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const res = await fetch(`${this.judge0Url}/submissions/${token}?base64_encoded=false`, {
        headers: this.getJudge0Headers(),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        const data = await res.json();
        if (
          data.error &&
          typeof data.error === 'string' &&
          data.error.includes('base64_encoded=true')
        ) {
          return await this.fetchAndDecodeBase64Submission(token);
        }
        return this.sanitizeSubmissionResponse(data, false);
      }

      const errorText = await res.text();
      throw new ServiceUnavailableException(
        `Failed to retrieve submission from Judge0: ${errorText}`,
      );
    } catch (err: any) {
      clearTimeout(timeout);
      if (err.name === 'AbortError') {
        throw new ServiceUnavailableException('Timed out retrieving submission from Judge0');
      }
      throw err;
    }
  }

  /**
   * Normalizes raw Judge0 status codes into structured domain status
   */
  normalizeStatus(status?: { id: number; description: string }): NormalizedExecutionStatus {
    const id = status?.id ?? 13;
    const description = status?.description ?? 'Unknown Error';
    const descLower = description.toLowerCase();
    return {
      id,
      description,
      isSuccess: id === 3,
      isCompilationError: id === 6,
      isRuntimeError: [7, 8, 9, 10, 11, 12, 13, 14].includes(id),
      isTimeLimitExceeded: id === 5,
      isMemoryLimitExceeded: id === 8 || descLower.includes('memory'),
    };
  }

  /**
   * Fetch submission by token forcing base64_encoded=true and decoding all returned fields
   */
  private async fetchAndDecodeBase64Submission(token: string): Promise<Judge0SubmissionResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    try {
      const res = await fetch(`${this.judge0Url}/submissions/${token}?base64_encoded=true`, {
        headers: this.getJudge0Headers(),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!res.ok) {
        const errorText = await res.text();
        throw new ServiceUnavailableException(
          `Failed to retrieve Base64 submission from Judge0 (${res.status}): ${errorText}`,
        );
      }

      const data = await res.json();
      return this.sanitizeSubmissionResponse(data, true);
    } finally {
      clearTimeout(timeout);
    }
  }

  /**
   * Safely decode Base64 string to UTF-8
   */
  private decodeBase64(value: string | null | undefined): string | null {
    if (!value) return null;
    try {
      return Buffer.from(value, 'base64').toString('utf8');
    } catch {
      return value;
    }
  }

  /**
   * Sanitize and format Judge0 submission response, guaranteeing safe defaults and decoding
   */
  private sanitizeSubmissionResponse(
    data: any,
    isBase64Encoded: boolean = false,
  ): Judge0SubmissionResponse {
    const decode = (val: any): string | null => {
      if (val === undefined || val === null) return null;
      const str = String(val);
      if (isBase64Encoded) {
        return this.decodeBase64(str);
      }
      return str;
    };

    return {
      token: data.token || `tok-${Date.now()}`,
      stdout: decode(data.stdout),
      stderr: decode(data.stderr),
      compile_output: decode(data.compile_output),
      message: decode(data.message),
      time: data.time !== undefined && data.time !== null ? String(data.time) : null,
      memory: data.memory !== undefined && data.memory !== null ? Number(data.memory) : null,
      status:
        data.status && typeof data.status === 'object' && typeof data.status.id === 'number'
          ? {
            id: data.status.id,
            description: data.status.description || 'Unknown Status',
          }
          : {
            id: 13,
            description: 'Internal Error',
          },
    };
  }
}

