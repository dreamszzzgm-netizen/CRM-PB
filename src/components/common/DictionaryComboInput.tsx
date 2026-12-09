import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BookmarkPlus, Check, ChevronDown } from 'lucide-react';
import {
  hasDictionaryValue,
  normalizeDictionaryComparisonKey,
  normalizeDictionaryValue,
} from '../../lib/reference-dictionaries';

interface DictionaryComboInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onSelectOption?: (value: string) => void;
  options: string[];
  dictionaryLabel?: string;
  onSaveToDictionary?: (trimmedValue: string) => void;
  savePromptText?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  className?: string;
  ariaLabel?: string;
  emptyOptionsHint?: string;
}

export const DictionaryComboInput: React.FC<DictionaryComboInputProps> = ({
  id,
  value,
  onChange,
  onSelectOption,
  options,
  dictionaryLabel,
  onSaveToDictionary,
  savePromptText,
  placeholder,
  required,
  disabled = false,
  readOnly = false,
  className = '',
  ariaLabel,
  emptyOptionsHint = 'Справочник пока пуст — введите значение вручную и сохраните его для повторного выбора',
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const [isOpen, setIsOpen] = useState(false);
  const [showAllOptions, setShowAllOptions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
    openUpward: boolean;
  } | null>(null);

  const trimmedValue = useMemo(() => normalizeDictionaryValue(value), [value]);
  const isValueInDictionary = useMemo(
    () => (trimmedValue ? hasDictionaryValue(options, trimmedValue) : true),
    [options, trimmedValue]
  );

  const filteredOptions = useMemo(() => {
    if (showAllOptions || !trimmedValue) return options;
    const query = normalizeDictionaryComparisonKey(trimmedValue);
    const exactOrSub = options.filter((opt) =>
      normalizeDictionaryComparisonKey(opt).includes(query)
    );
    return exactOrSub;
  }, [options, showAllOptions, trimmedValue]);

  const updatePosition = () => {
    if (!inputRef.current) return;
    const rect = inputRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 220 && rect.top > 240;
    setCoords({
      top: openUpward ? rect.top - 4 : rect.bottom + 4,
      left: rect.left,
      width: rect.width,
      openUpward,
    });
  };

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();

    const handleWindowChange = (event: Event) => {
      if (
        event.type === 'scroll' &&
        dropdownRef.current &&
        event.target instanceof Node &&
        dropdownRef.current.contains(event.target)
      ) {
        return;
      }
      updatePosition();
    };

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current?.contains(target) ||
        dropdownRef.current?.contains(target)
      ) {
        return;
      }
      setIsOpen(false);
      setActiveIndex(-1);
    };

    window.addEventListener('resize', handleWindowChange);
    window.addEventListener('scroll', handleWindowChange, true);
    document.addEventListener('mousedown', handleOutsideClick);
    return () => {
      window.removeEventListener('resize', handleWindowChange);
      window.removeEventListener('scroll', handleWindowChange, true);
      document.removeEventListener('mousedown', handleOutsideClick);
    };
  }, [isOpen]);

  const commitSelection = (option: string) => {
    onChange(option);
    onSelectOption?.(option);
    setIsOpen(false);
    setShowAllOptions(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen) {
        setShowAllOptions(!trimmedValue);
        setIsOpen(true);
        setActiveIndex(0);
      } else if (filteredOptions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filteredOptions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (isOpen && filteredOptions.length > 0) {
        setActiveIndex((prev) =>
          prev <= 0 ? filteredOptions.length - 1 : prev - 1
        );
      }
    } else if (e.key === 'Enter' && isOpen && activeIndex >= 0) {
      const chosen = filteredOptions[activeIndex];
      if (chosen) {
        e.preventDefault();
        commitSelection(chosen);
      }
    } else if (e.key === 'Escape' && isOpen) {
      e.stopPropagation();
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const showSavePrompt =
    !disabled &&
    !readOnly &&
    Boolean(onSaveToDictionary) &&
    trimmedValue.length > 0 &&
    !isValueInDictionary;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listboxId : undefined}
          aria-label={ariaLabel}
          required={required}
          disabled={disabled}
          value={value}
          onFocus={() => {
            if (disabled) return;
            setShowAllOptions(
              !trimmedValue || hasDictionaryValue(options, trimmedValue)
            );
            setIsOpen(true);
          }}
          onChange={(e) => {
            setShowAllOptions(false);
            setActiveIndex(-1);
            onChange(e.target.value);
            if (!isOpen && !disabled) {
              setIsOpen(true);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          className={`${className} pr-9`}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onMouseDown={(e) => {
            e.preventDefault();
            if (disabled) return;
            if (isOpen) {
              setIsOpen(false);
            } else {
              setShowAllOptions(true);
              setIsOpen(true);
              inputRef.current?.focus();
            }
          }}
          aria-label="Выбрать из справочника"
          title="Выбрать из справочника"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 h-7 w-7 inline-flex items-center justify-center rounded-md text-[#345064] dark:text-slate-400 hover:text-[#0358A1] dark:hover:text-sky-300 hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-700/60 disabled:opacity-40 cursor-pointer transition-colors"
        >
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-150 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
      </div>

      {showSavePrompt && (
        <div className="mt-1.5 flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#E8EFF3]/80 dark:bg-sky-950/35 border border-[#DFE6ED] dark:border-sky-800/60 text-[11px]">
          <span className="text-[#345064] dark:text-slate-300 truncate">
            Отличается от типового{dictionaryLabel ? ` (${dictionaryLabel})` : ''}
          </span>
          <button
            type="button"
            onClick={() => onSaveToDictionary?.(trimmedValue)}
            className="inline-flex items-center gap-1 font-semibold text-[#0358A1] dark:text-sky-300 hover:underline shrink-0 cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>{savePromptText || 'Сохранить в справочник'}</span>
          </button>
        </div>
      )}

      {isOpen &&
        coords &&
        createPortal(
          <div
            ref={dropdownRef}
            id={listboxId}
            role="listbox"
            style={{
              position: 'fixed',
              left: `${coords.left}px`,
              width: `${Math.max(coords.width, 220)}px`,
              ...(coords.openUpward
                ? { bottom: `${window.innerHeight - coords.top}px` }
                : { top: `${coords.top}px` }),
            }}
            className="z-[130] max-h-60 overflow-y-auto rounded-xl bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 shadow-2xl py-1 text-xs"
          >
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-2.5 text-[11.5px] text-[#345064] dark:text-slate-400">
                {options.length === 0
                  ? emptyOptionsHint
                  : 'Совпадений не найдено — значение можно сохранить в справочник'}
              </div>
            ) : (
              filteredOptions.map((option, index) => {
                const isSelected =
                  normalizeDictionaryComparisonKey(option) ===
                  normalizeDictionaryComparisonKey(trimmedValue);
                const isActive = index === activeIndex;
                return (
                  <button
                    key={option}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commitSelection(option);
                    }}
                    onMouseEnter={() => setActiveIndex(index)}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#E8EFF3] dark:bg-slate-800 text-[#15324B] dark:text-white'
                        : isSelected
                        ? 'bg-blue-50/70 dark:bg-sky-950/40 text-[#0358A1] dark:text-sky-300 font-medium'
                        : 'text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="break-words leading-snug">{option}</span>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-[#0358A1] dark:text-sky-300 shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>,
          document.body
        )}
    </div>
  );
};
