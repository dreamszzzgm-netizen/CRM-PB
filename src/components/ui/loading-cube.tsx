import React from 'react';
import { cn } from '@/lib/utils';

export interface LoadingCubeProps {
  /** Слово, разложенное по кубам. По умолчанию — бренд «ПБ». */
  word?: string;
  /** Текст для скринридеров: сам куб декоративен. */
  label?: string;
  /** Ребро куба в пикселях. */
  cubeSize?: number;
  className?: string;
}

const FACES = ['front', 'back', 'right', 'left', 'top', 'bottom'] as const;
const STEP_DELAY_MS = 110;

/**
 * Декоративный 3D-куб загрузки. Используется только в стартовом splash-экране:
 * внутри таблиц применяются skeleton-строки (`table-skeleton.tsx`).
 */
export const LoadingCube: React.FC<LoadingCubeProps> = ({
  word = 'ПБ',
  label = 'Загрузка',
  cubeSize = 44,
  className,
}) => {
  const letters = Array.from(word).filter((letter) => letter.trim().length > 0);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn('crm-loading-cube', className)}
    >
      <span className="sr-only">{label}</span>
      <div
        className="crm-loading-cube__word"
        aria-hidden="true"
        style={{ '--crm-cube-size': `${cubeSize}px` } as React.CSSProperties}
      >
        {letters.map((letter, index) => (
          <div
            key={`${letter}-${index}`}
            className="crm-loading-cube__cube"
            style={{ '--crm-cube-delay': `${index * STEP_DELAY_MS}ms` } as React.CSSProperties}
          >
            {FACES.map((face) => (
              <span
                key={face}
                className={cn('crm-loading-cube__face', `crm-loading-cube__face--${face}`)}
              >
                {face === 'front' ? letter : null}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};
