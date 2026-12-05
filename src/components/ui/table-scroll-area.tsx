import React, { useEffect, useRef, useState } from 'react';

interface TableScrollAreaProps {
  className?: string;
  title?: string;
  children: React.ReactNode;
}

export const TableScrollArea: React.FC<TableScrollAreaProps> = ({
  className = '',
  title,
  children,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [atEnd, setAtEnd] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const update = () => {
      const overflow = el.scrollWidth > el.clientWidth + 2;
      setHasOverflow(overflow);
      setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 2);
    };

    update();
    el.addEventListener('scroll', update);
    const observer = new ResizeObserver(update);
    observer.observe(el);

    return () => {
      el.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, []);

  return (
    <div className="relative">
      <div ref={ref} className={`table-scroll ${className}`} title={title}>
        {children}
      </div>
      {hasOverflow && !atEnd && (
        <div className="pointer-events-none flex justify-end border-t border-[#DFE6ED] bg-[#F5F7FA]/70 px-3 py-1 text-[11px] font-medium text-[#345064] dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">
          Прокрутите вправо →
        </div>
      )}
    </div>
  );
};
