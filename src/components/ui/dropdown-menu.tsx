"use client";

import { Button } from "@/components/ui/button";
import { ChevronDown } from "lucide-react";
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export type DropdownMenuOption = {
  label: string;
  onClick: () => void;
  Icon?: React.ReactNode;
  destructive?: boolean;
  disabled?: boolean;
  active?: boolean;
};

export type DropdownMenuProps = {
  options: DropdownMenuOption[];
  children?: React.ReactNode;
  className?: string;
  triggerClassName?: string;
  menuClassName?: string;
  align?: "left" | "right";
  size?: "default" | "sm" | "icon";
  variant?: "corporate" | "primary" | "ghost";
  showChevron?: boolean;
  ariaLabel?: string;
  title?: string;
};

const TRIGGER_VARIANT_CLASSES: Record<
  NonNullable<DropdownMenuProps["variant"]>,
  string
> = {
  corporate:
    "bg-white hover:bg-[#F5F7FA] text-[#15324B] border border-[#DFE6ED] hover:border-[#0358A1]/40 shadow-xs dark:bg-slate-900 dark:hover:bg-slate-800 dark:text-slate-100 dark:border-slate-700 dark:hover:border-slate-600",
  primary:
    "bg-[#0358A1] hover:bg-[#024785] text-white border border-[#0358A1] shadow-xs dark:bg-sky-600 dark:hover:bg-sky-500 dark:border-sky-600",
  ghost:
    "bg-transparent hover:bg-[#E8EFF3]/80 text-[#345064] hover:text-[#15324B] border border-transparent hover:border-[#DFE6ED] dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 dark:hover:border-slate-700",
};

const TRIGGER_SIZE_CLASSES: Record<
  NonNullable<DropdownMenuProps["size"]>,
  string
> = {
  default: "h-9 px-3.5 text-xs rounded-lg",
  sm: "h-8 px-2.5 text-xs rounded-lg",
  icon: "h-7 w-7 p-0 rounded-md",
};

interface MenuPosition {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  openUpward: boolean;
}

