import React, { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface MultiSelectOption {
  value: string;
  label: string;
  description?: string;
  badge?: string;
  badgeClassName?: string;
}

interface MultiSelectProps {
  options: MultiSelectOption[];
  value: string[];
  onChange: (nextValues: string[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  className?: string;
  maxVisibleBadges?: number;
  id?: string;
  ariaLabel?: string;
}

export const MultiSelect: React.FC<MultiSelectProps> = ({
  options,
  value,
  onChange,
  placeholder = 'Выберите элементы...',
  searchPlaceholder = 'Поиск...',
  emptyText = 'Нет доступных элементов',
  disabled = false,
  className,
  maxVisibleBadges = 2,
  id,
  ariaLabel,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const optionMap = useMemo(
    () => new Map(options.map((opt) => [opt.value, opt])),
    [options]
  );

  const selectedOptions = useMemo(
    () =>
      value
        .map((v) => optionMap.get(v))
        .filter((opt): opt is MultiSelectOption => Boolean(opt)),
    [value, optionMap]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) =>
      `${opt.label} ${opt.description || ''} ${opt.badge || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [options, query]);

  const toggleValue = (targetValue: string) => {
    if (disabled) return;
    const exists = value.includes(targetValue);
    if (exists) {
      onChange(value.filter((v) => v !== targetValue));
    } else {
      onChange([...value, targetValue]);
    }
  };

  const handleSelectAll = () => {
    if (disabled) return;
    onChange(options.map((opt) => opt.value));
  };

  const handleClearAll = () => {
    if (disabled) return;
    onChange([]);
  };

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={ariaLabel}
        onClick={() => {
          if (!disabled) setIsOpen((prev) => !prev);
        }}
        className={cn(
          'w-full min-h-9 px-2.5 py-1.5 rounded-md border text-left text-xs flex items-center justify-between gap-2 transition-colors',
          'bg-[#F5F7FA] dark:bg-slate-800 border-[#DFE6ED] dark:border-slate-700 text-[#15324B] dark:text-slate-100',
          'hover:border-[#0358A1]/70 focus:outline-none focus:border-[#0358A1]',
          disabled && 'opacity-60 cursor-not-allowed hover:border-[#DFE6ED]'
        )}
      >
        <div className="flex flex-wrap items-center gap-1 min-w-0 flex-1">
          {selectedOptions.length === 0 ? (
            <span className="text-[#345064]/75 dark:text-slate-400 truncate">
              {placeholder}
            </span>
          ) : (
            <>
              {selectedOptions.slice(0, maxVisibleBadges).map((opt) => (
                <span
                  key={opt.value}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 text-[11px] font-medium text-[#15324B] dark:text-slate-100 max-w-[190px]"
                >
                  {opt.badge && (
                    <span
                      className={cn(
                        'text-[9px] font-bold px-1 rounded shrink-0',
                        opt.badgeClassName ||
                          'bg-blue-100 text-[#0358A1] dark:bg-blue-950 dark:text-sky-300'
                      )}
                    >
                      {opt.badge}
                    </span>
                  )}
                  <span className="truncate">{opt.label}</span>
                  {!disabled && (
                    <span
                      role="button"
                      tabIndex={-1}
                      aria-label={`Убрать ${opt.label}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleValue(opt.value);
                      }}
                      className="text-[#345064] hover:text-rose-600 dark:text-slate-400 cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </span>
                  )}
                </span>
              ))}
              {selectedOptions.length > maxVisibleBadges && (
                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[#E8EFF3] dark:bg-slate-700 text-[#0358A1] dark:text-sky-300 shrink-0">
                  +{selectedOptions.length - maxVisibleBadges}
                </span>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {selectedOptions.length > 0 && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              title="Очистить выбор"
              onClick={(e) => {
                e.stopPropagation();
                handleClearAll();
              }}
              className="p-0.5 rounded text-[#345064] hover:text-rose-600 dark:text-slate-400 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </span>
          )}
          <ChevronDown
            className={cn(
              'w-4 h-4 text-[#345064] dark:text-slate-400 transition-transform',
              isOpen && 'rotate-180'
            )}
          />
        </div>
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-multiselectable="true"
          className="absolute z-50 left-0 right-0 mt-1 rounded-lg border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl overflow-hidden"
        >
          {options.length > 0 && (
            <div className="p-2 border-b border-[#DFE6ED] dark:border-slate-800 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#345064]/70" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full h-8 pl-8 pr-2.5 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] px-0.5">
                <span className="text-[#345064] dark:text-slate-400">
                  Выбрано: <strong>{selectedOptions.length}</strong> из {options.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAll}
                    className="text-[#0358A1] dark:text-sky-300 hover:underline font-medium cursor-pointer"
                  >
                    Выбрать все
                  </button>
                  {selectedOptions.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="text-rose-600 dark:text-rose-400 hover:underline font-medium cursor-pointer"
                    >
                      Сбросить
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="max-h-56 overflow-y-auto divide-y divide-[#DFE6ED]/60 dark:divide-slate-800/80">
            {filteredOptions.length === 0 ? (
              <div className="p-4 text-center text-xs text-[#345064] dark:text-slate-400">
                {options.length === 0 ? emptyText : 'Ничего не найдено'}
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = value.includes(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => toggleValue(opt.value)}
                    className={cn(
                      'w-full px-3 py-2 text-left text-xs flex items-start gap-2.5 transition-colors cursor-pointer',
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/40'
                        : 'hover:bg-[#F5F7FA] dark:hover:bg-slate-800/60'
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors',
                        isSelected
                          ? 'bg-[#0358A1] border-[#0358A1] text-white'
                          : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600'
                      )}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {opt.badge && (
                          <span
                            className={cn(
                              'text-[9.5px] font-bold px-1.5 py-0.2 rounded shrink-0',
                              opt.badgeClassName ||
                                'bg-[#E8EFF3] text-[#0358A1] border border-[#0358A1]/20 dark:bg-blue-950 dark:text-sky-300 dark:border-blue-800'
                            )}
                          >
                            {opt.badge}
                          </span>
                        )}
                        <span className="font-medium text-[#15324B] dark:text-slate-100 truncate">
                          {opt.label}
                        </span>
                      </div>
                      {opt.description && (
                        <div className="text-[10.5px] text-[#345064] dark:text-slate-400 truncate mt-0.5">
                          {opt.description}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
