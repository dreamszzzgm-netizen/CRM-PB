import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';

describe('password hashing', () => {
  it('creates a salted scrypt hash and verifies the original password', async () => {
    const password = 'Strong-CRM-Password-2026';
    const hash = await hashPassword(password);

    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$/);
    await expect(verifyPassword(password, hash)).resolves.toBe(true);
  });

  it('uses a different salt for the same password', async () => {
    const password = 'Strong-CRM-Password-2026';

    const first = await hashPassword(password);
    const second = await hashPassword(password);

    expect(first).not.toBe(second);
  });

  it('rejects an incorrect password', async () => {
    const hash = await hashPassword('Strong-CRM-Password-2026');

    await expect(verifyPassword('Different-Password-2026', hash)).resolves.toBe(
      false
    );
  });

  it('rejects malformed hashes without throwing', async () => {
    await expect(verifyPassword('Any-Password-2026', 'not-a-hash')).resolves.toBe(
      false
    );
  });

  it('rejects passwords shorter than the minimum policy', async () => {
    await expect(hashPassword('short')).rejects.toThrow(
      'Password must contain at least 12 characters'
    );
  });
});
