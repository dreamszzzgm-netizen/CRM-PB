import { useCallback, useEffect, useRef } from 'react';
import type { RefObject } from 'react';

/**
 * Общий набор правил доступности для модальных окон, поповеров и меню.
 *
 * Что даёт:
 * - переводит фокус внутрь диалога при открытии (initialFocusRef или первый focusable);
 * - удерживает Tab/Shift+Tab внутри контейнера (focus trap);
 * - закрывает по Escape через onClose;
 * - возвращает фокус на элемент, который был активен до открытия;
 * - блокирует прокрутку фона (счётчик, чтобы вложенные диалоги не «разблокировали» друг друга).
 *
 * Контейнер должен принимать `tabIndex={-1}`, чтобы фокус можно было поставить на него самого,
 * если внутри нет ни одного focusable-элемента.
 */

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

let scrollLockCount = 0;
let previousBodyOverflow = '';
let previousBodyPaddingRight = '';

function lockBodyScroll() {
  if (typeof document === 'undefined') return;
  if (scrollLockCount === 0) {
    const { body } = document;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    previousBodyOverflow = body.style.overflow;
    previousBodyPaddingRight = body.style.paddingRight;
    body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      const currentPadding = parseFloat(window.getComputedStyle(body).paddingRight) || 0;
      body.style.paddingRight = `${currentPadding + scrollbarWidth}px`;
    }
  }
  scrollLockCount += 1;
}

function unlockBodyScroll() {
  if (typeof document === 'undefined') return;
  scrollLockCount = Math.max(0, scrollLockCount - 1);
  if (scrollLockCount === 0) {
    document.body.style.overflow = previousBodyOverflow;
    document.body.style.paddingRight = previousBodyPaddingRight;
  }
}

function isElementVisible(element: HTMLElement): boolean {
  if (element.hasAttribute('hidden')) return false;
  if (element.getAttribute('aria-hidden') === 'true') return false;
  const style = window.getComputedStyle(element);
  if (style.visibility === 'hidden' || style.display === 'none') return false;
  return element.offsetWidth > 0 || element.offsetHeight > 0 || element === document.activeElement;
}

export interface DialogA11yOptions {
  isOpen: boolean;
  onClose?: () => void;
  /** Элемент, который получает фокус при открытии. По умолчанию — первый focusable. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Блокировать прокрутку body. Для модальных окон — true, для поповеров обычно false. */
  lockScroll?: boolean;
  /** Отключает перехват Escape, если закрытием управляет родитель. */
  closeOnEscape?: boolean;
}

export function useDialogA11y<T extends HTMLElement = HTMLDivElement>({
  isOpen,
  onClose,
  initialFocusRef,
  lockScroll = true,
  closeOnEscape = true,
}: DialogA11yOptions) {
  const containerRef = useRef<T | null>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const getFocusableElements = useCallback((): HTMLElement[] => {
    const container = containerRef.current;
    if (!container) return [];
    return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR) as NodeListOf<HTMLElement>).filter(
      isElementVisible
    );
  }, []);

  // Первичный фокус, блокировка прокрутки и возврат фокуса после закрытия.
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
    if (lockScroll) lockBodyScroll();

    const frame = window.requestAnimationFrame(() => {
      const explicitTarget = initialFocusRef?.current ?? null;
      const fallbackTarget = getFocusableElements()[0] ?? containerRef.current;
      (explicitTarget ?? fallbackTarget)?.focus({ preventScroll: true });
    });

    return () => {
      window.cancelAnimationFrame(frame);
      if (lockScroll) unlockBodyScroll();

      const previous = previouslyFocusedRef.current;
      previouslyFocusedRef.current = null;
      if (previous && previous.isConnected && typeof previous.focus === 'function') {
        previous.focus({ preventScroll: true });
      }
    };
    // initialFocusRef намеренно не в зависимостях: ref читается в момент открытия.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, lockScroll, getFocusableElements]);

  // Escape + удержание фокуса внутри контейнера.
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const container = containerRef.current;
      if (!container) return;

      const activeEl = document.activeElement as HTMLElement | null;
      const targetEl = event.target as HTMLElement | null;
      const activeDialog = activeEl?.closest('[role="dialog"]');
      const targetDialog = targetEl?.closest('[role="dialog"]');
      if (
        (activeDialog && activeDialog !== container) ||
        (targetDialog && targetDialog !== container)
      ) {
        return;
      }

      if (event.key === 'Escape') {
        if (!closeOnEscape || !onCloseRef.current) return;
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab') return;

      const focusable = getFocusableElements();
      if (focusable.length === 0) {
        event.preventDefault();
        container.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const activeInside = active ? container.contains(active) : false;

      if (!activeInside) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus({ preventScroll: true });
        return;
      }

      if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, closeOnEscape, getFocusableElements]);

  return { containerRef, getFocusableElements };
}
