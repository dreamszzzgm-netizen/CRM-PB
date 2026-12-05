import { describe, expect, it } from 'vitest';
import {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  createSessionCookie,
  createSessionToken,
  hashSessionToken,
  parseSessionCookie,
} from './session';

describe('server session helpers', () => {
  it('creates a cryptographically random URL-safe token', () => {
    const first = createSessionToken();
    const second = createSessionToken();

    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(second).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first).not.toBe(second);
  });

  it('stores only a one-way SHA-256 digest for the session token', () => {
    const token = createSessionToken();
    const digest = hashSessionToken(token);

    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(digest).not.toContain(token);
    expect(hashSessionToken(token)).toBe(digest);
  });

  it('serializes a HttpOnly SameSite cookie and adds Secure when requested', () => {
    const token = createSessionToken();
    const cookie = createSessionCookie(token, {
      secure: true,
      maxAgeSeconds: 3600,
    });

    expect(cookie).toContain(`${SESSION_COOKIE_NAME}=${token}`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Path=/');
    expect(cookie).toContain('Max-Age=3600');
    expect(cookie).toContain('Secure');
  });

  it('parses the CRM session cookie without being affected by other cookies', () => {
    const token = createSessionToken();
    const header = `theme=dark; ${SESSION_COOKIE_NAME}=${token}; locale=ru`;

    expect(parseSessionCookie(header)).toBe(token);
  });

  it('ignores missing or malformed session cookies', () => {
    expect(parseSessionCookie(undefined)).toBeNull();
    expect(parseSessionCookie('theme=dark')).toBeNull();
    expect(parseSessionCookie(`${SESSION_COOKIE_NAME}=not-valid`)).toBeNull();
  });

  it('clears the session cookie with matching security attributes', () => {
    const cookie = clearSessionCookie(true);

    expect(cookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Max-Age=0');
    expect(cookie).toContain('Secure');
  });
});
