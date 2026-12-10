import React, { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { LoadingCube } from '../ui/loading-cube';

export interface AppSplashProps {
  /** Минимальное время показа, чтобы экран не мигал на быстрой загрузке. */
  minVisibleMs?: number;
}

type SplashPhase = 'visible' | 'fading' | 'hidden';

const FADE_MS = 260;

const prefersReducedMotion = (): boolean => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

/**
 * Стартовый экран приложения: 3D-куб + бренд, затем плавно уступает место интерфейсу.
 * Показывается только при холодной загрузке страницы; навигация по разделам идёт
 * через skeleton-строки внутри таблиц.
 */
export const AppSplash: React.FC<AppSplashProps> = ({ minVisibleMs = 700 }) => {
  const [phase, setPhase] = useState<SplashPhase>('visible');

  useEffect(() => {
    if (prefersReducedMotion()) {
      setPhase('hidden');
      return;
    }

    let fadeTimer: number | undefined;
    let hideTimer: number | undefined;
    let cancelled = false;
    const startedAt = performance.now();

    const startFade = () => {
      if (cancelled) return;
      const wait = Math.max(0, minVisibleMs - (performance.now() - startedAt));
      fadeTimer = window.setTimeout(() => {
        if (cancelled) return;
        setPhase('fading');
        hideTimer = window.setTimeout(() => {
          if (!cancelled) setPhase('hidden');
        }, FADE_MS);
      }, wait);
    };

    if (document.readyState === 'complete') {
      startFade();
    } else {
      window.addEventListener('load', startFade, { once: true });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('load', startFade);
      if (fadeTimer !== undefined) window.clearTimeout(fadeTimer);
      if (hideTimer !== undefined) window.clearTimeout(hideTimer);
    };
  }, [minVisibleMs]);

  if (phase === 'hidden') return null;

  return (
    <div
      className={cn('crm-splash', phase === 'fading' && 'crm-splash--fading')}
      aria-hidden={phase === 'fading' ? true : undefined}
    >
      <LoadingCube word="ПБ" cubeSize={52} label="Загрузка приложения" />
      <div className="crm-splash__brand">
        <div className="crm-splash__title">ПБ-Эксперт CRM</div>
        <div className="crm-splash__caption">Подготовка рабочей области…</div>
      </div>
    </div>
  );
};
