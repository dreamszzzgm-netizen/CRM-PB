import { cn } from '@/lib/utils';

import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRight, Search, X } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface SpotlightShortcut {
  label: string;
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

const SVGFilter = () => {
  return (
    <svg width="0" height="0" aria-hidden="true" className="absolute pointer-events-none">
      <filter id="blob">
        <feGaussianBlur stdDeviation="10" in="SourceGraphic" />
        <feColorMatrix
          values="
      1 0 0 0 0
      0 1 0 0 0
      0 0 1 0 0
      0 0 0 18 -9
    "
          result="blob"
        />
        <feBlend in="SourceGraphic" in2="blob" />
      </filter>
    </svg>
  );
};

interface ShortcutButtonProps {
  icon: React.ReactNode;
  label: string;
  link?: string;
  onClick?: () => void;
}

const ShortcutButton = ({ icon, label, link, onClick }: ShortcutButtonProps) => {
  const inner = (
    <div
      title={label}
      className="rounded-full cursor-pointer hover:shadow-lg opacity-65 hover:opacity-100 transition-[opacity,box-shadow] duration-200"
    >
      <div className="size-14 sm:size-16 aspect-square flex items-center justify-center">
        {icon}
      </div>
    </div>
  );

  if (onClick || !link) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1] rounded-full"
      >
        {inner}
      </button>
    );
  }

  const isExternal = link.startsWith('http://') || link.startsWith('https://');
  return (
    <a
      href={link}
      aria-label={label}
      {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      className="focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1] rounded-full"
    >
      {inner}
    </a>
  );
};

interface SpotlightPlaceholderProps {
  text: string;
  className?: string;
}

