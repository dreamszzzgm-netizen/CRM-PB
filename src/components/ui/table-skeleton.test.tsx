import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { TableSkeleton, TableSkeletonRows } from './table-skeleton';

const count = (value: string, needle: string) => value.split(needle).length - 1;

describe('TableSkeleton', () => {
  it('renders the requested number of skeleton rows and cells', () => {
    const html = renderToStaticMarkup(<TableSkeleton rows={3} columns={4} />);

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('Загрузка данных');
    expect(count(html, 'table-skeleton-row')).toBe(3);
    expect(count(html, 'table-skeleton-bar')).toBe(12);
  });

  it('renders an error state with message and retry action', () => {
    const onRetry = vi.fn();
    const html = renderToStaticMarkup(
      <TableSkeleton
        status="error"
        errorMessage="Сервер недоступен"
        onRetry={onRetry}
        rows={2}
        columns={3}
      />
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-busy="false"');
    expect(html).toContain('Не удалось загрузить данные');
    expect(html).toContain('Сервер недоступен');
    expect(html).toContain('Повторить');
    expect(html).toContain('table-skeleton-row--error');
  });

  it('marks standalone rows as error skeleton', () => {
    const html = renderToStaticMarkup(
      <table>
        <tbody>
          <TableSkeletonRows rows={2} columns={2} status="error" />
        </tbody>
      </table>
    );

    expect(count(html, 'table-skeleton-row--error')).toBe(2);
    expect(count(html, 'table-skeleton-bar')).toBe(4);
  });
});
