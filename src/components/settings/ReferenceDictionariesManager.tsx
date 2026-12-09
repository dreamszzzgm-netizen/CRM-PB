import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Edit3,
  Link2,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  INITIAL_REFERENCE_DICTIONARIES,
  REFERENCE_DICTIONARY_META,
  deduplicateDictionaryList,
  findOpoAutoFillByFullName,
  hasDictionaryValue,
  normalizeDictionaryComparisonKey,
  normalizeDictionaryValue,
  parseBulkDictionaryEntries,
} from '../../lib/reference-dictionaries';
import type {
  CrmReferenceDictionaries,
  OpoAutoFillRule,
  ReferenceDictionaryKey,
} from '../../types';
import { PearlButton } from '../ui/pearl-button';

const CATEGORY_LABELS: Record<'expertise' | 'opo' | 'common', string> = {
  expertise: 'Типовые наименования экспертиз',
  opo: 'Справочники ОПО, кодов и площадок',
  common: 'Объекты и назначение экспертизы',
};

const inputClass =
  'w-full h-9 px-3 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0358A1] disabled:opacity-60 transition-colors';

export const ReferenceDictionariesManager: React.FC = () => {
  const {
    currentUser,
    referenceDictionaries,
    updateReferenceDictionaries,
    addToast,
  } = useApp();

  const isReadOnly = currentUser.role === 'viewer';

  const [selectedKey, setSelectedKey] =
    useState<ReferenceDictionaryKey>('expertiseNamesTu');
  const [searchQuery, setSearchQuery] = useState('');
  const [newItemValue, setNewItemValue] = useState('');
  const [isBulkAddOpen, setIsBulkAddOpen] = useState(false);
  const [bulkText, setBulkText] = useState('');

  // Optional auto-fill draft when adding a new OPO full name
  const [newRuleTypicalName, setNewRuleTypicalName] = useState('');
  const [newRuleIndustryCode, setNewRuleIndustryCode] = useState('');

  // Inline item edit state
  const [editingItem, setEditingItem] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');

  // Linked OPO auto-fill rule editing state
  const [editingRuleForFullName, setEditingRuleForFullName] = useState<string | null>(
    null
  );
  const [ruleTypicalDraft, setRuleTypicalDraft] = useState('');
  const [ruleIndustryCodeDraft, setRuleIndustryCodeDraft] = useState('');

  const selectedMeta = useMemo(
    () =>
      REFERENCE_DICTIONARY_META.find((item) => item.key === selectedKey) ||
      REFERENCE_DICTIONARY_META[0],
    [selectedKey]
  );

  const items = referenceDictionaries[selectedKey];

  const filteredItems = useMemo(() => {
    const q = normalizeDictionaryComparisonKey(searchQuery);
    if (!q) return items;
    return items.filter((item) =>
      normalizeDictionaryComparisonKey(item).includes(q)
    );
  }, [items, searchQuery]);

  const groupedDictionaries = useMemo(() => {
    return (['expertise', 'opo', 'common'] as const).map((cat) => ({
      category: cat,
      label: CATEGORY_LABELS[cat],
      entries: REFERENCE_DICTIONARY_META.filter((item) => item.category === cat),
    }));
  }, []);

  const handleSelectDictionary = (key: ReferenceDictionaryKey) => {
    setSelectedKey(key);
    setSearchQuery('');
    setNewItemValue('');
    setIsBulkAddOpen(false);
    setBulkText('');
    setNewRuleTypicalName('');
    setNewRuleIndustryCode('');
    setEditingItem(null);
    setEditingValue('');
    setEditingRuleForFullName(null);
  };

  const handleBulkAdd = () => {
    if (isReadOnly) return;
    const candidates = parseBulkDictionaryEntries(bulkText);
    if (candidates.length === 0) return;

    const newOnes = candidates.filter((val) => !hasDictionaryValue(items, val));
    if (newOnes.length === 0) {
      addToast({
        type: 'info',
        title: 'Все введённые значения уже есть в справочнике',
      });
      return;
    }

    const next: CrmReferenceDictionaries = {
      ...referenceDictionaries,
      [selectedKey]: deduplicateDictionaryList([...items, ...newOnes]),
    };
    updateReferenceDictionaries(
      next,
      `Добавлено записей в «${selectedMeta.shortTitle}»: ${newOnes.length}`
    );
    setBulkText('');
    setIsBulkAddOpen(false);
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;

    const cleaned = normalizeDictionaryValue(newItemValue);
    if (!cleaned) return;

    if (hasDictionaryValue(items, cleaned)) {
      addToast({
        type: 'info',
        title: 'Значение уже есть в справочнике',
        message: cleaned,
      });
      return;
    }

    const next: CrmReferenceDictionaries = {
      ...referenceDictionaries,
      [selectedKey]: deduplicateDictionaryList([...items, cleaned]),
    };

    if (selectedKey === 'opoFullNames') {
      const typical = normalizeDictionaryValue(newRuleTypicalName);
      const code = normalizeDictionaryValue(newRuleIndustryCode);
      if (typical || code) {
        if (typical) {
          next.opoTypicalNames = deduplicateDictionaryList([
            ...next.opoTypicalNames,
            typical,
          ]);
        }
        if (code) {
          next.opoSectionCodes = deduplicateDictionaryList([
            ...next.opoSectionCodes,
            code,
          ]);
        }
        const matchKey = normalizeDictionaryComparisonKey(cleaned);
        const existingRule = next.opoAutoFillRules.find(
          (r) => normalizeDictionaryComparisonKey(r.fullName) === matchKey
        );
        const rule: OpoAutoFillRule = {
          id:
            existingRule?.id ||
            `opo-rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fullName: cleaned,
          typicalName: typical,
          industryCode: code,
        };
        next.opoAutoFillRules = existingRule
          ? next.opoAutoFillRules.map((r) => (r.id === existingRule.id ? rule : r))
          : [...next.opoAutoFillRules, rule];
      }
    }

    updateReferenceDictionaries(next, `Добавлено в «${selectedMeta.shortTitle}»`);
    setNewItemValue('');
    setNewRuleTypicalName('');
    setNewRuleIndustryCode('');
  };

  const handleSaveEditedItem = (oldValue: string) => {
    if (isReadOnly) return;
    const cleaned = normalizeDictionaryValue(editingValue);
    if (!cleaned) return;

    const cmpNew = normalizeDictionaryComparisonKey(cleaned);
    const cmpOld = normalizeDictionaryComparisonKey(oldValue);

    const duplicateOther = items.some(
      (entry) =>
        normalizeDictionaryComparisonKey(entry) === cmpNew &&
        normalizeDictionaryComparisonKey(entry) !== cmpOld
    );
    if (duplicateOther) {
      addToast({
        type: 'warning',
        title: 'Такое значение уже есть в справочнике',
      });
      return;
    }

    const nextList = deduplicateDictionaryList(
      items.map((entry) => (entry === oldValue ? cleaned : entry))
    );

    const next: CrmReferenceDictionaries = {
      ...referenceDictionaries,
      [selectedKey]: nextList,
    };

    if (selectedKey === 'opoFullNames') {
      next.opoAutoFillRules = next.opoAutoFillRules.map((rule) =>
        normalizeDictionaryComparisonKey(rule.fullName) === cmpOld
          ? { ...rule, fullName: cleaned }
          : rule
      );
    }

    updateReferenceDictionaries(next, 'Запись справочника обновлена');
    setEditingItem(null);
    setEditingValue('');
  };

  const handleDeleteItem = (targetValue: string) => {
    if (isReadOnly) return;
    const cmpTarget = normalizeDictionaryComparisonKey(targetValue);
    const next: CrmReferenceDictionaries = {
      ...referenceDictionaries,
      [selectedKey]: items.filter((item) => item !== targetValue),
    };
    if (selectedKey === 'opoFullNames') {
      next.opoAutoFillRules = next.opoAutoFillRules.filter(
        (r) => normalizeDictionaryComparisonKey(r.fullName) !== cmpTarget
      );
    }
    updateReferenceDictionaries(next, 'Запись удалена из справочника');
    if (editingItem === targetValue) {
      setEditingItem(null);
      setEditingValue('');
    }
  };

  const handleOpenRuleEditor = (fullName: string) => {
    const existing = findOpoAutoFillByFullName(referenceDictionaries, fullName);
    setEditingRuleForFullName(fullName);
    setRuleTypicalDraft(existing?.typicalName || '');
    setRuleIndustryCodeDraft(existing?.industryCode || '');
  };

  const handleSaveRuleEditor = (fullName: string) => {
    if (isReadOnly) return;
    const typical = normalizeDictionaryValue(ruleTypicalDraft);
    const code = normalizeDictionaryValue(ruleIndustryCodeDraft);
    const cmpKey = normalizeDictionaryComparisonKey(fullName);

    let nextRules = [...referenceDictionaries.opoAutoFillRules];
    if (!typical && !code) {
      nextRules = nextRules.filter(
        (r) => normalizeDictionaryComparisonKey(r.fullName) !== cmpKey
      );
    } else {
      const existing = nextRules.find(
        (r) => normalizeDictionaryComparisonKey(r.fullName) === cmpKey
      );
      if (existing) {
        nextRules = nextRules.map((r) =>
          r.id === existing.id
            ? { ...r, typicalName: typical, industryCode: code }
            : r
        );
      } else {
        nextRules.push({
          id: `opo-rule-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          fullName,
          typicalName: typical,
          industryCode: code,
        });
      }
    }

    const next: CrmReferenceDictionaries = {
      ...referenceDictionaries,
      opoTypicalNames: typical
        ? deduplicateDictionaryList([...referenceDictionaries.opoTypicalNames, typical])
        : referenceDictionaries.opoTypicalNames,
      opoSectionCodes: code
        ? deduplicateDictionaryList([...referenceDictionaries.opoSectionCodes, code])
        : referenceDictionaries.opoSectionCodes,
      opoAutoFillRules: nextRules,
    };

    updateReferenceDictionaries(
      next,
      `Автозаполнение для «${fullName}» сохранено`
    );
    setEditingRuleForFullName(null);
  };

  const handleRestoreDefaultsForSelected = () => {
    if (isReadOnly) return;
    const defaults = INITIAL_REFERENCE_DICTIONARIES[selectedKey];
    const merged = deduplicateDictionaryList([...items, ...defaults]);

    const next: CrmReferenceDictionaries = {
      ...referenceDictionaries,
      [selectedKey]: merged,
    };

    if (selectedKey === 'opoFullNames') {
      const existingRuleKeys = new Set(
        next.opoAutoFillRules.map((r) =>
          normalizeDictionaryComparisonKey(r.fullName)
        )
      );
      const missingRules = INITIAL_REFERENCE_DICTIONARIES.opoAutoFillRules.filter(
        (r) => !existingRuleKeys.has(normalizeDictionaryComparisonKey(r.fullName))
      );
      next.opoAutoFillRules = [...next.opoAutoFillRules, ...missingRules];
      next.opoTypicalNames = deduplicateDictionaryList([
        ...next.opoTypicalNames,
        ...INITIAL_REFERENCE_DICTIONARIES.opoTypicalNames,
      ]);
      next.opoSectionCodes = deduplicateDictionaryList([
        ...next.opoSectionCodes,
        ...INITIAL_REFERENCE_DICTIONARIES.opoSectionCodes,
      ]);
    }

    updateReferenceDictionaries(next, 'Типовые значения добавлены в справочник');
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#E8EFF3]/70 dark:bg-blue-950/30 border border-[#DFE6ED] dark:border-blue-800/50 rounded-lg px-4 py-3 flex items-start gap-2.5 text-xs text-[#15324B] dark:text-blue-200">
        <BookOpen className="w-4 h-4 text-[#0358A1] dark:text-blue-400 shrink-0 mt-0.5" />
        <div>
          <div className="font-semibold">
            Наполняемые справочники ЭПБ, ОПО и автозаполнение сведений (11 справочников)
          </div>
          <p className="text-[12px] text-[#345064] dark:text-blue-300/90 mt-0.5">
            Все справочники доступны при заполнении карточек экспертиз и сведений об ОПО. Если пользователь вводит значение, отличающееся от типового, система предложит сохранить его в соответствующий справочник. Для «Полное наименование ОПО» можно настроить автоматическую подстановку п. 1.2 и 1.3.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Navigation: 11 Dictionaries */}
        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl p-3 space-y-4">
          {groupedDictionaries.map((group) => (
            <div key={group.category} className="space-y-1">
              <div className="px-2 text-[10.5px] font-bold uppercase tracking-wider text-[#345064]/80 dark:text-slate-400">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.entries.map((entry) => {
                  const count = referenceDictionaries[entry.key].length;
                  const isActive = selectedKey === entry.key;
                  return (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => handleSelectDictionary(entry.key)}
                      className={`w-full px-2.5 py-2 rounded-lg text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1] ${
                        isActive
                          ? 'bg-[#E8EFF3] dark:bg-sky-950/60 text-[#0358A1] dark:text-sky-300 font-semibold border border-[#0358A1]/20 dark:border-sky-800/70'
                          : 'text-[#15324B] dark:text-slate-200 hover:bg-[#F5F7FA] dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <span className="truncate">{entry.shortTitle}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded-md text-[10.5px] font-mono tabular-nums shrink-0 ${
                          isActive
                            ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300'
                            : 'bg-[#F5F7FA] dark:bg-slate-800 text-[#345064] dark:text-slate-400'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Right Editor */}
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#DFE6ED] dark:border-slate-800 flex flex-wrap items-start justify-between gap-3 bg-[#F5F7FA]/60 dark:bg-slate-900/50">
            <div className="min-w-0">
              <h3 className="font-semibold text-[15px] text-[#15324B] dark:text-slate-100">
                {selectedMeta.title}
              </h3>
              <p className="text-xs text-[#345064] dark:text-slate-400 mt-0.5">
                {selectedMeta.description}
              </p>
            </div>
            {!isReadOnly &&
              INITIAL_REFERENCE_DICTIONARIES[selectedKey].length > 0 && (
                <PearlButton
                  type="button"
                  variant="secondary"
                  size="xs"
                  icon={<RotateCcw className="w-3.5 h-3.5" />}
                  onClick={handleRestoreDefaultsForSelected}
                  title="Добавить отсутствующие типовые значения без удаления ваших записей"
                >
                  Добавить типовые
                </PearlButton>
              )}
          </div>

          <div className="p-4 space-y-4">
            {/* Add new entry */}
            {!isReadOnly && (
              <form
                onSubmit={handleAddItem}
                className="p-3.5 rounded-xl bg-[#F5F7FA] dark:bg-slate-800/50 border border-[#DFE6ED] dark:border-slate-700/80 space-y-2.5"
              >
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newItemValue}
                    onChange={(e) => setNewItemValue(e.target.value)}
                    placeholder={selectedMeta.placeholder}
                    className={`${inputClass} bg-white dark:bg-slate-900 flex-1`}
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <PearlButton
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={!normalizeDictionaryValue(newItemValue)}
                      icon={<Plus className="w-3.5 h-3.5" />}
                    >
                      Добавить в справочник
                    </PearlButton>
                    <PearlButton
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setIsBulkAddOpen((prev) => !prev)}
                      title="Добавить сразу несколько значений списком"
                    >
                      {isBulkAddOpen ? 'Скрыть список' : 'Списком'}
                    </PearlButton>
                  </div>
                </div>

                {isBulkAddOpen && (
                  <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 space-y-2">
                    <label className="block text-[11px] font-medium text-[#345064] dark:text-slate-300">
                      Введите значения (каждое с новой строки) — дубликаты будут пропущены автоматически:
                    </label>
                    <textarea
                      rows={4}
                      value={bulkText}
                      onChange={(e) => setBulkText(e.target.value)}
                      placeholder={'Значение 1\nЗначение 2\nЗначение 3'}
                      className="w-full px-3 py-2 text-xs rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA] dark:bg-slate-800 text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
                    />
                    <div className="flex justify-end gap-2">
                      <PearlButton
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => {
                          setIsBulkAddOpen(false);
                          setBulkText('');
                        }}
                      >
                        Отмена
                      </PearlButton>
                      <PearlButton
                        type="button"
                        variant="primary"
                        size="xs"
                        disabled={parseBulkDictionaryEntries(bulkText).length === 0}
                        onClick={handleBulkAdd}
                      >
                        Добавить строки ({parseBulkDictionaryEntries(bulkText).length})
                      </PearlButton>
                    </div>
                  </div>
                )}

                {selectedKey === 'opoFullNames' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <div>
                      <label className="block text-[10.5px] font-medium text-[#345064] dark:text-slate-400 mb-1">
                        Автозаполнение п. 1.2 (Типовое наименование, необязательно)
                      </label>
                      <input
                        type="text"
                        list="opo-typical-names-datalist"
                        value={newRuleTypicalName}
                        onChange={(e) => setNewRuleTypicalName(e.target.value)}
                        placeholder="Например: Сеть газопотребления (...)"
                        className={`${inputClass} bg-white dark:bg-slate-900`}
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-medium text-[#345064] dark:text-slate-400 mb-1">
                        Автозаполнение п. 1.3 (Код раздела, необязательно)
                      </label>
                      <input
                        type="text"
                        list="opo-section-codes-datalist"
                        value={newRuleIndustryCode}
                        onChange={(e) => setNewRuleIndustryCode(e.target.value)}
                        placeholder="Например: XI. Опасные производственные объекты..."
                        className={`${inputClass} bg-white dark:bg-slate-900`}
                      />
                    </div>
                  </div>
                )}
              </form>
            )}

            <datalist id="opo-typical-names-datalist">
              {referenceDictionaries.opoTypicalNames.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
            <datalist id="opo-section-codes-datalist">
              {referenceDictionaries.opoSectionCodes.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>

            {/* Search bar */}
            <div className="flex items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Поиск по записям справочника..."
                  className={`${inputClass} pl-8`}
                />
              </div>
              <span className="text-xs text-[#345064] dark:text-slate-400 tabular-nums shrink-0">
                Записей: <strong>{filteredItems.length}</strong>
                {searchQuery.trim() ? ` из ${items.length}` : ''}
              </span>
            </div>

            {/* Items list */}
            {filteredItems.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-[#DFE6ED] dark:border-slate-700 text-xs text-[#345064] dark:text-slate-400">
                {items.length === 0
                  ? 'Справочник пока пуст. Добавьте первое значение выше или сохраните его прямо из формы экспертизы / ОПО.'
                  : 'По вашему запросу ничего не найдено.'}
              </div>
            ) : (
              <div className="divide-y divide-[#DFE6ED] dark:divide-slate-800 border border-[#DFE6ED] dark:border-slate-800 rounded-xl overflow-hidden">
                {filteredItems.map((item, idx) => {
                  const isEditingThis = editingItem === item;
                  const linkedRule =
                    selectedKey === 'opoFullNames'
                      ? findOpoAutoFillByFullName(referenceDictionaries, item)
                      : undefined;
                  const isEditingRule = editingRuleForFullName === item;

                  return (
                    <div
                      key={item}
                      className="p-3 bg-white dark:bg-slate-900 hover:bg-[#F5F7FA]/60 dark:hover:bg-slate-800/30 transition-colors space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <span className="mt-0.5 w-6 h-5 rounded bg-[#E8EFF3] dark:bg-slate-800 text-[#345064] dark:text-slate-400 text-[10.5px] font-mono inline-flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          {isEditingThis ? (
                            <div className="flex-1 flex items-center gap-2">
                              <input
                                type="text"
                                value={editingValue}
                                onChange={(e) => setEditingValue(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveEditedItem(item);
                                  } else if (e.key === 'Escape') {
                                    setEditingItem(null);
                                  }
                                }}
                                autoFocus
                                className={`${inputClass} bg-white dark:bg-slate-800 flex-1`}
                              />
                              <button
                                type="button"
                                onClick={() => handleSaveEditedItem(item)}
                                className="pearl-btn pearl-btn-primary h-8 px-2.5 rounded-lg text-xs"
                                title="Сохранить"
                              >
                                <Check className="w-3.5 h-3.5 relative z-10" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingItem(null)}
                                className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg"
                                title="Отмена"
                              >
                                <X className="w-3.5 h-3.5 relative z-10" />
                              </button>
                            </div>
                          ) : (
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-medium text-[#15324B] dark:text-slate-100 break-words leading-relaxed">
                                {item}
                              </div>
                              {selectedKey === 'opoFullNames' && linkedRule && (
                                <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px]">
                                  {linkedRule.typicalName && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-sky-950/50 border border-blue-200/70 dark:border-sky-800/70 text-[#0358A1] dark:text-sky-300">
                                      <Sparkles className="w-3 h-3 shrink-0" />
                                      <span>1.2: {linkedRule.typicalName}</span>
                                    </span>
                                  )}
                                  {linkedRule.industryCode && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-300 font-mono">
                                      <span>1.3: {linkedRule.industryCode}</span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {!isReadOnly && !isEditingThis && (
                          <div className="flex items-center gap-1 shrink-0">
                            {selectedKey === 'opoFullNames' && (
                              <button
                                type="button"
                                onClick={() =>
                                  isEditingRule
                                    ? setEditingRuleForFullName(null)
                                    : handleOpenRuleEditor(item)
                                }
                                className={`h-7 px-2 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1] ${
                                  linkedRule
                                    ? 'border-[#0358A1]/30 bg-[#E8EFF3]/70 dark:bg-sky-950/40 text-[#0358A1] dark:text-sky-300'
                                    : 'border-[#DFE6ED] dark:border-slate-700 text-[#345064] dark:text-slate-300 hover:bg-[#F5F7FA] dark:hover:bg-slate-800'
                                }`}
                                title="Настроить автозаполнение п. 1.2 и 1.3"
                              >
                                <Link2 className="w-3 h-3" />
                                <span>Связь 1.2–1.3</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingItem(item);
                                setEditingValue(item);
                              }}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-[#345064] dark:text-slate-400 hover:text-[#0358A1] hover:bg-[#E8EFF3]/70 dark:hover:bg-slate-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]"
                              title="Редактировать"
                              aria-label={`Редактировать ${item}`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item)}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0358A1]"
                              title="Удалить"
                              aria-label={`Удалить ${item}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {selectedKey === 'opoFullNames' && isEditingRule && !isReadOnly && (
                        <div className="ml-8 p-3 rounded-lg bg-[#F5F7FA] dark:bg-slate-800/70 border border-[#DFE6ED] dark:border-slate-700 space-y-2.5">
                          <div className="text-[11px] font-semibold text-[#15324B] dark:text-slate-200">
                            Автоподстановка при выборе «{item}» в п. 1.1:
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[10.5px] font-medium text-[#345064] dark:text-slate-400 mb-1">
                                1.2. Типовое наименование (ПП РФ № 1363)
                              </label>
                              <input
                                type="text"
                                list="opo-typical-names-datalist"
                                value={ruleTypicalDraft}
                                onChange={(e) => setRuleTypicalDraft(e.target.value)}
                                placeholder="Например: Сеть газопотребления (...)"
                                className={`${inputClass} bg-white dark:bg-slate-900`}
                              />
                            </div>
                            <div>
                              <label className="block text-[10.5px] font-medium text-[#345064] dark:text-slate-400 mb-1">
                                1.3. Цифровое обозначение раздела
                              </label>
                              <input
                                type="text"
                                list="opo-section-codes-datalist"
                                value={ruleIndustryCodeDraft}
                                onChange={(e) =>
                                  setRuleIndustryCodeDraft(e.target.value)
                                }
                                placeholder="Например: XI. Опасные производственные объекты..."
                                className={`${inputClass} bg-white dark:bg-slate-900`}
                              />
                            </div>
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <PearlButton
                              type="button"
                              variant="secondary"
                              size="xs"
                              onClick={() => setEditingRuleForFullName(null)}
                            >
                              Отмена
                            </PearlButton>
                            <PearlButton
                              type="button"
                              variant="primary"
                              size="xs"
                              onClick={() => handleSaveRuleEditor(item)}
                            >
                              Сохранить связку
                            </PearlButton>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
