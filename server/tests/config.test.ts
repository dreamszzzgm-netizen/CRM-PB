import { describe, expect, it } from 'vitest';
import { readServerConfig } from '../config';

describe('server configuration', () => {
  it('uses the local API port when PORT is not supplied', () => {
    expect(
      readServerConfig({
        DATABASE_URL: 'postgresql://crm:secret@localhost:5432/crm_pb',
      })
    ).toEqual({
      port: 3001,
      databaseUrl: 'postgresql://crm:secret@localhost:5432/crm_pb',
    });
  });

  it('accepts an explicit valid API port', () => {
    expect(
      readServerConfig({
        API_PORT: '4310',
        DATABASE_URL: 'postgresql://crm:secret@localhost:5432/crm_pb',
      }).port
    ).toBe(4310);
  });

  it('rejects a missing database URL', () => {
    expect(() => readServerConfig({})).toThrow('DATABASE_URL is required');
  });

  it('rejects a port outside the TCP port range', () => {
    expect(() =>
      readServerConfig({
        API_PORT: '70000',
        DATABASE_URL: 'postgresql://crm:secret@localhost:5432/crm_pb',
      })
    ).toThrow('API_PORT must be an integer between 1 and 65535');
  });
});
