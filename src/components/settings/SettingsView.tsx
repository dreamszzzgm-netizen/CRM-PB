import { TableScrollArea } from '@/components/ui/table-scroll-area';
import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  getAuditLogs,
  getNomenclatureCounters,
  logAudit,
  saveNomenclatureCounters,
  STORAGE_KEYS,
} from '../../lib/storage';
import { createBackup, restoreBackup, serializeBackup, validateBackup } from '../../lib/backup';
import { NomenclatureCounters } from '../../types';
import { SectionColumnsManager } from './SectionColumnsManager';
import { EmailTemplatesManager } from './EmailTemplatesManager';
import { DocumentLibrary } from './DocumentLibrary';
import { ExpertOrganizationManager } from './ExpertOrganizationManager';
import { ReferenceDictionariesManager } from './ReferenceDictionariesManager';
import { NomenclatureView } from '../nomenclature/NomenclatureView';
import { PearlButton } from '../ui/pearl-button';
import {
  Hash,
  Database,
  Save,
  RotateCcw,
  Download,
  Upload,
  AlertTriangle,
  SlidersHorizontal,
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const { users, currentUser, addToast, resetData, resetUiConfig } = useApp();

  const [activeSettingsTab, setActiveSettingsTab] = useState<
    | 'sections'
    | 'expert_org'
    | 'dictionaries'
    | 'nomenclature'
    | 'docx_templates'
    | 'doc_library'
    | 'email_templates'
    | 'users'
    | 'audit'
    | 'database'
  >('sections');

  // Nomenclature state
  const [counters, setCounters] = useState<NomenclatureCounters>(getNomenclatureCounters());

  // Audit state
  const [auditLogs, setAuditLogs] = useState(getAuditLogs());

  const isReadOnly = currentUser.role === 'viewer';

  const handleSaveCounters = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    saveNomenclatureCounters(counters);
    addToast({
      type: 'success',
      title: 'Счётчики номенклатуры успешно сохранены',
    });
  };

  const handleBackupExport = () => {
    try {
      const json = serializeBackup(createBackup());
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `PB_Expert_CRM_Backup_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      logAudit({
        userId: currentUser.id,
        username: currentUser.fullName,
        action: 'exported_backup',
        entityType: 'backup',
        entityId: 'localStorage',
        details: 'Экспорт версионированной резервной копии localStorage',
      });
      addToast({ type: 'success', title: 'Резервная копия успешно выгружена в JSON' });
    } catch (error) {
      addToast({
        type: 'error',
        title: 'Не удалось сформировать резервную копию',
        message: error instanceof Error ? error.message : undefined,
      });
    }
  };

  const handleBackupImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (isReadOnly) {
      addToast({
        type: 'error',
        title: 'Недостаточно прав',
        message: 'Восстанавливать базу данных может только администратор или оператор.',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = (evt) => {
      const content = String(evt.target?.result ?? '');
      const validation = validateBackup(content);
      const envelope = validation.envelope;
      if (!validation.ok || !envelope) {
        addToast({
          type: 'error',
          title: 'Файл не является резервной копией CRM-PB',
          message: validation.errors.join(' '),
        });
        return;
      }

      const sections = Object.keys(envelope.data).length;
      if (!window.confirm(`Восстановить ${sections} разделов? Текущие данные будут перезаписаны.`)) return;

      const result = restoreBackup(content);
      if (!result.ok) {
        addToast({
          type: 'error',
          title: 'Ошибка восстановления из резервной копии',
          message: result.errors.join(' '),
        });
        return;
      }

      logAudit({
        userId: currentUser.id,
        username: currentUser.fullName,
        action: 'imported_backup',
        entityType: 'backup',
        entityId: 'localStorage',
        details: `Восстановлено разделов: ${result.appliedKeys?.length ?? 0}`,
      });
      addToast({ type: 'success', title: 'Резервная копия успешно восстановлена' });
      window.location.reload();
    };
    reader.onerror = () => {
      addToast({ type: 'error', title: 'Ошибка при чтении файла резервной копии' });
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5 max-w-[1680px] mx-auto">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[24px] leading-tight font-semibold tracking-tight text-[#15324B] dark:text-slate-100">
            Настройки и администрирование
          </h1>
          <p className="text-[13.5px] text-[#345064] dark:text-slate-400 mt-1">
            Разделы и столбцы, управление справочниками, номенклатура дел, библиотека шаблонов документов (DOCX, PDF), шаблоны e-mail, права доступа, аудит и база данных.
          </p>
        </div>

        {activeSettingsTab === 'sections' && !isReadOnly && (
          <PearlButton
            variant="secondary"
            size="sm"
            onClick={resetUiConfig}
            icon={<RotateCcw className="w-3.5 h-3.5" />}
          >
            Сбросить всю конфигурацию
          </PearlButton>
        )}
      </div>

      {/* Settings Sub-tabs */}
      <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-2">
        <div
          role="tablist"
          aria-label="Разделы настроек"
          className="flex items-center gap-1 bg-[#F5F7FA] dark:bg-slate-800/80 p-1 rounded-lg border border-[#DFE6ED] dark:border-slate-700 overflow-x-auto text-xs"
        >
          {[
            { id: 'sections', label: 'Разделы и столбцы' },
            { id: 'expert_org', label: 'Экспертная организация' },
            { id: 'dictionaries', label: 'Управление справочниками' },
            { id: 'nomenclature', label: 'Номенклатура дел' },
            { id: 'docx_templates', label: 'Шаблоны DOCX' },
            { id: 'doc_library', label: 'Библиотека документов' },
            { id: 'email_templates', label: 'Шаблоны e-mail' },
            { id: 'users', label: 'Эксперты и права доступа' },
            { id: 'audit', label: 'Журнал аудита действий' },
            { id: 'database', label: 'Управление базой данных' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeSettingsTab === tab.id}
              onClick={() => {
                setActiveSettingsTab(tab.id as any);
                if (tab.id === 'audit') setAuditLogs(getAuditLogs());
              }}
              className={`h-8 px-3 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1] ${
                activeSettingsTab === tab.id
                  ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-xs border border-[#DFE6ED] dark:border-slate-700'
                  : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 0: SECTIONS, ORDER & ROLE VISIBILITY */}
      {activeSettingsTab === 'sections' && (
        <div className="space-y-4">
          <div className="bg-[#E8EFF3]/70 dark:bg-blue-950/30 border border-[#DFE6ED] dark:border-blue-800/50 rounded-lg px-4 py-3 flex items-start gap-2.5 text-xs text-[#15324B] dark:text-blue-200">
            <SlidersHorizontal className="w-4 h-4 text-[#0358A1] dark:text-blue-400 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">
                Управление разделами меню, порядком столбцов и доступом по ролям
              </div>
              <p className="text-[12px] text-[#345064] dark:text-blue-300/90 mt-0.5">
                Отключайте ненужные разделы и колонки, меняйте порядок перетаскиванием (drag-and-drop) или по индексу сортировки и скрывайте отдельные элементы для ролей (Админ, Оператор, Наблюдатель).
              </p>
            </div>
          </div>
          <SectionColumnsManager />
        </div>
      )}

      {/* TAB 0B: EXPERT ORGANIZATION */}
      {activeSettingsTab === 'expert_org' && <ExpertOrganizationManager />}

      {/* TAB 0C: REFERENCE DICTIONARIES */}
      {activeSettingsTab === 'dictionaries' && <ReferenceDictionariesManager />}

      {/* TAB 1: NOMENCLATURE & NUMBERING COUNTERS */}
      {activeSettingsTab === 'nomenclature' && (
        <div className="space-y-5">
          <NomenclatureView embedded forcedTab="nomenclature" />

          <form
            onSubmit={handleSaveCounters}
            className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-5 space-y-5"
          >
          <div>
            <h3 className="font-semibold text-[15px] text-[#15324B] dark:text-slate-100 flex items-center gap-2">
              <Hash className="w-4 h-4 text-[#0358A1]" />
              <span>Настройка счётчиков номенклатуры дел</span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Формат генерируемых номеров: [ПРЕФИКС]-[ТЕКУЩИЙ_ГОД]-[НОМЕР_ИЗ_СЧЁТЧИКА] (например, <code>ЭПБ-2026-05</code>)
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            
            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700/80 space-y-1.5">
              <label className="block text-xs font-semibold uppercase text-slate-700 dark:text-slate-300">
                Экспертизы ПБ (ЭПБ)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  disabled={isReadOnly}
                  value={counters.expertizaNumber}
                  onChange={(e) => setCounters({ ...counters, expertizaNumber: Number(e.target.value) })}
                  className="w-full px-2.5 py-1 text-sm font-mono rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="text-[11px] text-slate-400">
                Следующий: <strong>ЭПБ-{new Date().getFullYear()}-{String(counters.expertizaNumber).padStart(2, '0')}</strong>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700/80 space-y-1.5">
              <label className="block text-xs font-semibold uppercase text-slate-700 dark:text-slate-300">
                Планы ликвидации (ПМЛА)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  disabled={isReadOnly}
                  value={counters.pmlaNumber}
                  onChange={(e) => setCounters({ ...counters, pmlaNumber: Number(e.target.value) })}
                  className="w-full px-2.5 py-1 text-sm font-mono rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="text-[11px] text-slate-400">
                Следующий: <strong>ПМЛА-{new Date().getFullYear()}-{String(counters.pmlaNumber).padStart(2, '0')}</strong>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700/80 space-y-1.5">
              <label className="block text-xs font-semibold uppercase text-slate-700 dark:text-slate-300">
                Аудиты ПБ (АУДИТ)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  disabled={isReadOnly}
                  value={counters.auditNumber}
                  onChange={(e) => setCounters({ ...counters, auditNumber: Number(e.target.value) })}
                  className="w-full px-2.5 py-1 text-sm font-mono rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="text-[11px] text-slate-400">
                Следующий: <strong>АУДИТ-{new Date().getFullYear()}-{String(counters.auditNumber).padStart(2, '0')}</strong>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700/80 space-y-1.5">
              <label className="block text-xs font-semibold uppercase text-slate-700 dark:text-slate-300">
                Декларации ПБ (ДЕКЛ)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  disabled={isReadOnly}
                  value={counters.declarationNumber}
                  onChange={(e) => setCounters({ ...counters, declarationNumber: Number(e.target.value) })}
                  className="w-full px-2.5 py-1 text-sm font-mono rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="text-[11px] text-slate-400">
                Следующий: <strong>ДЕКЛ-{new Date().getFullYear()}-{String(counters.declarationNumber).padStart(2, '0')}</strong>
              </div>
            </div>

            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700/80 space-y-1.5">
              <label className="block text-xs font-semibold uppercase text-slate-700 dark:text-slate-300">
                Договоры (ДОГ)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  disabled={isReadOnly}
                  value={counters.contractNumber}
                  onChange={(e) => setCounters({ ...counters, contractNumber: Number(e.target.value) })}
                  className="w-full px-2.5 py-1 text-sm font-mono rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="text-[11px] text-slate-400">
                Следующий: <strong>ДОГ-{new Date().getFullYear()}-{String(counters.contractNumber).padStart(2, '0')}</strong>
              </div>
            </div>

          </div>

          {!isReadOnly && (
            <div className="flex justify-end pt-3 border-t border-slate-100 dark:border-slate-800">
              <PearlButton
                type="submit"
                variant="primary"
                size="sm"
                icon={<Save className="w-3.5 h-3.5" />}
              >
                Сохранить настройки нумерации
              </PearlButton>
            </div>
          )}
        </form>
        </div>
      )}

      {/* TAB 1B: DOCX TEMPLATES */}
      {activeSettingsTab === 'docx_templates' && (
        <NomenclatureView embedded forcedTab="templates" />
      )}

      {/* TAB 1B-2: DOCUMENT TEMPLATE LIBRARY (DOCX, PDF FOR EMAILS) */}
      {activeSettingsTab === 'doc_library' && <DocumentLibrary />}

      {/* TAB 1C: EMAIL TEMPLATES */}
      {activeSettingsTab === 'email_templates' && (
        <EmailTemplatesManager
          onOpenDocumentLibrary={() => setActiveSettingsTab('doc_library')}
        />
      )}

      {/* TAB 2: EXPERTS DIRECTORY */}
      {activeSettingsTab === 'users' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
          <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-xs text-slate-900 dark:text-slate-100">
                Штатные эксперты и специалисты организации
              </h3>
              <p className="text-xs text-slate-400">
                Пользователи системы с разделением ролей (Администратор / Оператор / Наблюдатель)
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {users.map((u) => (
              <div key={u.id} className="p-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-xs text-slate-600 dark:text-slate-300">
                    {u.fullName.split(' ')[0][0]}{u.fullName.split(' ')[1]?.[0]}
                  </div>
                  <div>
                    <div className="font-medium text-xs text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <span>{u.fullName}</span>
                      {u.id === currentUser.id && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 font-semibold">
                          Вы
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                      <span>{u.email}</span>
                      <span>•</span>
                      <span className="text-slate-600 dark:text-slate-300">{u.specialization || 'Эксперт'}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-semibold uppercase ${
                      u.role === 'admin'
                        ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
                        : u.role === 'operator'
                        ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {u.role === 'admin' ? 'Администратор' : u.role === 'operator' ? 'Оператор' : 'Наблюдатель'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: AUDIT LOGS */}
      {activeSettingsTab === 'audit' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
          <div className="p-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <h3 className="font-semibold text-xs text-slate-900 dark:text-slate-100">
              Журнал аудита операций ({auditLogs.length})
            </h3>
            <span className="text-xs text-slate-400">
              Фиксация изменений данных и жизненного цикла по 116-ФЗ
            </span>
          </div>

          <TableScrollArea className="overflow-x-auto max-h-[600px]" title="Таблица прокручивается по горизонтали">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold uppercase text-slate-500 sticky top-0">
                <tr>
                  <th className="py-2.5 px-4">Время</th>
                  <th className="py-2.5 px-4">Пользователь</th>
                  <th className="py-2.5 px-4">Действие</th>
                  <th className="py-2.5 px-4">Сущность</th>
                  <th className="py-2.5 px-4">Описание</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 whitespace-nowrap text-slate-400 font-mono text-[11px]">
                      {new Date(log.createdAt).toLocaleString('ru-RU')}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {log.username}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-medium uppercase text-[10px]">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 font-medium text-blue-600 dark:text-blue-400">
                      {log.entityType}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                      {log.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScrollArea>
        </div>
      )}

      {/* TAB 4: DATABASE & BACKUP MANAGEMENT */}
      {activeSettingsTab === 'database' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-5">
          <div>
            <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-500" />
              <span>Резервное копирование и обслуживание базы данных</span>
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Версионированный экспорт и импорт всех {Object.keys(STORAGE_KEYS).length} разделов localStorage CRM (организации, ОПО, экспертизы, задачи, реестр, НПА, шаблоны, настройки)
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* Export backup */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-2.5">
              <div className="font-semibold text-xs text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Download className="w-4 h-4 text-emerald-500" />
                <span>Выгрузка резервной копии (JSON)</span>
              </div>
              <p className="text-xs text-slate-400">
                Сохраните файл базы данных на локальный компьютер для архивации или переноса.
              </p>
              <PearlButton
                variant="emerald"
                size="sm"
                onClick={handleBackupExport}
                icon={<Download className="w-3.5 h-3.5" />}
              >
                Скачать JSON бэкап
              </PearlButton>
            </div>

            {/* Import backup */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700/80 space-y-2.5">
              <div className="font-semibold text-xs text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Upload className="w-4 h-4 text-blue-500" />
                <span>Восстановление из файла (JSON)</span>
              </div>
              <p className="text-xs text-slate-400">
                Загрузите файл бэкапа CRM-PB. Доступно администратору и оператору; перед перезаписью потребуется подтверждение.
              </p>
              <label
                className={`pearl-btn pearl-btn-primary h-8 px-3 text-xs gap-1.5 rounded-lg ${
                  isReadOnly ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                }`}
                aria-disabled={isReadOnly}
                title={isReadOnly ? 'Доступно только администратору или оператору' : undefined}
              >
                <Upload className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">Выбрать JSON файл</span>
                <input
                  type="file"
                  accept=".json"
                  onChange={handleBackupImport}
                  disabled={isReadOnly}
                  className="hidden"
                />
              </label>
            </div>

          </div>

          {/* Reset button */}
          <div className="p-4 bg-rose-50/60 dark:bg-rose-950/20 rounded-xl border border-rose-200 dark:border-rose-800/60 space-y-2.5">
            <div className="font-semibold text-xs text-rose-800 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <span>Сброс базы данных к начальному состоянию</span>
            </div>
            <p className="text-xs text-rose-700/80 dark:text-rose-400">
              Заполнит базу демонстрационными промышленными предприятиями (НефтеХимПром, СтальПром, СибТрансГаз), ОПО I–IV классов, заключениями экспертиз и задачами по регламенту Ростехнадзора.
            </p>
            <PearlButton
              variant="danger"
              size="sm"
              disabled={isReadOnly}
              onClick={() => {
                if (isReadOnly) return;
                if (window.confirm('Сбросить базу данных к демонстрационному набору?')) {
                  resetData();
                }
              }}
              icon={<RotateCcw className="w-3.5 h-3.5" />}
            >
              Восстановить демо-данные
            </PearlButton>
          </div>

        </div>
      )}

    </div>
  );
};
