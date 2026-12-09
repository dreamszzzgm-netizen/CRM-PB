import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { TaskFilterToken } from '../../lib/task-filters';
import { cn } from '@/lib/utils';
import { X } from 'lucide-react';

interface FilterTokenBarProps {
  tokens: TaskFilterToken[];
  searchQuery?: string;
  onClearSearch?: () => void;
  onRemoveToken: (token: TaskFilterToken) => void;
  onResetAll: () => void;
  className?: string;
}

export const FilterTokenBar: React.FC<FilterTokenBarProps> = ({
  tokens,
  searchQuery,
  onClearSearch,
  onRemoveToken,
  onResetAll,
  className,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const trimmedSearch = (searchQuery || '').trim();

  if (tokens.length === 0 && !trimmedSearch) return null;

  return (
    <motion.div
      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
      animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
      exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: 'easeOut' }}
      className="overflow-hidden"
    >
      <div className="pt-2.5">
        <div
          role="region"
          aria-label="Активные фильтры"
          className={cn(
            'flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg',
            'bg-[#F5F7FA] dark:bg-slate-900/70 border border-[#DFE6ED] dark:border-slate-800',
            className
          )}
        >
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <AnimatePresence initial={false}>
              {trimmedSearch && onClearSearch && (
                <motion.span
                  key="global-search-token"
                  layout={!shouldReduceMotion}
                  initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.14 }}
                  className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-[#0358A1]/35 dark:border-sky-500/40 text-xs text-[#15324B] dark:text-slate-100"
                >
                  <span className="text-[#0358A1] dark:text-sky-400">Поиск:</span>
                  <span className="font-medium max-w-[220px] truncate">{trimmedSearch}</span>
                  <button
                    type="button"
                    onClick={onClearSearch}
                    aria-label={`Сбросить поиск: ${trimmedSearch}`}
                    title="Сбросить поиск"
                    className="p-0.5 rounded text-[#345064] hover:text-[#BA2138] hover:bg-[#F5F7FA] dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1] transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </motion.span>
              )}
              {tokens.map((token) => (
                <motion.span
                  key={token.id}
                  layout={!shouldReduceMotion}
                  initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.14 }}
                  className="inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 text-xs text-[#15324B] dark:text-slate-100"
                >
                  <span className="text-[#345064] dark:text-slate-400">{token.label}:</span>
                  <span className="font-medium max-w-[200px] truncate">{token.value}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveToken(token)}
                    aria-label={`Удалить фильтр ${token.label}: ${token.value}`}
                    title={`Удалить фильтр «${token.label}: ${token.value}»`}
                    className="p-0.5 rounded text-[#345064] hover:text-[#BA2138] hover:bg-[#F5F7FA] dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1] transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </motion.span>
              ))}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={onResetAll}
            className="text-xs font-medium text-[#0358A1] dark:text-sky-400 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1] rounded px-1 py-0.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Сбросить всё
          </button>
        </div>
      </div>
    </motion.div>
  );
};
