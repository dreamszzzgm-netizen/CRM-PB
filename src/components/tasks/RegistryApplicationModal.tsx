import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useApp } from '../../context/AppContext';
import { Expertise, ExpertiseParticipant, HazardObject, Organization, Task } from '../../types';
import { logAudit } from '../../lib/storage';
import {
  REGISTRY_APPLICATION_FIELDS,
  buildRegistryApplicationTemplate,
  buildRegistryApplicationValues,
  buildRegistryExpertisePayload,
  getMissingRegistryApplicationFields,
  registryApplicationFileName,
  upsertPrimaryOpoLink,
  type RegistryApplicationValues,
} from '../../lib/registry-application';
import { generateDocxBlob, triggerBlobDownload } from '../../lib/docx-engine';
import {
  getExpertiseDictionaryKeyByType,
  getExpertiseNameSuggestions,
} from '../../lib/reference-dictionaries';
import { DictionaryComboInput } from '../common/DictionaryComboInput';
import { PearlButton } from '../ui/pearl-button';
import { AlertCircle, Check, Download, FileText, X } from 'lucide-react';

interface Props {
  task?: Task;
  expertise?: Expertise;
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (opoId?: string) => void;
  zIndexClass?: string;
}

interface Draft {
  org: Partial<Organization>;
  exp: Partial<Expertise>;
  opo: Partial<HazardObject>;
  participants: ExpertiseParticipant[];
  opoId: string;
}

const NEW_OPO = '__new__';

const isoDate = (value?: string) => (value ? value.split('T')[0] : '');

