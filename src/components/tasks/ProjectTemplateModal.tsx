import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { PREDEFINED_PROJECT_TEMPLATES } from '../../lib/project-templates';
import { Sparkles, X, Building2, CheckCircle2, Calendar, ShieldCheck, ArrowRight } from 'lucide-react';
import { PearlButton } from '@/components/ui/pearl-button';

interface ProjectTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ProjectTemplateModal: React.FC<ProjectTemplateModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { organizations, applyTemplate, currentUser } = useApp();

  const [selectedTemplateId, setSelectedTemplateId] = useState(PREDEFINED_PROJECT_TEMPLATES[0]?.id || '');
  const [selectedOrgId, setSelectedOrgId] = useState(organizations[0]?.id || '');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);

  if (!isOpen) return null;

  const currentTemplate = PREDEFINED_PROJECT_TEMPLATES.find((t) => t.id === selectedTemplateId) || PREDEFINED_PROJECT_TEMPLATES[0];
  const isReadOnly = currentUser.role === 'viewer';

  const handleApply = () => {
    if (!selectedOrgId || !currentTemplate || isReadOnly) return;
    applyTemplate(currentTemplate.id, selectedOrgId);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-start justify-between">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-100 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400 shrink-0">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Создание задач из шаблона проекта
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Автоматическая генерация связанных задач с чек-листами и дедлайнами по 116-ФЗ
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
            aria-label="Закрыть"
          >
            <X className="w-4 h-4 relative z-10" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 p-6 overflow-y-auto space-y-6">
          
          {/* Organization & Date Picker */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                Организация (Заказчик проекта) *
              </label>
              <select
                value={selectedOrgId}
                onChange={(e) => setSelectedOrgId(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
              >
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name} (ИНН: {org.inn})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                Дата старта проекта
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Template Selection Radio Cards */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-3">
              Выберите типовой пакет услуг / проект
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PREDEFINED_PROJECT_TEMPLATES.map((tmpl) => {
                const isSelected = selectedTemplateId === tmpl.id;
                return (
                  <div
                    key={tmpl.id}
                    onClick={() => setSelectedTemplateId(tmpl.id)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-blue-50/50 dark:bg-blue-950/40 border-blue-600 ring-2 ring-blue-500/20 shadow-xs'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-sm text-slate-900 dark:text-slate-100">
                        {tmpl.name}
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold shrink-0">
                        {tmpl.tasks.length} задач
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {tmpl.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Preview of tasks to be created */}
          {currentTemplate && (
            <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900 dark:text-slate-100">
                  Состав пакета «{currentTemplate.name}»:
                </span>
                <span className="text-slate-400">
                  Всего задач: {currentTemplate.tasks.length}
                </span>
              </div>

              <div className="space-y-2">
                {currentTemplate.tasks.map((taskTmpl, index) => (
                  <div
                    key={index}
                    className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 font-bold flex items-center justify-center text-[10px] shrink-0">
                        {index + 1}
                      </span>
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {taskTmpl.title}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Тип: {taskTmpl.taskType} • Срок: +{taskTmpl.daysToDeadline} дн.
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                        taskTmpl.priority === 'high'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {taskTmpl.priority}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between">
          <PearlButton variant="secondary" size="md" onClick={onClose}>
            Отмена
          </PearlButton>
          {!isReadOnly && (
            <PearlButton
              variant="primary"
              size="md"
              onClick={handleApply}
              trailingIcon={<ArrowRight className="w-4 h-4" />}
            >
              Создать {currentTemplate?.tasks.length} задач по шаблону
            </PearlButton>
          )}
        </div>

      </div>
    </div>
  );
};
