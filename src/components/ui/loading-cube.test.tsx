import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LoadingCube } from './loading-cube';

const count = (value: string, needle: string) => value.split(needle).length - 1;

describe('LoadingCube', () => {
  it('renders a cube with six faces per letter and an accessible label', () => {
    const html = renderToStaticMarkup(<LoadingCube word="ПБ" />);

    expect(html).toContain('role="status"');
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('Загрузка');
    expect(count(html, 'crm-loading-cube__cube"')).toBe(2);
    expect(count(html, 'crm-loading-cube__face--')).toBe(12);
    expect(html).toContain('П');
    expect(html).toContain('Б');
  });

  it('staggers cubes and keeps the 3D layer decorative', () => {
    const html = renderToStaticMarkup(<LoadingCube word="CRM" />);

    expect(html).toContain('--crm-cube-delay:0ms');
    expect(html).toContain('--crm-cube-delay:110ms');
    expect(html).toContain('--crm-cube-delay:220ms');
    expect(html).toContain('aria-hidden="true"');
  });

  it('accepts a custom label and cube size', () => {
    const html = renderToStaticMarkup(
      <LoadingCube word="X" label="Загрузка реестра" cubeSize={32} />
    );

    expect(html).toContain('Загрузка реестра');
    expect(html).toContain('--crm-cube-size:32px');
    expect(count(html, 'crm-loading-cube__cube"')).toBe(1);
  });

  it('skips whitespace in the word', () => {
    const html = renderToStaticMarkup(<LoadingCube word="П Б" />);

    expect(count(html, 'crm-loading-cube__cube"')).toBe(2);
  });
});
