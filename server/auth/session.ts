import { createHash, randomBytes } from 'node:crypto';

export const SESSION_COOKIE_NAME = 'crm_pb_session';
export const DEFAULT_SESSION_TTL_SECONDS = 12 * 60 * 60;

export interface SessionCookieOptions {
  secure: boolean;
  maxAgeSeconds: number;
}

const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function createSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function createSessionCookie(
  token: string,
  options: SessionCookieOptions
): string {
  if (!SESSION_TOKEN_PATTERN.test(token)) {
    throw new Error('Invalid session token');
  }
  if (
    !Number.isSafeInteger(options.maxAgeSeconds) ||
    options.maxAgeSeconds < 1
  ) {
    throw new Error('Session cookie max-age must be a positive integer');
  }

  const attributes = [
    `${SESSION_COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${options.maxAgeSeconds}`,
  ];
  if (options.secure) attributes.push('Secure');
  return attributes.join('; ');
}

export function clearSessionCookie(secure: boolean): string {
  const attributes = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ];
  if (secure) attributes.push('Secure');
  return attributes.join('; ');
}

export function parseSessionCookie(
  cookieHeader: string | undefined
): string | null {
  if (!cookieHeader) return null;

  const prefix = `${SESSION_COOKIE_NAME}=`;
  for (const item of cookieHeader.split(';')) {
    const cookie = item.trim();
    if (!cookie.startsWith(prefix)) continue;

    const rawValue = cookie.slice(prefix.length);
    let value: string;
    try {
      value = decodeURIComponent(rawValue);
    } catch {
      return null;
    }
    return SESSION_TOKEN_PATTERN.test(value) ? value : null;
  }

  return null;
}
