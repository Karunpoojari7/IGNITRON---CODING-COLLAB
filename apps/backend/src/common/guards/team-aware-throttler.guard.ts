import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

/**
 * Normalizes IPv4-mapped IPv6 addresses (e.g. ::ffff:127.0.0.1 -> 127.0.0.1)
 * and IPv6 loopback (::1 -> 127.0.0.1) for consistent rate-limit bucketing.
 */
export function normalizeIp(rawIp: string | undefined | null): string {
  const ip = String(rawIp || '').trim().toLowerCase();
  if (!ip) return 'unknown';
  if (ip === '::1') return '127.0.0.1';
  if (ip.startsWith('::ffff:')) return ip.slice(7);
  return ip;
}

/**
 * Extracts trusted client IP from Express (`req.ip`), which respects `trust proxy = 1`
 * (using the rightmost proxy-appended hop rather than spoofable leftmost `req.ips[0]`).
 */
export function extractClientIp(req: Record<string, any>): string {
  const trustedIp = req?.ip || req?.socket?.remoteAddress;
  return normalizeIp(trustedIp);
}

/**
 * Dual-key ThrottlerGuard:
 * - Tracks team login and lookup endpoints by (trustedClientIp + normalized teamCode) so
 *   50 legitimate teams behind a shared university NAT IP do not exhaust each other's
 *   login allowance, while still blocking per-account password guessing.
 * - Tracks admin login by (trustedClientIp + normalized email).
 * - Falls back to trustedClientIp for all other endpoints.
 */
@Injectable()
export class TeamAwareThrottlerGuard extends ThrottlerGuard {
  protected async getTracker(req: Record<string, any>): Promise<string> {
    const ip = extractClientIp(req);
    const path = String(req?.originalUrl || req?.url || req?.route?.path || '').toLowerCase();

    if (path.includes('/auth/team/login') && req?.body?.teamCode) {
      const teamCode = String(req.body.teamCode).trim().toUpperCase().slice(0, 64);
      return `${ip}:team_login:${teamCode}`;
    }

    if (path.includes('/auth/team/lookup/') && req?.params?.teamCode) {
      const teamCode = String(req.params.teamCode).trim().toUpperCase().slice(0, 64);
      return `${ip}:team_lookup:${teamCode}`;
    }

    if (path.includes('/auth/admin/login') && req?.body?.email) {
      const email = String(req.body.email).trim().toLowerCase().slice(0, 128);
      return `${ip}:admin_login:${email}`;
    }

    return ip;
  }
}
