import React from 'react';
import type { ZepbRegistryRecord } from '../../types';
import { ZEPB_ALL_COLUMNS, formatZepbDate } from '../../lib/zepb-import';

interface ZepbRecordFieldsGridProps {
  record: ZepbRegistryRecord;
  title?: string;
}

/** Сетка всех полей записи реестра ЗЭПБ. */
export const ZepbRecordFieldsGrid: React.FC<ZepbRecordFieldsGridProps> = ({
  record,
  title = 'Полные реквизиты записи реестра ЗЭПБ',
}) => (
  <>
    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
      {title}
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
      {ZEPB_ALL_COLUMNS.map((col) => {
        const rawVal = record[col.key] || '';
        const displayVal = col.isDate ? formatZepbDate(rawVal) : rawVal || '—';
        return (
          <div
            key={col.key}
            className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <div className="text-[10px] text-slate-400 font-semibold">{col.header}</div>
            <div
              className={`mt-1 text-slate-800 dark:text-slate-100 break-words ${
                col.isInn ||
                col.key === 'regNumber' ||
                col.key === 'erulNumber' ||
                col.key === 'conclusionNumber' ||
                col.key === 'tempNumber'
                  ? 'font-mono font-semibold'
                  : ''
              }`}
            >
              {displayVal}
            </div>
          </div>
        );
      })}
    </div>
  </>
);

export default ZepbRecordFieldsGrid;
