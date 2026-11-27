import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  AccessConfigItem,
  TableConfigId,
  UiConfigState,
  UserRole,
} from '../../types';
import {
  ALL_ROLES,
  DEFAULT_REPORT_VIEWS_CONFIG,
  DEFAULT_SECTIONS_CONFIG,
  DEFAULT_TABLES_CONFIG,
  ROLE_LABELS,
  TABLE_LABELS,
  cloneConfigItems,
  reorderItemsByDrag,
  reorderItemsByIndex,
} from '../../lib/ui-config';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  GripVertical,
  LayoutGrid,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Table2,
} from 'lucide-react';

export type ConfigScope =
  | { type: 'sections' }
  | { type: 'reportViews' }
  | { type: 'table'; tableId: TableConfigId };

interface SectionColumnsManagerProps {
  lockedScope?: ConfigScope;
  compact?: boolean;
}

const SCOPE_OPTIONS: { key: string; label: string; scope: ConfigScope; kind: 'section' | 'table' }[] = [
  { key: 'sections', label: 'Разделы меню', scope: { type: 'sections' }, kind: 'section' },
  { key: 'reportViews', label: 'Подразделы «Отчёты»', scope: { type: 'reportViews' }, kind: 'section' },
  { key: 'table:organizations', label: 'Организации', scope: { type: 'table', tableId: 'organizations' }, kind: 'table' },
  { key: 'table:tasks', label: 'Задачи', scope: { type: 'table', tableId: 'tasks' }, kind: 'table' },
  { key: 'table:expertises_crm', label: 'Экспертизы ПБ (CRM)', scope: { type: 'table', tableId: 'expertises_crm' }, kind: 'table' },
  { key: 'table:expertises_zepb', label: 'Реестр ЗЭПБ (импорт)', scope: { type: 'table', tableId: 'expertises_zepb' }, kind: 'table' },
];

