import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';

const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
const DEFAULT_COST = {
  N: 16_384,
  r: 8,
  p: 1,
} as const;

interface ScryptCost {
  N: number;
  r: number;
  p: number;
}

function deriveKey(
  password: string,
  salt: Buffer,
  cost: ScryptCost
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      KEY_LENGTH,
      {
        ...cost,
        maxmem: 128 * 1024 * 1024,
      },
      (error, derivedKey) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(derivedKey);
      }
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  if (password.length < 12) {
    throw new Error('Password must contain at least 12 characters');
  }
  if (password.length > 256) {
    throw new Error('Password must not exceed 256 characters');
  }

  const salt = randomBytes(SALT_LENGTH);
  const key = await deriveKey(password, salt, DEFAULT_COST);

  return [
    'scrypt',
    DEFAULT_COST.N,
    DEFAULT_COST.r,
    DEFAULT_COST.p,
    salt.toString('base64url'),
    key.toString('base64url'),
  ].join('$');
}

export async function verifyPassword(
  password: string,
  encodedHash: string
): Promise<boolean> {
  if (!password || password.length > 256) return false;

  const parts = encodedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

  const [algorithm, rawN, rawR, rawP, rawSalt, rawKey] = parts;
  if (algorithm !== 'scrypt') return false;

  const cost = {
    N: Number(rawN),
    r: Number(rawR),
    p: Number(rawP),
  };

  if (
    !Number.isInteger(cost.N) ||
    cost.N < 1_024 ||
    cost.N > 262_144 ||
    (cost.N & (cost.N - 1)) !== 0 ||
    !Number.isInteger(cost.r) ||
    cost.r < 1 ||
    cost.r > 16 ||
    !Number.isInteger(cost.p) ||
    cost.p < 1 ||
    cost.p > 4
  ) {
    return false;
  }

  const salt = Buffer.from(rawSalt, 'base64url');
  const expectedKey = Buffer.from(rawKey, 'base64url');
  if (salt.length < SALT_LENGTH || salt.length > 64) return false;
  if (expectedKey.length !== KEY_LENGTH) return false;

  const actualKey = await deriveKey(password, salt, cost);
  return timingSafeEqual(actualKey, expectedKey);
}