const SpotlightPlaceholder = ({ text, className }: SpotlightPlaceholderProps) => {
  return (
    <motion.div
      layout
      className={cn(
        'absolute inset-y-0 left-0 right-0 flex items-center pointer-events-none z-10 truncate',
        className
      )}
    >
      <AnimatePresence mode="popLayout">
        <motion.p
          layoutId={`placeholder-${text}`}
          key={`placeholder-${text}`}
          initial={{ opacity: 0, y: 10, filter: 'blur(5px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          exit={{ opacity: 0, y: -10, filter: 'blur(5px)' }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="truncate"
        >
          {text}
        </motion.p>
      </AnimatePresence>
    </motion.div>
  );
};

interface SpotlightInputProps {
  placeholder: string;
  hidePlaceholder: boolean;
  value: string;
  onChange: (value: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onClear?: () => void;
  placeholderClassName?: string;
}

const SpotlightInput = ({
  placeholder,
  hidePlaceholder,
  value,
  onChange,
  onKeyDown,
  onClear,
  placeholderClassName,
}: SpotlightInputProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div className="flex items-center w-full justify-start gap-3 px-5 sm:px-6 h-15 sm:h-16">
      <motion.div layoutId="search-icon" className="shrink-0 text-[#345064] dark:text-slate-400">
        <Search className="w-5 h-5 sm:w-6 sm:h-6" />
      </motion.div>
      <div className="flex-1 relative text-base sm:text-xl min-w-0">
        {!hidePlaceholder && (
          <SpotlightPlaceholder text={placeholder} className={placeholderClassName} />
        )}

        <motion.input
          ref={inputRef}
          layout="position"
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Быстрый поиск"
          className="w-full bg-transparent outline-none ring-0 text-[#15324B] dark:text-slate-100"
        />
      </div>
      {value && onClear && (
        <button
          type="button"
          onClick={() => {
            onClear();
            inputRef.current?.focus();
          }}
          aria-label="Очистить поиск"
          className="p-1.5 rounded-full text-[#345064] dark:text-slate-400 hover:text-[#15324B] dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};

interface SearchResultCardProps extends SpotlightSearchResult {
  isLast: boolean;
  isActive: boolean;
  onClose: () => void;
}

const SearchResultCard = ({
  icon,
  label,
  description,
  link,
  onSelect,
  isLast,
  isActive,
  onClose,
}: SearchResultCardProps) => {
  const content = (
    <div
      className={cn(
        'flex items-center text-[#15324B] dark:text-slate-100 justify-start gap-3 py-2.5 px-3 rounded-xl transition-all w-full text-left',
        isActive
          ? 'bg-white dark:bg-slate-800 shadow-sm'
          : 'hover:bg-white dark:hover:bg-slate-800/80 hover:shadow-sm',
        isLast && 'rounded-b-2xl'
      )}
    >
      <div className="size-8 [&_svg]:stroke-[1.6] [&_svg]:size-5 aspect-square flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div className="flex flex-col min-w-0 flex-1">
        <p className="font-semibold text-sm truncate">{label}</p>
        <p className="text-xs text-[#345064] dark:text-slate-400 truncate tabular-nums">
          {description}
        </p>
      </div>
      <div
        className={cn(
          'flex items-center justify-end transition-opacity duration-200 shrink-0 text-[#345064] dark:text-slate-400',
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
        className="overflow-hidden w-full group/card cursor-pointer focus:outline-none"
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
      className="overflow-hidden w-full block group/card focus:outline-none"
    >
      {content}
    </a>
  );
};

interface SearchResultsContainerProps {
  searchResults: SpotlightSearchResult[];
  activeIndex: number;
  emptyMessage: string;
  onHover: (index: number | null) => void;
  onClose: () => void;
}

const SearchResultsContainer = ({
  searchResults,
  activeIndex,
  emptyMessage,
  onHover,
  onClose,
}: SearchResultsContainerProps) => {
  return (
    <motion.div
      layout
      onMouseLeave={() => onHover(null)}
      className="px-2 border-t border-[#DFE6ED] dark:border-slate-800 flex flex-col bg-[#F5F7FA]/95 dark:bg-slate-900/95 max-h-96 overflow-y-auto w-full py-2"
    >
      {searchResults.length === 0 ? (
        <div className="py-6 px-4 text-center text-xs sm:text-sm text-[#345064] dark:text-slate-400">
          {emptyMessage}
        </div>
      ) : (
        searchResults.map((result, index) => (
          <motion.div
            key={result.id || `search-result-${index}`}
            onMouseEnter={() => onHover(index)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              delay: Math.min(index * 0.03, 0.25),
              duration: 0.16,
              ease: 'easeOut',
            }}
          >
            <SearchResultCard
              icon={result.icon}
              label={result.label}
              description={result.description}
              link={result.link}
              onSelect={result.onSelect}
              isLast={index === searchResults.length - 1}
              isActive={index === activeIndex}
              onClose={onClose}
            />
          </motion.div>
        ))
      )}
    </motion.div>
  );
};

export interface AppleSpotlightProps {
  shortcuts?: SpotlightShortcut[];
  searchResults?: SpotlightSearchResult[];
  value?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  emptyMessage?: string;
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
  isOpen = true,
  handleClose = () => {},
}: AppleSpotlightProps) => {
  const [hovered, setHovered] = useState(false);
  const [hoveredSearchResult, setHoveredSearchResult] = useState<number | null>(null);
  const [hoveredShortcut, setHoveredShortcut] = useState<number | null>(null);
  const [internalSearchValue, setInternalSearchValue] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const searchValue = value !== undefined ? value : internalSearchValue;

  const handleSearchValueChange = (nextValue: string) => {
    if (onValueChange) {
      onValueChange(nextValue);
    } else {
      setInternalSearchValue(nextValue);
    }
    setActiveIndex(0);
  };

  useEffect(() => {
    if (!isOpen) {
      setHovered(false);
      setHoveredShortcut(null);
      setHoveredSearchResult(null);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose]);

  useEffect(() => {
    setActiveIndex(0);
  }, [searchValue, searchResults.length]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!searchValue || searchResults.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % searchResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + searchResults.length) % searchResults.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = searchResults[activeIndex] || searchResults[0];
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

  const showShortcuts = hovered && !searchValue && shortcuts.length > 0;

  const modalContent = (
    <AnimatePresence mode="wait">
      {isOpen && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Быстрый поиск Spotlight"
          initial={{
            opacity: 0,
            scaleX: 1.06,
            scaleY: 0.96,
            y: -10,
          }}
          animate={{
            opacity: 1,
            scaleX: 1,
            scaleY: 1,
            y: 0,
          }}
          exit={{
            opacity: 0,
            scaleX: 1.04,
            scaleY: 0.96,
            y: 10,
          }}
          transition={{
            stiffness: 520,
            damping: 42,
            type: 'spring',
          }}
          className="fixed inset-0 z-[90] flex flex-col items-center justify-center p-3 sm:p-6 bg-slate-950/45 backdrop-blur-xs"
          onClick={handleClose}
        >
          <SVGFilter />

          <div
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => {
              setHovered(false);
              setHoveredShortcut(null);
            }}
            onClick={(e) => e.stopPropagation()}
            style={!searchValue && shortcuts.length > 0 ? { filter: 'url(#blob)' } : undefined}
            className={cn(
              'w-full flex items-center justify-end gap-3 sm:gap-4 z-20 group',
              '[&>div]:bg-neutral-100/95 dark:[&>div]:bg-slate-900/95 [&>div]:text-[#15324B] dark:[&>div]:text-slate-100 [&>div]:rounded-full [&>div]:backdrop-blur-xl',
              '[&_svg]:stroke-[1.5]',
              'max-w-3xl'
            )}
          >
            <AnimatePresence mode="popLayout">
              <motion.div
                layoutId="search-input-container"
                transition={{
                  layout: {
                    duration: 0.45,
                    type: 'spring',
                    bounce: 0.2,
                  },
                }}
                style={{
                  borderRadius: '28px',
                }}
                className="w-full flex flex-col items-center justify-start z-10 relative shadow-2xl overflow-hidden border border-[#DFE6ED] dark:border-slate-700"
              >
                <SpotlightInput
                  placeholder={
                    hoveredShortcut !== null && shortcuts[hoveredShortcut]
                      ? shortcuts[hoveredShortcut].label
                      : hoveredSearchResult !== null && searchResults[hoveredSearchResult]
                      ? searchResults[hoveredSearchResult].label
                      : placeholder
                  }
                  placeholderClassName={
                    hoveredSearchResult !== null
                      ? 'text-[#15324B] dark:text-slate-100'
                      : 'text-slate-400 dark:text-slate-500'
                  }
                  hidePlaceholder={!(hoveredSearchResult !== null || !searchValue)}
                  value={searchValue}
                  onChange={handleSearchValueChange}
                  onKeyDown={handleInputKeyDown}
                  onClear={() => handleSearchValueChange('')}
                />

                {searchValue && (
                  <SearchResultsContainer
                    searchResults={searchResults}
                    activeIndex={activeIndex}
                    emptyMessage={emptyMessage}
                    onHover={setHoveredSearchResult}
                    onClose={handleClose}
                  />
                )}
              </motion.div>

              {showShortcuts &&
                shortcuts.map((shortcut, index) => (
                  <motion.div
                    key={`shortcut-${shortcut.label}-${index}`}
                    onMouseEnter={() => setHoveredShortcut(index)}
                    layout
                    initial={{ scale: 0.7, x: -1 * (64 * (index + 1)) }}
                    animate={{ scale: 1, x: 0 }}
                    exit={{
                      scale: 0.7,
                      x:
                        1 *
                        (16 * (shortcuts.length - index - 1) +
                          64 * (shortcuts.length - index - 1)),
                    }}
                    transition={{
                      duration: 0.65,
                      type: 'spring',
                      bounce: 0.2,
                      delay: index * 0.04,
                    }}
                    className="hidden sm:block rounded-full cursor-pointer shrink-0 border border-[#DFE6ED]/80 dark:border-slate-700/80 shadow-lg"
                  >
                    <ShortcutButton
                      icon={shortcut.icon}
                      label={shortcut.label}
                      link={shortcut.link}
                      onClick={() => {
                        shortcut.onClick?.();
                        handleClose();
                      }}
                    />
                  </motion.div>
                ))}
            </AnimatePresence>
          </div>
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