export const SectionColumnsManager: React.FC<SectionColumnsManagerProps> = ({
  lockedScope,
  compact = false,
}) => {
  const { uiConfig, updateUiConfig, currentUser, addToast } = useApp();

  const [selectedScopeKey, setSelectedScopeKey] = useState<string>(() => {
    if (!lockedScope) return 'sections';
    if (lockedScope.type === 'sections') return 'sections';
    if (lockedScope.type === 'reportViews') return 'reportViews';
    return `table:${lockedScope.tableId}`;
  });

  const activeScope: ConfigScope = useMemo(() => {
    if (lockedScope) return lockedScope;
    return SCOPE_OPTIONS.find((s) => s.key === selectedScopeKey)?.scope || { type: 'sections' };
  }, [lockedScope, selectedScopeKey]);

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [editingOrders, setEditingOrders] = useState<Record<string, string>>({});

  const isReadOnly = currentUser.role === 'viewer';

  const items: AccessConfigItem<string>[] = useMemo(() => {
    const raw =
      activeScope.type === 'sections'
        ? uiConfig.sections
        : activeScope.type === 'reportViews'
        ? uiConfig.reportViews
        : uiConfig.tables[activeScope.tableId];
    return [...raw].sort((a, b) => a.order - b.order);
  }, [activeScope, uiConfig]);

  const commitScopeItems = (nextItems: AccessConfigItem<string>[]) => {
    if (isReadOnly) return;
    const normalized = nextItems.map((item, idx) => ({ ...item, order: idx + 1 }));
    let nextConfig: UiConfigState;

    if (activeScope.type === 'sections') {
      nextConfig = {
        ...uiConfig,
        sections: normalized as UiConfigState['sections'],
      };
    } else if (activeScope.type === 'reportViews') {
      nextConfig = {
        ...uiConfig,
        reportViews: normalized as UiConfigState['reportViews'],
      };
    } else {
      nextConfig = {
        ...uiConfig,
        tables: {
          ...uiConfig.tables,
          [activeScope.tableId]: normalized,
        },
      };
    }

    updateUiConfig(nextConfig);
  };

  const handleToggleEnabled = (id: string) => {
    if (isReadOnly) return;
    if (activeScope.type === 'sections' && id === 'settings') {
      addToast({
        type: 'warning',
        title: 'Ограничение безопасности',
        message: 'Раздел «Настройки» нельзя отключить, чтобы сохранить доступ к управлению системой.',
      });
      return;
    }
    const next = items.map((item) =>
      item.id === id ? { ...item, enabled: !item.enabled } : item
    );
    commitScopeItems(next);
  };

  const handleToggleRoleHide = (id: string, role: UserRole) => {
    if (isReadOnly) return;
    if (activeScope.type === 'sections' && id === 'settings' && role === 'admin') {
      addToast({
        type: 'warning',
        title: 'Ограничение безопасности',
        message: 'Раздел «Настройки» нельзя скрыть от Администратора.',
      });
      return;
    }
    const next = items.map((item) => {
      if (item.id !== id) return item;
      const isHidden = item.hiddenForRoles.includes(role);
      const hiddenForRoles = isHidden
        ? item.hiddenForRoles.filter((r) => r !== role)
        : [...item.hiddenForRoles, role];
      return { ...item, hiddenForRoles };
    });
    commitScopeItems(next);
  };

  const handleMoveStep = (id: string, delta: -1 | 1) => {
    if (isReadOnly) return;
    const target = items.find((i) => i.id === id);
    if (!target) return;
    const nextOrder = target.order + delta;
    if (nextOrder < 1 || nextOrder > items.length) return;
    commitScopeItems(reorderItemsByIndex(items, id, nextOrder));
  };

  const handleCommitOrderInput = (id: string) => {
    if (isReadOnly) return;
    const rawVal = editingOrders[id];
    setEditingOrders((prev) => {
      const copy = { ...prev };
      delete copy[id];
      return copy;
    });
    if (rawVal === undefined) return;
    const parsed = Number(rawVal);
    if (!Number.isFinite(parsed)) return;
    commitScopeItems(reorderItemsByIndex(items, id, parsed));
  };

  const handleDropOnRow = (targetId: string) => {
    if (isReadOnly || !draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    commitScopeItems(reorderItemsByDrag(items, draggedId, targetId));
    setDraggedId(null);
    setDragOverId(null);
  };

  const handleEnableAllInScope = () => {
    if (isReadOnly) return;
    const next = items.map((item) => ({
      ...item,
      enabled: true,
      hiddenForRoles: [],
    }));
    commitScopeItems(next);
    addToast({
      type: 'success',
      title: 'Все элементы включены',
      message: 'Видимость для всех ролей восстановлена в выбранном разделе',
    });
  };

  const handleResetCurrentScope = () => {
    if (isReadOnly) return;
    const defaults =
      activeScope.type === 'sections'
        ? cloneConfigItems(DEFAULT_SECTIONS_CONFIG)
        : activeScope.type === 'reportViews'
        ? cloneConfigItems(DEFAULT_REPORT_VIEWS_CONFIG)
        : cloneConfigItems(DEFAULT_TABLES_CONFIG[activeScope.tableId]);

    commitScopeItems(defaults);
    addToast({
      type: 'info',
      title: 'Раздел сброшен',
      message: 'Порядок и видимость восстановлены по умолчанию',
    });
  };

  const scopeTitle =
    activeScope.type === 'sections'
      ? 'Разделы главного меню (боковая панель)'
      : activeScope.type === 'reportViews'
      ? 'Подразделы экрана «Отчёты»'
      : TABLE_LABELS[activeScope.tableId];

  const enabledCount = items.filter((i) => i.enabled).length;
  const visibleForCurrentRoleCount = items.filter(
    (i) =>
      (activeScope.type === 'sections' && i.id === 'settings' && currentUser.role === 'admin') ||
      (i.enabled && !i.hiddenForRoles.includes(currentUser.role))
  ).length;

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {/* Scope Switcher (only when not locked to a specific table/section) */}
      {!lockedScope && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-xs space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
              <SlidersHorizontal className="w-4 h-4 text-blue-600" />
              <span>Выберите раздел или таблицу для настройки</span>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Перетаскивайте строки (drag-and-drop) или задавайте индекс сортировки вручную
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {SCOPE_OPTIONS.map((opt) => {
              const isSelected = selectedScopeKey === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setSelectedScopeKey(opt.key);
                    setEditingOrders({});
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  {opt.kind === 'section' ? (
                    <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Table2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Editor Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
        {/* Card Header */}
        <div className="p-3.5 sm:p-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                {scopeTitle}
              </h3>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                Включено {enabledCount} из {items.length}
              </span>
              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                Видно для «{ROLE_LABELS[currentUser.role]}»: {visibleForCurrentRoleCount}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Включайте/отключайте элементы, меняйте порядок перетаскиванием или индексом (1–{items.length}) и скрывайте по ролям.
            </p>
          </div>

          {!isReadOnly && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleEnableAllInScope}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 border border-emerald-200 dark:border-emerald-800/60 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Показать все</span>
              </button>
              <button
                type="button"
                onClick={handleResetCurrentScope}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Сбросить</span>
              </button>
            </div>
          )}
        </div>

        {isReadOnly && (
          <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200/70 dark:border-amber-800/50 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>
              Роль «Наблюдатель» работает в режиме только для чтения. Переключитесь на Администратора или Оператора для изменения настроек.
            </span>
          </div>
        )}

        {/* Table Header Strip (Desktop) */}
        <div className="hidden md:grid md:grid-cols-[44px_92px_minmax(180px,1fr)_120px_285px] items-center gap-2 px-4 py-2 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          <div className="text-center">D&amp;D</div>
          <div>Порядок №</div>
          <div>Раздел / Столбец</div>
          <div className="text-center">Состояние</div>
          <div className="text-right">Скрытие по ролям (нажмите для скрытия)</div>
        </div>

        {/* Draggable Rows */}
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {items.map((item, idx) => {
            const isProtectedSettings = activeScope.type === 'sections' && item.id === 'settings';
            const isDragged = draggedId === item.id;
            const isDragTarget = dragOverId === item.id && draggedId !== item.id;
            const orderInputValue =
              editingOrders[item.id] !== undefined ? editingOrders[item.id] : String(item.order);

            return (
              <div
                key={item.id}
                draggable={!isReadOnly}
                onDragStart={(e) => {
                  if (isReadOnly) return;
                  setDraggedId(item.id);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', item.id);
                }}
                onDragOver={(e) => {
                  if (isReadOnly) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverId !== item.id) {
                    setDragOverId(item.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverId === item.id) {
                    setDragOverId(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnRow(item.id);
                }}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                className={`grid grid-cols-1 md:grid-cols-[44px_92px_minmax(180px,1fr)_120px_285px] items-center gap-2.5 md:gap-2 px-4 py-2.5 transition-all ${
                  isDragged
                    ? 'opacity-45 bg-blue-50/50 dark:bg-blue-950/30'
                    : isDragTarget
                    ? 'bg-blue-50/80 dark:bg-blue-950/40 ring-2 ring-inset ring-blue-500'
                    : !item.enabled
                    ? 'bg-slate-50/60 dark:bg-slate-900/40 opacity-75'
                    : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                }`}
              >
                {/* Drag Handle & Mobile Top Bar */}
                <div className="flex items-center justify-between md:justify-center">
                  <button
                    type="button"
                    disabled={isReadOnly}
                    className={`p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 ${
                      isReadOnly ? 'cursor-not-allowed opacity-40' : 'cursor-grab active:cursor-grabbing'
                    }`}
                    title="Перетащите для изменения порядка"
                    aria-label={`Перетащить ${item.label}`}
                  >
                    <GripVertical className="w-4 h-4" />
                  </button>
                  <span className="md:hidden text-[11px] font-mono text-slate-400">
                    Позиция #{item.order}
                  </span>
                </div>

                {/* Explicit Sort Index Input + Up/Down Arrows */}
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={items.length}
                    disabled={isReadOnly}
                    value={orderInputValue}
                    onChange={(e) =>
                      setEditingOrders((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    onBlur={() => handleCommitOrderInput(item.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.currentTarget.blur();
                      } else if (e.key === 'Escape') {
                        setEditingOrders((prev) => {
                          const copy = { ...prev };
                          delete copy[item.id];
                          return copy;
                        });
                      }
                    }}
                    aria-label={`Индекс сортировки для ${item.label}`}
                    title="Индекс сортировки (введите число и нажмите Enter)"
                    className="w-12 px-1.5 py-1 text-center font-mono text-xs rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 disabled:opacity-50"
                  />
                  <div className="flex flex-col">
                    <button
                      type="button"
                      disabled={isReadOnly || idx === 0}
                      onClick={() => handleMoveStep(item.id, -1)}
                      className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                      title="Выше"
                      aria-label={`Переместить ${item.label} выше`}
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={isReadOnly || idx === items.length - 1}
                      onClick={() => handleMoveStep(item.id, 1)}
                      className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-25 cursor-pointer disabled:cursor-not-allowed"
                      title="Ниже"
                      aria-label={`Переместить ${item.label} ниже`}
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Label & Description */}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`font-medium text-xs ${
                        item.enabled
                          ? 'text-slate-900 dark:text-slate-100'
                          : 'text-slate-400 dark:text-slate-500 line-through'
                      }`}
                    >
                      {item.label}
                    </span>
                    {isProtectedSettings && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold">
                        Защита админа
                      </span>
                    )}
                  </div>
                  {item.description && (
                    <div className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                      {item.description}
                    </div>
                  )}
                </div>

                {/* Enable / Disable Toggle */}
                <div className="flex items-center md:justify-center gap-2">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.enabled}
                    disabled={isReadOnly || isProtectedSettings}
                    onClick={() => handleToggleEnabled(item.id)}
                    title={
                      isProtectedSettings
                        ? 'Раздел «Настройки» всегда активен'
                        : item.enabled
                        ? 'Отключить элемент'
                        : 'Включить элемент'
                    }
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                      item.enabled ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                    } ${
                      isReadOnly || isProtectedSettings
                        ? 'opacity-60 cursor-not-allowed'
                        : 'cursor-pointer'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                        item.enabled ? 'translate-x-4.5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                  <span
                    className={`text-[11px] font-medium ${
                      item.enabled
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400'
                    }`}
                  >
                    {item.enabled ? 'Вкл' : 'Выкл'}
                  </span>
                </div>

                {/* Hide by Role Toggles */}
                <div className="flex items-center md:justify-end gap-1 flex-wrap">
                  {ALL_ROLES.map((role) => {
                    const isHidden = item.hiddenForRoles.includes(role);
                    const isLockedAdminSettings = isProtectedSettings && role === 'admin';
                    return (
                      <button
                        key={role}
                        type="button"
                        disabled={isReadOnly || isLockedAdminSettings}
                        onClick={() => handleToggleRoleHide(item.id, role)}
                        title={
                          isLockedAdminSettings
                            ? 'Раздел «Настройки» всегда виден Администратору'
                            : isHidden
                            ? `Скрыто для роли «${ROLE_LABELS[role]}» — нажмите, чтобы показать`
                            : `Видно для роли «${ROLE_LABELS[role]}» — нажмите, чтобы скрыть`
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                          isHidden
                            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                        } ${
                          isReadOnly || isLockedAdminSettings
                            ? 'opacity-50 cursor-not-allowed'
                            : 'cursor-pointer'
                        }`}
                      >
                        {isHidden ? (
                          <EyeOff className="w-3 h-3 text-rose-500 shrink-0" />
                        ) : (
                          <Eye className="w-3 h-3 text-slate-400 shrink-0" />
                        )}
                        <span>{ROLE_LABELS[role]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
