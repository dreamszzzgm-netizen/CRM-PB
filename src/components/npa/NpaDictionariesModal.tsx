import React, { useState } from 'react';
import { X, Plus, Trash2, Edit3, Check, ShieldCheck, BookOpen, Tag } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { NpaDictionaries } from '../../types';
import { PearlButton } from '../ui/pearl-button';

interface NpaDictionariesModalProps {
  onClose: () => void;
}

export const NpaDictionariesModal: React.FC<NpaDictionariesModalProps> = ({ onClose }) => {
  const { npaDictionaries, updateNpaDictionaries, addToast } = useApp();
  const [draft, setDraft] = useState<NpaDictionaries>(() => ({
    docTypes: [...npaDictionaries.docTypes],
    topics: [...npaDictionaries.topics],
    operatorCanEditNpa: npaDictionaries.operatorCanEditNpa,
  }));

  const [newDocType, setNewDocType] = useState('');
  const [newTopic, setNewTopic] = useState('');
  const [editingDocIdx, setEditingDocIdx] = useState<number | null>(null);
  const [editingDocVal, setEditingDocVal] = useState('');
  const [editingTopicIdx, setEditingTopicIdx] = useState<number | null>(null);
  const [editingTopicVal, setEditingTopicVal] = useState('');

  const addDocType = () => {
    const val = newDocType.trim();
    if (!val) return;
    if (draft.docTypes.some((d) => d.toLowerCase() === val.toLowerCase())) {
      addToast({ type: 'warning', title: 'Такой тип документа уже существует' });
      return;
    }
    setDraft((prev) => ({ ...prev, docTypes: [...prev.docTypes, val] }));
    setNewDocType('');
  };

  const addTopic = () => {
    const val = newTopic.trim();
    if (!val) return;
    if (draft.topics.some((t) => t.toLowerCase() === val.toLowerCase())) {
      addToast({ type: 'warning', title: 'Такое тематическое направление уже существует' });
      return;
    }
    setDraft((prev) => ({ ...prev, topics: [...prev.topics, val] }));
    setNewTopic('');
  };

  const saveEditDocType = (idx: number) => {
    const val = editingDocVal.trim();
    if (!val) return;
    setDraft((prev) => ({
      ...prev,
      docTypes: prev.docTypes.map((d, i) => (i === idx ? val : d)),
    }));
    setEditingDocIdx(null);
  };

  const saveEditTopic = (idx: number) => {
    const val = editingTopicVal.trim();
    if (!val) return;
    setDraft((prev) => ({
      ...prev,
      topics: prev.topics.map((t, i) => (i === idx ? val : t)),
    }));
    setEditingTopicIdx(null);
  };

  const handleSave = () => {
    try {
      updateNpaDictionaries(draft);
      onClose();
    } catch (err: any) {
      addToast({ type: 'error', title: 'Ошибка сохранения', message: err.message });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-3 sm:p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Справочники и права доступа НПА
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Настройка типов документов, тематических направлений и полномочий оператора
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {/* Права оператора (п. 2.7) */}
          <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/20 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Редактирование НПА ролью «Оператор»
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  По умолчанию оператор имеет доступ только на просмотр справочника НПА. Включите опцию, чтобы разрешить добавление и актуализацию карточек НПА оператором.
                </p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer shrink-0 mt-1">
              <input
                type="checkbox"
                checked={draft.operatorCanEditNpa}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, operatorCanEditNpa: e.target.checked }))
                }
                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {draft.operatorCanEditNpa ? 'Разрешено' : 'Только просмотр'}
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Типы документов */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50/50 dark:bg-slate-800/20 flex flex-col">
              <div className="flex items-center gap-2 mb-3">
                <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  Типы документов ({draft.docTypes.length})
                </h3>
              </div>
              <div className="flex gap-2 mb-3">
                <input
                  type="text"
                  value={newDocType}
                  onChange={(e) => setNewDocType(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addDocType()}
                  placeholder="Новый тип документа..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                />
                <PearlButton variant="primary" size="xs" icon={<Plus className="w-3.5 h-3.5" />} onClick={addDocType}>
                  Добавить
                </PearlButton>
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {draft.docTypes.map((dt, idx) => (
                  <div
                    key={`${dt}-${idx}`}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 text-xs"
                  >
                    {editingDocIdx === idx ? (
                      <input
                        type="text"
                        value={editingDocVal}
                        onChange={(e) => setEditingDocVal(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && saveEditDocType(idx)}
                        className="flex-1 px-2 py-0.5 text-xs border border-blue-400 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        autoFocus
                      />
                    ) : (
                      <span className="font-medium text-slate-700 dark:text-slate-200 truncate">{dt}</span>
                    )}
                    <div className="flex items-center gap-1 shrink-0">
                      {editingDocIdx === idx ? (
                        <button
                          type="button"
                          onClick={() => saveEditDocType(idx)}
                          className="p-1 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded"
                          title="Сохранить"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDocIdx(idx);
                            setEditingDocVal(dt);
                          }}
                          className="p-1 text-slate-400 hover:text-blue-600 rounded"
                          title="Изменить"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            docTypes: prev.docTypes.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 rounded"
                        title="Удалить"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Тематические направления */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-4 bg-slate-50/50 dark:bg-slate-800/20 flex flex-col">
              <div className="flex items-center gap-2 mb-3">
                <Tag className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                  Тематические направления ({draft.topics.length})
                </h3>
              </div>
              <div className="flex gap-2 mb-3">
                <input
                  type="text"
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addTopic()}
                  placeholder="Новая тематика..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                />
                <PearlButton variant="primary" size="xs" icon={<Plus className="w-3.5 h-3.5" />} onClick={addTopic}>
                  Добавить
                </PearlButton>
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {draft.topics.map((tp, idx) => (
                  <div
                    key={`${tp}-${idx}`}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700/80 text-xs"
                  >
                    {editingTopicIdx === idx ? (
                      <input
                        type="text"
                        value={editingTopicVal}
                        onChange={(e) => setEditingTopicVal(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && saveEditTopic(idx)}
                        className="flex-1 px-2 py-0.5 text-xs border border-blue-400 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        autoFocus
                      />
                    ) : (
                      <span className="font-medium text-slate-700 dark:text-slate-200 truncate">{tp}</span>
                    )}
                    <div className="flex items-center gap-1 shrink-0">
                      {editingTopicIdx === idx ? (
                        <button
                          type="button"
                          onClick={() => saveEditTopic(idx)}
                          className="p-1 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded"
                          title="Сохранить"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTopicIdx(idx);
                            setEditingTopicVal(tp);
                          }}
                          className="p-1 text-slate-400 hover:text-blue-600 rounded"
                          title="Изменить"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            topics: prev.topics.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1 text-slate-400 hover:text-rose-600 rounded"
                        title="Удалить"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-end gap-2">
          <PearlButton variant="secondary" size="sm" onClick={onClose}>
            Отмена
          </PearlButton>
          <PearlButton variant="primary" size="sm" onClick={handleSave}>
            Сохранить справочники
          </PearlButton>
        </div>
      </div>
    </div>
  );
};
