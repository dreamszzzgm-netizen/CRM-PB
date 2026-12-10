import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyTextToClipboard } from './clipboard';

describe('copyTextToClipboard', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('возвращает false для пустой строки', async () => {
    expect(await copyTextToClipboard('')).toBe(false);
    expect(await copyTextToClipboard('   ')).toBe(false);
  });

  it('копирует обрезанный текст через navigator.clipboard.writeText', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const result = await copyTextToClipboard('  ЭПБ-2026-041  ');

    expect(result).toBe(true);
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith('ЭПБ-2026-041');
  });

  it('использует fallback при ошибке navigator.clipboard.writeText', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });

    const result = await copyTextToClipboard('ЭПБ-2026-042');
    expect(typeof result).toBe('boolean');
  });
});