const DropdownMenu = ({
  options,
  children,
  className,
  triggerClassName,
  menuClassName,
  align = "left",
  size = "default",
  variant = "corporate",
  showChevron,
  ariaLabel,
  title,
}: DropdownMenuProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const hasFocusedFirstItemRef = useRef(false);
  const prefersReducedMotion = useReducedMotion();

  const shouldShowChevron = showChevron ?? size !== "icon";

  const getMenuItemElements = useCallback((): HTMLButtonElement[] => {
    const menu = menuRef.current;
    if (!menu) return [];
    return Array.from(
      menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])')
    );
  }, []);

  const closeMenu = useCallback((restoreFocus = true) => {
    setIsOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus({ preventScroll: true });
    }
  }, []);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    const estimatedHeight = Math.min(options.length * 36 + 16, 260);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < estimatedHeight && rect.top > spaceBelow;

    setMenuPos({
      top: openUpward ? undefined : rect.bottom + 6,
      bottom: openUpward ? window.innerHeight - rect.top + 6 : undefined,
      left: align === "left" ? Math.max(8, rect.left) : undefined,
      right:
        align === "right"
          ? Math.max(8, window.innerWidth - rect.right)
          : undefined,
      openUpward,
    });
  }, [align, options.length]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
  }, [isOpen, updatePosition]);

  const toggleDropdown = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setIsOpen((prev) => !prev);
  };

  useEffect(() => {
    if (!isOpen) {
      hasFocusedFirstItemRef.current = false;
      return;
    }

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu(true);
      }
    };

    const handleReposition = () => {
      updatePosition();
    };

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
    };
  }, [isOpen, updatePosition, closeMenu]);

  // Первый пункт получает фокус при открытии — меню сразу доступно с клавиатуры.
  useEffect(() => {
    if (!isOpen || !menuPos || hasFocusedFirstItemRef.current) return;
    const frame = window.requestAnimationFrame(() => {
      const items = getMenuItemElements();
      if (items.length === 0) return;
      hasFocusedFirstItemRef.current = true;
      items[0].focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, menuPos, getMenuItemElements]);

  // Стрелки / Home / End / Tab внутри меню.
  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = getMenuItemElements();
    if (items.length === 0) return;

    const activeIndex = items.findIndex((item) => item === document.activeElement);

    const focusAt = (index: number) => {
      event.preventDefault();
      const nextIndex = (index + items.length) % items.length;
      items[nextIndex].focus({ preventScroll: true });
    };

    switch (event.key) {
      case "ArrowDown":
        focusAt(activeIndex < 0 ? 0 : activeIndex + 1);
        break;
      case "ArrowUp":
        focusAt(activeIndex < 0 ? items.length - 1 : activeIndex - 1);
        break;
      case "Home":
        focusAt(0);
        break;
      case "End":
        focusAt(items.length - 1);
        break;
      case "Tab":
        // Не запираем фокус в меню, но закрываем его и возвращаем фокус триггеру.
        closeMenu(true);
        break;
      default:
        break;
    }
  };

  const menuContent = (
    <AnimatePresence>
      {isOpen && menuPos && (
        <motion.div
          ref={menuRef}
          role="menu"
          onKeyDown={handleMenuKeyDown}
          onClick={(e) => e.stopPropagation()}
          style={{
            position: "fixed",
            top: menuPos.top,
            bottom: menuPos.bottom,
            left: menuPos.left,
            right: menuPos.right,
          }}
          initial={
            prefersReducedMotion
              ? { opacity: 1 }
              : {
                  opacity: 0,
                  y: menuPos.openUpward ? 4 : -4,
                  scale: 0.97,
                }
          }
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={
            prefersReducedMotion
              ? { opacity: 0 }
              : {
                  opacity: 0,
                  y: menuPos.openUpward ? 4 : -4,
                  scale: 0.97,
                }
          }
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.16, ease: "easeOut" }
          }
          className={cn(
            "z-[70] min-w-[208px] max-w-[280px] p-1.5 rounded-xl border border-[#DFE6ED] bg-white text-[#15324B] shadow-lg ring-1 ring-[#15324B]/5 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:ring-white/5 flex flex-col gap-0.5",
            menuClassName
          )}
        >
          {options && options.length > 0 ? (
            options.map((option, index) => (
              <motion.button
                type="button"
                role="menuitem"
                disabled={option.disabled}
                initial={prefersReducedMotion ? false : { opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : {
                        duration: 0.14,
                        delay: Math.min(index * 0.025, 0.12),
                        ease: "easeOut",
                      }
                }
                whileTap={
                  prefersReducedMotion || option.disabled
                    ? undefined
                    : { scale: 0.98 }
                }
                key={option.label}
                onClick={(e) => {
                  e.stopPropagation();
                  if (option.disabled) return;
                  option.onClick();
                  closeMenu(false);
                }}
                className={cn(
                  "w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:pointer-events-none",
                  option.destructive
                    ? "text-[#BA2138] hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    : option.active
                    ? "bg-[#E8EFF3] text-[#0358A1] font-semibold dark:bg-slate-800 dark:text-sky-300"
                    : "text-[#15324B] hover:bg-[#F5F7FA] hover:text-[#0358A1] dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-sky-300"
                )}
              >
                {option.Icon && (
                  <span className="shrink-0 inline-flex items-center">
                    {option.Icon}
                  </span>
                )}
                <span className="truncate">{option.label}</span>
              </motion.button>
            ))
          ) : (
            <div className="px-3 py-2 text-xs text-[#345064] dark:text-slate-400">
              Нет доступных действий
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div
      ref={containerRef}
      onClick={(e) => e.stopPropagation()}
      className={cn("relative inline-block", className)}
    >
      <Button
        ref={triggerRef}
        type="button"
        variant="ghost"
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={ariaLabel}
        title={title}
        onClick={toggleDropdown}
        className={cn(
          "font-medium transition-colors focus-visible:ring-2 focus-visible:ring-[#0358A1]/30 focus-visible:ring-offset-0 cursor-pointer",
          TRIGGER_VARIANT_CLASSES[variant],
          TRIGGER_SIZE_CLASSES[size],
          triggerClassName
        )}
      >
        {children ?? "Меню"}
        {shouldShowChevron && (
          <motion.span
            className="ml-1.5 inline-flex items-center text-[#345064] dark:text-slate-400"
            animate={{ rotate: isOpen ? 180 : 0 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.2, ease: "easeOut" }
            }
          >
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5",
                variant === "primary" && "text-white/90"
              )}
            />
          </motion.span>
        )}
      </Button>

      {typeof document !== "undefined"
        ? createPortal(menuContent, document.body)
        : menuContent}
    </div>
  );
};

export { DropdownMenu };
