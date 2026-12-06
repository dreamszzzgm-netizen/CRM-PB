import React, { createContext, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

type AccordionType = 'single' | 'multiple';

interface AccordionContextValue {
  openItems: string[];
  toggleItem: (value: string) => void;
}

const AccordionContext = createContext<AccordionContextValue | null>(null);

interface AccordionItemContextValue {
  value: string;
  isOpen: boolean;
}

const AccordionItemContext = createContext<AccordionItemContextValue | null>(null);

export interface AccordionProps {
  type?: AccordionType;
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
  className?: string;
  children: React.ReactNode;
}

export const Accordion: React.FC<AccordionProps> = ({
  type = 'multiple',
  value,
  defaultValue = [],
  onValueChange,
  className,
  children,
}) => {
  const [internalOpen, setInternalOpen] = useState<string[]>(defaultValue);
  const openItems = value ?? internalOpen;

  const toggleItem = (itemValue: string) => {
    const isCurrentlyOpen = openItems.includes(itemValue);
    let next: string[];

    if (type === 'single') {
      next = isCurrentlyOpen ? [] : [itemValue];
    } else {
      next = isCurrentlyOpen
        ? openItems.filter((item) => item !== itemValue)
        : [...openItems, itemValue];
    }

    if (value === undefined) {
      setInternalOpen(next);
    }
    onValueChange?.(next);
  };

  return (
    <AccordionContext.Provider value={{ openItems, toggleItem }}>
      <div className={cn('space-y-2.5', className)}>{children}</div>
    </AccordionContext.Provider>
  );
};

export interface AccordionItemProps {
  value: string;
  className?: string;
  children: React.ReactNode;
}

export const AccordionItem: React.FC<AccordionItemProps> = ({
  value,
  className,
  children,
}) => {
  const ctx = useContext(AccordionContext);
  if (!ctx) {
    throw new Error('AccordionItem must be used inside Accordion');
  }
  const isOpen = ctx.openItems.includes(value);

  return (
    <AccordionItemContext.Provider value={{ value, isOpen }}>
      <div
        data-state={isOpen ? 'open' : 'closed'}
        className={cn(
          'overflow-hidden rounded-xl border border-[#DFE6ED] bg-white transition-colors dark:border-slate-800 dark:bg-slate-900',
          isOpen && 'border-[#0358A1]/35 dark:border-sky-800/60',
          className
        )}
      >
        {children}
      </div>
    </AccordionItemContext.Provider>
  );
};

export interface AccordionTriggerProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  badge?: React.ReactNode;
  subtitle?: React.ReactNode;
}

export const AccordionTrigger: React.FC<AccordionTriggerProps> = ({
  badge,
  subtitle,
  className,
  children,
  onClick,
  ...props
}) => {
  const accordionCtx = useContext(AccordionContext);
  const itemCtx = useContext(AccordionItemContext);
  if (!accordionCtx || !itemCtx) {
    throw new Error('AccordionTrigger must be used inside AccordionItem');
  }

  const { isOpen, value } = itemCtx;

  return (
    <button
      type="button"
      aria-expanded={isOpen}
      data-state={isOpen ? 'open' : 'closed'}
      onClick={(e) => {
        accordionCtx.toggleItem(value);
        onClick?.(e);
      }}
      className={cn(
        'flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-[#F5F7FA] dark:hover:bg-slate-800/60',
        isOpen && 'border-b border-[#DFE6ED] bg-[#F5F7FA]/80 dark:border-slate-800 dark:bg-slate-800/40',
        className
      )}
      {...props}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs sm:text-[13px] font-semibold text-[#15324B] dark:text-slate-100">
            {children}
          </span>
          {badge}
        </div>
        {subtitle && (
          <div className="mt-0.5 text-[11px] text-[#345064]/80 dark:text-slate-400 truncate">
            {subtitle}
          </div>
        )}
      </div>
      <ChevronDown
        className={cn(
          'h-4 w-4 shrink-0 text-[#345064] transition-transform duration-200 dark:text-slate-400',
          isOpen && 'rotate-180 text-[#0358A1] dark:text-sky-400'
        )}
      />
    </button>
  );
};

export interface AccordionContentProps {
  className?: string;
  children: React.ReactNode;
}

export const AccordionContent: React.FC<AccordionContentProps> = ({
  className,
  children,
}) => {
  const itemCtx = useContext(AccordionItemContext);
  if (!itemCtx) {
    throw new Error('AccordionContent must be used inside AccordionItem');
  }

  return (
    <AnimatePresence initial={false}>
      {itemCtx.isOpen && (
        <motion.div
          key="content"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="overflow-hidden"
        >
          <div className={cn('p-3.5', className)}>{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