export const RegistryApplicationModal: React.FC<Props> = ({
  task,
  expertise: expertiseProp,
  isOpen,
  onClose,
  onSaved,
  zIndexClass = 'z-[60]',
}) => {
  const {
    tasks,
    organizations,
    expertises,
    hazardObjects,
    nomenclatureItems,
    currentUser,
    expertOrgProfile,
    createOrUpdateOrg,
    createOrUpdateOpo,
    createOrUpdateExp,
    createOrUpdateTask,
    referenceDictionaries,
    addReferenceDictionaryItem,
    addToast,
  } = useApp();
  const isReadOnly = currentUser.role === 'viewer';

  const effectiveExpertise = useMemo(
    () =>
      expertiseProp
        ? expertises.find((e) => e.id === expertiseProp.id) || expertiseProp
        : task?.expertiseId
        ? expertises.find((e) => e.id === task.expertiseId)
        : undefined,
    [expertiseProp, expertises, task?.expertiseId]
  );

  const effectiveTask = useMemo(
    () =>
      task ||
      (effectiveExpertise
        ? tasks.find((t) => t.expertiseId === effectiveExpertise.id)
        : undefined),
    [task, effectiveExpertise, tasks]
  );

  const organizationId =
    effectiveTask?.organizationId || effectiveExpertise?.organizationId || '';
  const organization = organizations.find((o) => o.id === organizationId);
  const expertise = effectiveExpertise;
  const orgOpos = hazardObjects.filter((o) => o.organizationId === organizationId);
  const nomenclatureId =
    effectiveTask?.nomenclatureId || effectiveExpertise?.nomenclatureId;
  const nomenclature = nomenclatureItems.find((n) => n.id === nomenclatureId);

  const [draft, setDraft] = useState<Draft>({
    org: {},
    exp: {},
    opo: {},
    participants: [],
    opoId: '',
  });
  const [checked, setChecked] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<RegistryApplicationValues | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const opoId =
      effectiveTask?.opoLinks?.[0]?.opoId ||
      expertise?.hazardObjectId ||
      orgOpos[0]?.id ||
      NEW_OPO;
    setDraft({
      org: {
        name: organization?.name || '',
        shortName: organization?.shortName || '',
        inn: organization?.inn || '',
        director: organization?.director || '',
        phone: organization?.phone || '',
        responsiblePhone: organization?.responsiblePhone || '',
        email: organization?.email || '',
        additionalEmail: organization?.additionalEmail || '',
        legalAddress: organization?.legalAddress || organization?.address || '',
      },
      exp: {
        name: expertise?.name || effectiveTask?.title || '',
        conclusionNumber:
          expertise?.conclusionNumber || effectiveTask?.expertiseNumber || '',
        date:
          isoDate(expertise?.date || effectiveTask?.expertiseDate) ||
          isoDate(new Date().toISOString()),
        endDate: isoDate(expertise?.endDate) || '',
        verdict: expertise?.verdict || '',
        expertiseObject: expertise?.expertiseObject || '',
        objectPurpose: expertise?.objectPurpose || '',
        expertOrgInn: expertise?.expertOrgInn || expertOrgProfile.inn || '',
        regionalOffice: expertise?.regionalOffice || '',
        attachedDocuments:
          expertise?.attachedDocuments ||
          (effectiveTask?.attachments?.length
            ? effectiveTask.attachments.map((a) => a.name).join('; ')
            : '') ||
          expertise?.fileName ||
          '',
      },
      opo: (() => {
        const opo = hazardObjects.find((o) => o.id === opoId);
        return {
          name: opo?.name || effectiveTask?.opoLinks?.[0]?.opoName || '',
          regNumber: opo?.regNumber || '',
          factoryNumber: opo?.factoryNumber || '',
        };
      })(),
      participants: expertise?.participants?.length
        ? expertise.participants
        : [
            {
              id: `part-${Date.now()}`,
              fullName: currentUser.fullName || 'Эксперт',
              role: 'Эксперт',
            },
          ],
      opoId: opoId || NEW_OPO,
    });
    setChecked(false);
    setSavedSnapshot(null);
  }, [isOpen, effectiveTask?.id, expertise?.id]);

  const mergedExpertise = useMemo(
    () =>
      buildRegistryExpertisePayload({
        task: effectiveTask || { organizationId },
        expertise,
        draft: draft.exp,
        participants: draft.participants,
        expertName: currentUser.fullName,
      }),
    [effectiveTask, organizationId, expertise, draft.exp, draft.participants, currentUser.fullName]
  );

  const mergedOrganization = useMemo(
    () => (organization ? { ...organization, ...draft.org } : undefined),
    [organization, draft.org]
  );

  const mergedOpo = useMemo(() => {
    const base = hazardObjects.find((o) => o.id === draft.opoId);
    return {
      id: base?.id,
      organizationId,
      name: draft.opo.name || '',
      regNumber: draft.opo.regNumber || '',
      factoryNumber: draft.opo.factoryNumber || '',
      hazardClass: base?.hazardClass || 'III',
    } as Partial<import('../../types').HazardObject> & { organizationId: string; name: string };
  }, [draft.opoId, draft.opo, hazardObjects, organizationId]);

  const values = useMemo(
    () =>
      buildRegistryApplicationValues({
        task: effectiveTask,
        expertise: mergedExpertise,
        organization: mergedOrganization,
        opo: draft.opoId === NEW_OPO && !draft.opo.name ? undefined : (mergedOpo as any),
        participants: draft.participants,
        nomenclature,
      }),
    [effectiveTask, mergedExpertise, mergedOrganization, mergedOpo, draft.opoId, draft.opo.name, draft.participants, nomenclature]
  );

  const missing = useMemo(() => getMissingRegistryApplicationFields(values), [values]);
  const missingKeys = useMemo(() => new Set(missing.map((f) => f.key)), [missing]);

  if (!isOpen) return null;

  const invalidateSnapshot = () => setSavedSnapshot(null);

  const setOrgField = (key: keyof Organization, value: string) => {
    invalidateSnapshot();
    setDraft((d) => ({ ...d, org: { ...d.org, [key]: value } }));
  };

  const setExpField = (key: keyof Expertise, value: string) => {
    invalidateSnapshot();
    setDraft((d) => ({ ...d, exp: { ...d.exp, [key]: value } }));
  };

  const setOpoField = (key: keyof HazardObject, value: string) => {
    invalidateSnapshot();
    setDraft((d) => ({ ...d, opo: { ...d.opo, [key]: value } }));
  };

  const setParticipantField = (index: number, key: 'certificateType' | 'certificateNumber', value: string) => {
    invalidateSnapshot();
    setDraft((d) => ({
      ...d,
      participants: d.participants.map((p, i) => (i === index ? { ...p, [key]: value } : p)),
    }));
  };

  const handleCreateExpertise = () => {
    if (isReadOnly || !effectiveTask) return;
    const created = createOrUpdateExp(mergedExpertise);
    const linked = createOrUpdateTask({ ...effectiveTask, expertiseId: created.id });
    if (!linked) {
      addToast({ type: 'error', title: 'Не удалось привязать экспертизу', message: 'Проверьте данные задачи' });
      return;
    }

    setDraft((d) => ({
      ...d,
      exp: {
        ...d.exp,
        name: d.exp.name || created.name,
        conclusionNumber: d.exp.conclusionNumber || created.conclusionNumber || '',
        date: d.exp.date || created.date,
        endDate: d.exp.endDate || created.endDate,
      },
      participants: created.participants || d.participants,
    }));
    invalidateSnapshot();
    logAudit({
      userId: currentUser.id,
      username: currentUser.username,
      action: 'linked_expertise_to_task',
      entityType: 'task',
      entityId: effectiveTask.id,
      details: `К задаче «${effectiveTask.title}» привязана карточка экспертизы «${created.name}»`,
    });
    addToast({ type: 'success', title: 'Карточка экспертизы создана', message: created.name });
  };

  const handleSave = () => {
    if (isReadOnly) {
      setChecked(true);
      setSavedSnapshot(values);
      addToast({
        type: missing.length ? 'info' : 'success',
        title: 'Проверка выполнена',
        message: missing.length
          ? `Осталось заполнить полей: ${missing.length}`
          : 'Все поля заявления заполнены',
      });
      return;
    }

    if (!mergedOrganization) {
      addToast({
        type: 'error',
        title: 'Нет организации',
        message: effectiveTask
          ? 'Задача должна быть привязана к организации'
          : 'Экспертиза должна быть привязана к организации',
      });
      return;
    }

    let linkFailed = false;
    let linkedOpoId: string | undefined;
    const taskPatch: Partial<Task> = {};

    createOrUpdateOrg(mergedOrganization);

    if (draft.opo.name || draft.opo.regNumber || draft.opo.factoryNumber) {
      const savedOpo = createOrUpdateOpo(mergedOpo as any);
      linkedOpoId = savedOpo.id;
      if (effectiveTask) {
        const existingLinks = effectiveTask.opoLinks || [];
        const desiredLinks = upsertPrimaryOpoLink(existingLinks, effectiveTask.id, savedOpo.id);
        const alreadyPrimary =
          existingLinks[0]?.opoId === savedOpo.id &&
          existingLinks.filter((link) => link.opoId === savedOpo.id).length === 1;
        if (!alreadyPrimary) taskPatch.opoLinks = desiredLinks;
      }
    }

    const expertiseToSave =
      linkedOpoId && !mergedExpertise.hazardObjectId
        ? { ...mergedExpertise, hazardObjectId: linkedOpoId }
        : mergedExpertise;
    const savedExpertise = createOrUpdateExp(expertiseToSave);
    if (effectiveTask && !effectiveTask.expertiseId) {
      taskPatch.expertiseId = savedExpertise.id;
    }

    if (effectiveTask && Object.keys(taskPatch).length > 0) {
      const linked = createOrUpdateTask({ ...effectiveTask, ...taskPatch });
      if (!linked) linkFailed = true;
    }

    logAudit({
      userId: currentUser.id,
      username: currentUser.username,
      action: 'updated_registry_application',
      entityType: effectiveTask ? 'task' : 'expertise',
      entityId: effectiveTask ? effectiveTask.id : savedExpertise.id,
      details: `Обновлены данные заявления для реестра экспертиз; незаполненных полей: ${missing.length}${linkFailed ? '; связь с задачей не сохранена' : ''}`,
    });
    setChecked(true);

    if (linkFailed) {
      addToast({ type: 'error', title: 'Связь с задачей не сохранена', message: 'Проверьте статус и данные задачи' });
      return;
    }

    setSavedSnapshot(values);
    onSaved?.(linkedOpoId);
    addToast({
      type: missing.length ? 'info' : 'success',
      title: 'Данные сохранены',
      message: missing.length ? `Осталось заполнить полей: ${missing.length}` : 'Все поля заявления заполнены',
    });
  };

  const handleDownload = async () => {
    if (missing.length > 0 || !savedSnapshot) return;
    setGenerating(true);
    try {
      const blob = await generateDocxBlob(buildRegistryApplicationTemplate(), savedSnapshot);
      const fileName = registryApplicationFileName(savedSnapshot.conclusionRegNumber);
      triggerBlobDownload(blob, fileName);
      logAudit({
        userId: currentUser.id,
        username: currentUser.username,
        action: 'generated_registry_application',
        entityType: effectiveTask ? 'task' : 'expertise',
        entityId: effectiveTask
          ? effectiveTask.id
          : effectiveExpertise?.id || savedSnapshot.conclusionRegNumber,
        details: `Сформировано и скачано заявление для внесения в реестр: ${fileName}`,
      });
      addToast({ type: 'success', title: 'Заявление скачано', message: fileName });
    } catch (error) {
      addToast({ type: 'error', title: 'Не удалось сформировать заявление', message: String(error) });
    } finally {
      setGenerating(false);
    }
  };

  const inputClass = (key: string) =>
    `w-full h-8 px-2.5 rounded border bg-white dark:bg-slate-800 text-[12px] text-[#15324B] dark:text-slate-100 outline-none focus:ring-2 focus:ring-[#0358A1]/20 ${
      checked && missingKeys.has(key as any)
        ? 'border-rose-400 bg-rose-50/50'
        : 'border-[#DFE6ED] dark:border-slate-600'
    }`;

  const field = (key: any, label: string, value: string, onChange: (v: string) => void, type = 'text') => (
    <label className="block">
      <span className="mb-1 flex items-center gap-1 text-[11px] font-medium text-[#345064] dark:text-slate-400">
        {label}
        {checked && missingKeys.has(key) && <AlertCircle className="w-3 h-3 text-rose-500" />}
      </span>
      <input
        type={type}
        disabled={isReadOnly}
        className={inputClass(key)}
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );

  return createPortal(
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center bg-slate-950/40 p-4`}
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#DFE6ED] px-5 py-3.5 dark:border-slate-700">
          <div>
            <h2 className="text-[15px] font-semibold text-[#15324B] dark:text-slate-100">
              Заявление для внесения в реестр экспертиз
            </h2>
            <p className="text-[11px] text-[#345064] dark:text-slate-400">
              {effectiveTask
                ? `Задача: ${effectiveTask.title}`
                : `Экспертиза: ${effectiveExpertise?.name || draft.exp.name || '—'}`}
            </p>
          </div>
          <button onClick={onClose} className="rounded p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label="Закрыть">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          {!expertise && effectiveTask && (
            <div className="mb-4 flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/30">
              <span className="text-[12px] text-amber-800 dark:text-amber-200">
                К задаче не привязана карточка экспертизы. При сохранении введённые данные будут записаны в новую карточку и привязаны к задаче.
              </span>
              <PearlButton variant="amber" size="sm" onClick={handleCreateExpertise}>
                Создать карточку экспертизы
              </PearlButton>
            </div>
          )}

          {checked && missing.length > 0 && (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 dark:border-rose-900 dark:bg-rose-950/30">
              <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-3.5 h-3.5" /> Незаполненные поля: {missing.length}
              </div>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[11px] text-rose-700 dark:text-rose-300">
                {missing.map((f) => (
                  <li key={f.key}>
                    {f.section}: {f.label}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-5">
            <section>
              <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-[#0358A1] dark:text-sky-400">
                3. Сведения об организации и руководителе
              </h3>
              <div className="grid grid-cols-2 gap-3">
                {field('orgFullName', 'Полное наименование', draft.org.name || '', (v) => setOrgField('name', v))}
                {field('orgShortName', 'Сокращённое наименование', draft.org.shortName || '', (v) => setOrgField('shortName', v))}
                {field('orgInn', 'ИНН', draft.org.inn || '', (v) => setOrgField('inn', v))}
                {field('orgDirector', 'ФИО руководителя', draft.org.director || '', (v) => setOrgField('director', v))}
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-[#0358A1] dark:text-sky-400">
                4–5. Контакты и юридический адрес
              </h3>
              <div className="grid grid-cols-2 gap-3">
                {field('orgPhone', 'Номер телефона', draft.org.phone || '', (v) => setOrgField('phone', v))}
                {field('responsiblePhone', 'Номер ответственного сотрудника', draft.org.responsiblePhone || '', (v) => setOrgField('responsiblePhone', v))}
                {field('orgEmail', 'Электронная почта', draft.org.email || '', (v) => setOrgField('email', v), 'email')}
                {field('additionalEmail', 'Дополнительная почта', draft.org.additionalEmail || '', (v) => setOrgField('additionalEmail', v), 'email')}
                <div className="col-span-2">
                  {field('orgLegalAddress', 'Юридический адрес', draft.org.legalAddress || '', (v) => setOrgField('legalAddress', v))}
                </div>
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-[#0358A1] dark:text-sky-400">
                6–7. Экспертная организация и эксперты
              </h3>
              <div className="grid grid-cols-2 gap-3">
                {field('expertOrgInn', 'ИНН экспертной организации', draft.exp.expertOrgInn || '', (v) => setExpField('expertOrgInn', v))}
                {field('expertCertificateType', 'Тип номера', draft.participants[0]?.certificateType || '', (v) => setParticipantField(0, 'certificateType', v))}
                {field('expertCertificateNumber', 'Номер квалификационного удостоверения', draft.participants[0]?.certificateNumber || '', (v) => setParticipantField(0, 'certificateNumber', v))}
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-[#0358A1] dark:text-sky-400">
                8–9. Заключение и объект экспертизы
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <label className="col-span-2 block">
                  <span className="mb-1 block text-[11px] font-medium text-[#345064] dark:text-slate-400">ОПО</span>
                  <select
                    disabled={isReadOnly}
                    className={inputClass('opoRegNumber')}
                    value={draft.opoId}
                    onChange={(e) => {
                      const id = e.target.value;
                      const opo = hazardObjects.find((o) => o.id === id);
                      invalidateSnapshot();
                      setDraft((d) => ({
                        ...d,
                        opoId: id,
                        opo: {
                          name: opo?.name || '',
                          regNumber: opo?.regNumber || '',
                          factoryNumber: opo?.factoryNumber || '',
                        },
                      }));
                    }}
                  >
                    <option value={NEW_OPO}>Новое ОПО</option>
                    {orgOpos.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name} ({o.regNumber})
                      </option>
                    ))}
                  </select>
                </label>
                {field('objectName', 'Наименование объекта', draft.opo.name || '', (v) => setOpoField('name', v))}
                {field('opoRegNumber', 'Регистрационный номер ОПО', draft.opo.regNumber || '', (v) => setOpoField('regNumber', v))}
                {field('factoryNumber', 'Заводской номер', draft.opo.factoryNumber || '', (v) => setOpoField('factoryNumber', v))}
                <div className="col-span-2">
                  <div className="block">
                    <span className="mb-1 flex items-center gap-1 text-[11px] font-medium text-[#345064] dark:text-slate-400">
                      Наименование заключения экспертизы
                      {checked && missingKeys.has('conclusionName') && (
                        <AlertCircle className="w-3 h-3 text-rose-500" />
                      )}
                    </span>
                    <DictionaryComboInput
                      readOnly={isReadOnly}
                      value={draft.exp.name || ''}
                      onChange={(v) => setExpField('name', v)}
                      options={getExpertiseNameSuggestions(
                        referenceDictionaries,
                        expertise?.type || ''
                      )}
                      dictionaryLabel={
                        expertise?.type ? `ЭПБ (${expertise.type})` : 'справочник ЭПБ'
                      }
                      onSaveToDictionary={
                        expertise?.type && getExpertiseDictionaryKeyByType(expertise.type)
                          ? (val) =>
                              addReferenceDictionaryItem(
                                getExpertiseDictionaryKeyByType(expertise.type)!,
                                val
                              )
                          : undefined
                      }
                      savePromptText={
                        expertise?.type
                          ? `Сохранить в справочник ${expertise.type}`
                          : undefined
                      }
                      className={inputClass('conclusionName')}
                    />
                  </div>
                </div>
                {field('expertiseObject', 'Объект экспертизы', draft.exp.expertiseObject || '', (v) => setExpField('expertiseObject', v))}
                <div className="block">
                  <span className="mb-1 flex items-center gap-1 text-[11px] font-medium text-[#345064] dark:text-slate-400">
                    Назначение объекта
                    {checked && missingKeys.has('objectPurpose') && (
                      <AlertCircle className="w-3 h-3 text-rose-500" />
                    )}
                  </span>
                  <DictionaryComboInput
                    readOnly={isReadOnly}
                    value={draft.exp.objectPurpose || ''}
                    onChange={(v) => setExpField('objectPurpose', v)}
                    options={referenceDictionaries.expertisePurposes}
                    dictionaryLabel="Назначение объекта"
                    onSaveToDictionary={(val) =>
                      addReferenceDictionaryItem('expertisePurposes', val)
                    }
                    className={inputClass('objectPurpose')}
                  />
                </div>
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-[#0358A1] dark:text-sky-400">
                10–12. Выводы, отделение и документы
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  {field('expertiseConclusion', 'Выводы из заключения', draft.exp.verdict || '', (v) => setExpField('verdict', v))}
                </div>
                {field('conclusionRegNumber', 'Регистрационный номер заключения', draft.exp.conclusionNumber || '', (v) => setExpField('conclusionNumber', v))}
                {field('signDate', 'Дата подписания', draft.exp.date || '', (v) => setExpField('date', v), 'date')}
                {field('safeOperationTerm', 'Срок безопасной эксплуатации', draft.exp.endDate || '', (v) => setExpField('endDate', v), 'date')}
                {field('regionalOffice', 'Региональное отделение', draft.exp.regionalOffice || '', (v) => setExpField('regionalOffice', v))}
                <div className="col-span-2">
                  {field('attachedDocuments', 'Наименование файлов документов', draft.exp.attachedDocuments || '', (v) => setExpField('attachedDocuments', v))}
                </div>
              </div>
            </section>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-[#DFE6ED] px-5 py-3 dark:border-slate-700">
          <span className="flex items-center gap-1.5 text-[11px] text-[#345064] dark:text-slate-400">
            {missing.length === 0 ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" /> Все поля заполнены
              </>
            ) : (
              `Незаполнено полей: ${missing.length} из ${REGISTRY_APPLICATION_FIELDS.length}`
            )}
          </span>
          <div className="flex gap-2">
            <PearlButton variant="secondary" size="sm" onClick={onClose}>
              Закрыть
            </PearlButton>
            <PearlButton variant="secondary" size="sm" onClick={handleSave} icon={<Check className="w-3.5 h-3.5" />}>
              {isReadOnly ? 'Проверить поля' : 'Сохранить и проверить'}
            </PearlButton>
            <PearlButton
              variant="primary"
              size="sm"
              onClick={handleDownload}
              disabled={missing.length > 0 || !savedSnapshot || generating}
              icon={<Download className="w-3.5 h-3.5" />}
            >
              {generating ? 'Формирование…' : 'Скачать заявление'}
            </PearlButton>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
