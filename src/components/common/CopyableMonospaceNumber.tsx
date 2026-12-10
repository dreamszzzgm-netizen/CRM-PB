import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { copyTextToClipboard } from '../../lib/clipboard';

export interface CopyableMonospaceNumberProps {
  value: string;
  displayPrefix?: string;
  children?: React.ReactNode;
  ariaLabel?: string;
  title?: string;
  className?: string;
  textClassName?: string;
  buttonClassName?: string;
  onCopied?: (copiedValue: string) => void;
  onCopyFailed?: () => void;
}

export const CopyableMonospaceNumber: React.FC<CopyableMonospaceNumberProps> = ({
  value,
  displayPrefix,
  children,
  ariaLabel,
  title = 'Скопировать номер в буфер обмена',
  className = '',
  textClassName = 'font-mono tabular-nums text-slate-800 dark:text-slate-200',
  buttonClassName = '',
  onCopied,
  onCopyFailed,
}) => {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const ok = await copyTextToClipboard(value);
    if (!ok) {
      onCopyFailed?.();
      return;
    }

    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
    }, 1600);
    onCopied?.(value.trim());
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.stopPropagation();
    }
  };

  return (
    <span className={`inline-flex items-center gap-1 max-w-full ${className}`}>
      <span className={textClassName}>
        {displayPrefix}
        {children ?? value}
      </span>
      <button
        type="button"
        onClick={handleCopy}
        onKeyDown={handleKeyDown}
        aria-label={ariaLabel || `Скопировать номер ${value}`}
        title={copied ? 'Скопировано в буфер обмена' : title}
        className={`p-1 rounded-md text-slate-400 hover:text-[#0358A1] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-opacity cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]/50 ${
          copied
            ? 'opacity-100 text-emerald-600 dark:text-emerald-400'
            : 'opacity-0 group-hover/row:opacity-100 group-focus/row:opacity-100 group-focus-within/row:opacity-100 focus-visible:opacity-100'
        } ${buttonClassName}`}
      >
        {copied ? (
          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        ) : (
          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
        )}
      </button>
    </span>
  );
};
