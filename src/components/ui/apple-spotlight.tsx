import { cn } from '@/lib/utils';
import { useDialogA11y } from '@/hooks/useDialogA11y';
import { SPOTLIGHT_MAX_ITEMS } from '@/lib/spotlight-search';

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronRight, Search, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface SpotlightShortcut {
  label: string;
  subtitle?: string;
  icon: React.ReactNode;
  link?: string;
  onClick?: () => void;
}

export interface SpotlightSearchResult {
  id?: string;
  icon: React.ReactNode;
  label: string;
  description: string;
  link?: string;
  onSelect?: () => void;
}

interface ShortcutWidgetProps {
  shortcut: SpotlightShortcut;
  onClose: () => void;
}

const ShortcutWidget: React.FC<ShortcutWidgetProps> = ({ shortcut, onClose }) => {
  const inner = (
    <div className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-[#DFE6ED] dark:border-slate-700 hover:border-[#0358A1]/50 dark:hover:border-sky-500/50 hover:bg-[#E8EFF3]/50 dark:hover:bg-slate-800 transition-colors text-left w-full min-w-0">
      <div className="size-8 rounded-lg bg-[#F5F7FA] dark:bg-slate-900 border border-[#DFE6ED]/80 dark:border-slate-700 flex items-center justify-center shrink-0 [&_svg]:size-4">
        {shortcut.icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold text-[#15324B] dark:text-slate-100 truncate">
          {shortcut.label}
        </div>
        {shortcut.subtitle && (
          <div className="text-[11px] text-[#345064] dark:text-slate-400 truncate tabular-nums">
            {shortcut.subtitle}
          </div>
        )}
      </div>
    </div>
  );

  if (shortcut.onClick || !shortcut.link) {
    return (
      <button
        type="button"
        onClick={() => {
          shortcut.onClick?.();
          onClose();
        }}
        className="w-full text-left rounded-xl cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]"
      >
        {inner}
      </button>
    );
  }

  const isExternal =
    shortcut.link.startsWith('http://') || shortcut.link.startsWith('https://');
  return (
    <a
      href={shortcut.link}
      onClick={onClose}
      {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="w-full block rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]"
    >
      {inner}
    </a>
  );
};

interface SearchResultCardProps extends SpotlightSearchResult {
  isActive: boolean;
  onClose: () => void;
}

const SearchResultCard = ({
  icon,
  label,
  description,
  link,
  onSelect,
  isActive,
  onClose,
}: SearchResultCardProps) => {
  const content = (
    <div
      className={cn(
        'flex items-center text-[#15324B] dark:text-slate-100 justify-start gap-3 py-2.5 px-3 rounded-xl transition-colors w-full text-left',
        isActive
          ? 'bg-white dark:bg-slate-800 shadow-xs ring-1 ring-[#DFE6ED] dark:ring-slate-700'
          : 'hover:bg-white/90 dark:hover:bg-slate-800/80'
      )}
    >
      <div className="size-8 rounded-lg bg-[#F5F7FA] dark:bg-slate-900 border border-[#DFE6ED]/80 dark:border-slate-700 [&_svg]:stroke-[1.7] [&_svg]:size-4 flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div className="flex flex-col min-w-0 flex-1">
        <p className="font-semibold text-[13px] truncate">{label}</p>
        <p className="text-xs text-[#345064] dark:text-slate-400 truncate tabular-nums">
          {description}
        </p>
      </div>
      <div
        className={cn(
          'flex items-center justify-end transition-opacity duration-150 shrink-0 text-[#0358A1] dark:text-sky-400',
          isActive ? 'opacity-100' : 'opacity-0 group-hover/card:opacity-100'
        )}
      >
        <ChevronRight className="size-4" />
      </div>
    </div>
  );

  if (onSelect || !link) {
    return (
      <button
        type="button"
        onClick={() => {
          onSelect?.();
          onClose();
        }}
        className="w-full group/card cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1] rounded-xl"
      >
        {content}
      </button>
    );
  }

  const isExternal = link.startsWith('http://') || link.startsWith('https://');
  return (
    <a
      href={link}
      onClick={onClose}
      {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="w-full block group/card focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1] rounded-xl"
    >
      {content}
    </a>
  );
};

export interface AppleSpotlightProps {
  shortcuts?: SpotlightShortcut[];
  searchResults?: SpotlightSearchResult[];
  value?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  emptyMessage?: string;
  shortcutsTitle?: string;
  maxShortcuts?: number;
  maxResults?: number;
  isOpen?: boolean;
  handleClose?: () => void;
}

const AppleSpotlight = ({
  shortcuts = [],
  searchResults = [],
  value,
  onValueChange,
  placeholder = 'Поиск',
  emptyMessage = 'Совпадений не найдено',
  shortcutsTitle = 'Быстрый переход',
  maxShortcuts = SPOTLIGHT_MAX_ITEMS,
  maxResults = SPOTLIGHT_MAX_ITEMS,
  isOpen = true,
  handleClose = () => {},
}: AppleSpotlightProps) => {
  const [hoveredSearchResult, setHoveredSearchResult] = useState<number | null>(null);
  const [internalSearchValue, setInternalSearchValue] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const { containerRef: dialogRef } = useDialogA11y<HTMLDivElement>({
    isOpen,
    onClose: handleClose,
    initialFocusRef: inputRef,
  });

  const searchValue = value !== undefined ? value : internalSearchValue;

  const visibleShortcuts = useMemo(
    () => shortcuts.slice(0, Math.max(0, maxShortcuts)),
    [shortcuts, maxShortcuts]
  );

  const visibleResults = useMemo(
    () => searchResults.slice(0, Math.max(0, maxResults)),
    [searchResults, maxResults]
  );

  const handleSearchValueChange = (nextValue: string) => {
    if (onValueChange) {
      onValueChange(nextValue);
    } else {
      setInternalSearchValue(nextValue);
    }
    setActiveIndex(0);
    setHoveredSearchResult(null);
  };

  useEffect(() => {
    if (!isOpen) {
      setHoveredSearchResult(null);
      return;
    }
    setActiveIndex(0);
  }, [isOpen, searchValue, visibleResults.length]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!searchValue || visibleResults.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % visibleResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + visibleResults.length) % visibleResults.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = visibleResults[activeIndex] || visibleResults[0];
      if (target) {
        if (target.onSelect) {
          target.onSelect();
        } else if (target.link) {
          const isExternal =
            target.link.startsWith('http://') || target.link.startsWith('https://');
          if (isExternal) {
            const anchor = document.createElement('a');
            anchor.href = target.link;
            anchor.target = '_blank';
            anchor.rel = 'noopener noreferrer';
            anchor.click();
          } else {
            window.location.assign(target.link);
          }
        }
        handleClose();
      }
    }
  };

  const activeHighlightIndex = hoveredSearchResult ?? activeIndex;
  const activePreviewLabel =
    hoveredSearchResult !== null && visibleResults[hoveredSearchResult]
      ? visibleResults[hoveredSearchResult].label
      : placeholder;

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={dialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="Быстрый поиск по CRM"
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
          transition={prefersReducedMotion ? { duration: 0 } : { duration: 0.16, ease: 'easeOut' }}
          className="fixed inset-0 z-[90] flex items-start sm:items-center justify-center p-3 pt-16 sm:p-6 bg-slate-950/45 backdrop-blur-xs"
          onClick={handleClose}
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
            transition={
              prefersReducedMotion ? { duration: 0 } : { duration: 0.18, ease: 'easeOut' }
            }
            className="w-full max-w-2xl bg-white dark:bg-slate-900 text-[#15324B] dark:text-slate-100 rounded-2xl shadow-2xl border border-[#DFE6ED] dark:border-slate-700 overflow-hidden"
          >
            {/* Search Input Bar */}
            <div className="flex items-center gap-3 px-4 sm:px-5 h-14 border-b border-[#DFE6ED]/80 dark:border-slate-800">
              <Search
                className="w-5 h-5 text-[#0358A1] dark:text-sky-400 shrink-0"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="text"
                value={searchValue}
                onChange={(e) => handleSearchValueChange(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder={activePreviewLabel}
                aria-label="Быстрый поиск"
                className="flex-1 min-w-0 bg-transparent outline-none ring-0 text-sm sm:text-base text-[#15324B] dark:text-slate-100 placeholder:text-[#345064]/60 dark:placeholder:text-slate-500"
              />
              {searchValue ? (
                <button
                  type="button"
                  onClick={() => {
                    handleSearchValueChange('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Очистить поиск"
                  className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#345064] dark:text-slate-400 hover:text-[#15324B] dark:hover:text-white hover:bg-[#F5F7FA] dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[11px] font-medium text-[#345064] dark:text-slate-400 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded select-none shrink-0">
                  Esc
                </kbd>
              )}
            </div>

            {/* Widgets (when empty query) or Focused Search Results */}
            {!searchValue ? (
              visibleShortcuts.length > 0 && (
                <div className="p-3 sm:p-4 bg-[#F5F7FA]/80 dark:bg-slate-900/90 space-y-2.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[#345064]/80 dark:text-slate-400 px-1">
                    {shortcutsTitle}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {visibleShortcuts.map((shortcut) => (
                      <ShortcutWidget
                        key={shortcut.label}
                        shortcut={shortcut}
                        onClose={handleClose}
                      />
                    ))}
                  </div>
                </div>
              )
            ) : (
              <div
                onMouseLeave={() => setHoveredSearchResult(null)}
                className="p-2 bg-[#F5F7FA]/85 dark:bg-slate-900/95 space-y-1"
              >
                {visibleResults.length === 0 ? (
                  <div className="py-6 px-4 text-center text-xs sm:text-sm text-[#345064] dark:text-slate-400">
                    {emptyMessage}
                  </div>
                ) : (
                  visibleResults.map((result, index) => (
                    <div
                      key={result.id || `search-result-${index}`}
                      onMouseEnter={() => setHoveredSearchResult(index)}
                    >
                      <SearchResultCard
                        icon={result.icon}
                        label={result.label}
                        description={result.description}
                        link={result.link}
                        onSelect={result.onSelect}
                        isActive={index === activeHighlightIndex}
                        onClose={handleClose}
                      />
                    </div>
                  ))
                )}

                {visibleResults.length > 0 && (
                  <div className="flex items-center justify-between px-2.5 pt-1.5 pb-0.5 text-[11px] text-[#345064]/80 dark:text-slate-400 border-t border-[#DFE6ED]/70 dark:border-slate-800">
                    <span>Показаны лучшие совпадения (до {maxResults})</span>
                    <span className="hidden sm:inline tabular-nums">
                      ↑↓ выбор · Enter открыть · Esc закрыть
                    </span>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};

export { AppleSpotlight };
