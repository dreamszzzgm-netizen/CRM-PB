import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  ShieldCheck,
  FileCheck2,
  Users,
  Save,
  Plus,
  Search,
  Edit3,
  Trash2,
  X,
  Phone,
  Mail,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  EXPERT_ORG_EMPLOYEE_CATEGORY_LABELS,
  type ExpertiseType,
  type ExpertOrgEmployee,
  type ExpertOrgEmployeeCategory,
  type ExpertOrgProfile,
} from '../../types';
import {
  EPB_LICENSE_WORK_TYPES,
  NDT_METHOD_OPTIONS,
  filterExpertOrgEmployees,
  formatRuDate,
  getAccreditationExpiryInfo,
  type AccreditationExpiryState,
} from '../../lib/expert-organization';
import { PearlButton } from '../ui/pearl-button';
import { TableScrollArea } from '../ui/table-scroll-area';

type SubTabId = 'profile' | 'license' | 'ndt_lab' | 'employees';

interface EmployeeDraft {
  id?: string;
  fullName: string;
  position: string;
  category: ExpertOrgEmployeeCategory;
  attestationNumber: string;
  attestationArea: string;
  expertCategory: string;
  attestationIssuedAt: string;
  attestationValidUntil: string;
  ndtMethods: string[];
  phone: string;
  email: string;
  isActive: boolean;
  notes: string;
}

const EMPTY_EMPLOYEE_DRAFT: EmployeeDraft = {
  fullName: '',
  position: '',
  category: 'expert_epb',
  attestationNumber: '',
  attestationArea: '',
  expertCategory: '',
  attestationIssuedAt: '',
  attestationValidUntil: '',
  ndtMethods: [],
  phone: '',
  email: '',
  isActive: true,
  notes: '',
};

const EXPIRY_BADGE_STYLES: Record<AccreditationExpiryState, string> = {
  unlimited:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/70',
  valid:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/70',
  expiring:
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/70',
  expired:
    'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800/70',
  unconfigured:
    'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

const inputClass =
  'w-full h-9 px-3 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0358A1] disabled:opacity-60 transition-colors';

const textareaClass =
  'w-full px-3 py-2 bg-[#F5F7FA] dark:bg-slate-800 border border-[#DFE6ED] dark:border-slate-700 rounded-md text-xs text-[#15324B] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0358A1] disabled:opacity-60 transition-colors';

const labelClass =
  'block text-xs font-semibold text-[#345064] dark:text-slate-300 mb-1';

export const ExpertOrganizationManager: React.FC = () => {
  const {
    currentUser,
    expertOrgProfile,
    expertOrgEmployees,
    updateExpertOrgProfile,
    createOrUpdateExpertOrgEmployee,
    deleteExpertOrgEmployee,
    addToast,
  } = useApp();

  const isReadOnly = currentUser.role === 'viewer';

  const [subTab, setSubTab] = useState<SubTabId>('profile');
  const [draft, setDraft] = useState<ExpertOrgProfile>(() => expertOrgProfile);

  // Employees UI state
  const [empSearch, setEmpSearch] = useState('');
  const [empCategoryFilter, setEmpCategoryFilter] = useState<
    'all' | ExpertOrgEmployeeCategory
  >('all');
  const [empOnlyActive, setEmpOnlyActive] = useState(false);
  const [isEmployeeFormOpen, setIsEmployeeFormOpen] = useState(false);
  const [employeeDraft, setEmployeeDraft] = useState<EmployeeDraft>(
    EMPTY_EMPLOYEE_DRAFT
  );

  useEffect(() => {
    setDraft(expertOrgProfile);
  }, [expertOrgProfile]);

  const updateField = <K extends keyof ExpertOrgProfile>(
    key: K,
    value: ExpertOrgProfile[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const toggleWorkType = (code: ExpertiseType) => {
    if (isReadOnly) return;
    setDraft((prev) => {
      const current = prev.licenseWorkTypes || [];
      const exists = current.includes(code);
      return {
        ...prev,
        licenseWorkTypes: exists
          ? current.filter((item) => item !== code)
          : [...current, code],
      };
    });
  };

  const toggleLnkMethod = (code: string) => {
    if (isReadOnly) return;
    setDraft((prev) => {
      const current = prev.lnkMethods || [];
      const exists = current.includes(code);
      return {
        ...prev,
        lnkMethods: exists
          ? current.filter((item) => item !== code)
          : [...current, code],
      };
    });
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    updateExpertOrgProfile(
      {
        fullName: draft.fullName.trim(),
        shortName: draft.shortName.trim(),
        inn: draft.inn.trim(),
        kpp: draft.kpp.trim(),
        ogrn: (draft.ogrn || '').trim(),
        phone: draft.phone.trim(),
        email: draft.email.trim(),
        city: draft.city.trim(),
        legalAddress: draft.legalAddress.trim(),
        postalAddress: draft.postalAddress.trim(),
        directorName: draft.directorName.trim(),
        directorPosition:
          draft.directorPosition.trim() || 'Генеральный директор',
      },
      'Реквизиты экспертной организации сохранены'
    );
  };

  const handleSaveLicense = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    const isUnlimited = draft.licenseIsUnlimited ?? true;
    updateExpertOrgProfile(
      {
        licenseNumber: draft.licenseNumber.trim(),
        licenseTempNumber: draft.licenseTempNumber.trim(),
        licenseDate: draft.licenseDate.trim(),
        licenseIsUnlimited: isUnlimited,
        licenseValidUntil: isUnlimited
          ? ''
          : (draft.licenseValidUntil || '').trim(),
        licenseTerm: isUnlimited
          ? 'бессрочно'
          : draft.licenseValidUntil?.trim()
          ? `до ${formatRuDate(draft.licenseValidUntil)}`
          : draft.licenseTerm.trim(),
        licenseAuthority: (draft.licenseAuthority || '').trim(),
        licenseWorkTypes: draft.licenseWorkTypes || [],
        licenseNotes: (draft.licenseNotes || '').trim(),
      },
      'Сведения о лицензии ЭПБ сохранены'
    );
  };

  const handleSaveLnk = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    updateExpertOrgProfile(
      {
        lnkName: (draft.lnkName || '').trim(),
        lnkCertNumber: draft.lnkCertNumber.trim(),
        lnkRegDate: draft.lnkRegDate.trim(),
        lnkValidUntil: draft.lnkValidUntil.trim(),
        lnkAccreditationBody: (draft.lnkAccreditationBody || '').trim(),
        lnkHeadName: (draft.lnkHeadName || '').trim(),
        lnkAddress: (draft.lnkAddress || '').trim(),
        lnkMethods: draft.lnkMethods || [],
        lnkObjectsScope: (draft.lnkObjectsScope || '').trim(),
      },
      'Сведения о лаборатории НК сохранены'
    );
  };

  const licenseStatusInfo = useMemo(
    () =>
      getAccreditationExpiryInfo(draft.licenseValidUntil, {
        isUnlimited: draft.licenseIsUnlimited ?? true,
      }),
    [draft.licenseIsUnlimited, draft.licenseValidUntil]
  );

  const lnkStatusInfo = useMemo(
    () => getAccreditationExpiryInfo(draft.lnkValidUntil),
    [draft.lnkValidUntil]
  );

  const filteredEmployees = useMemo(
    () =>
      filterExpertOrgEmployees(
        expertOrgEmployees,
        empSearch,
        empCategoryFilter,
        empOnlyActive
      ),
    [expertOrgEmployees, empSearch, empCategoryFilter, empOnlyActive]
  );

  const employeeStats = useMemo(() => {
    const activeCount = expertOrgEmployees.filter((e) => e.isActive).length;
    const epbCount = expertOrgEmployees.filter(
      (e) => e.category === 'expert_epb' && e.isActive
    ).length;
    const ndtCount = expertOrgEmployees.filter(
      (e) => e.category === 'ndt_specialist' && e.isActive
    ).length;
    const attentionCount = expertOrgEmployees.filter((e) => {
      if (!e.isActive || !e.attestationValidUntil) return false;
      const info = getAccreditationExpiryInfo(e.attestationValidUntil);
      return info.state === 'expired' || info.state === 'expiring';
    }).length;
    return {
      total: expertOrgEmployees.length,
      activeCount,
      epbCount,
      ndtCount,
      attentionCount,
    };
  }, [expertOrgEmployees]);

  const openAddEmployee = () => {
    setEmployeeDraft(EMPTY_EMPLOYEE_DRAFT);
    setIsEmployeeFormOpen(true);
  };

  const openEditEmployee = (emp: ExpertOrgEmployee) => {
    setEmployeeDraft({
      id: emp.id,
      fullName: emp.fullName,
      position: emp.position,
      category: emp.category,
      attestationNumber: emp.attestationNumber || '',
      attestationArea: emp.attestationArea || '',
      expertCategory: emp.expertCategory || '',
      attestationIssuedAt: emp.attestationIssuedAt || '',
      attestationValidUntil: emp.attestationValidUntil || '',
      ndtMethods: emp.ndtMethods || [],
      phone: emp.phone || '',
      email: emp.email || '',
      isActive: emp.isActive,
      notes: emp.notes || '',
    });
    setIsEmployeeFormOpen(true);
  };

  const handleSaveEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    if (!employeeDraft.fullName.trim() || !employeeDraft.position.trim()) {
      addToast({
        type: 'error',
        title: 'Заполните обязательные поля',
        message: 'Укажите ФИО и должность сотрудника.',
      });
      return;
    }

    createOrUpdateExpertOrgEmployee({
      id: employeeDraft.id,
      fullName: employeeDraft.fullName,
      position: employeeDraft.position,
      category: employeeDraft.category,
      attestationNumber: employeeDraft.attestationNumber,
      attestationArea: employeeDraft.attestationArea,
      expertCategory: employeeDraft.expertCategory,
      attestationIssuedAt: employeeDraft.attestationIssuedAt,
      attestationValidUntil: employeeDraft.attestationValidUntil,
      ndtMethods: employeeDraft.ndtMethods,
      phone: employeeDraft.phone,
      email: employeeDraft.email,
      isActive: employeeDraft.isActive,
      notes: employeeDraft.notes,
    });

    setIsEmployeeFormOpen(false);
    setEmployeeDraft(EMPTY_EMPLOYEE_DRAFT);
  };

  const toggleEmployeeNdtMethod = (code: string) => {
    setEmployeeDraft((prev) => ({
      ...prev,
      ndtMethods: prev.ndtMethods.includes(code)
        ? prev.ndtMethods.filter((m) => m !== code)
        : [...prev.ndtMethods, code],
    }));
  };

  const handleDeleteEmployee = (emp: ExpertOrgEmployee) => {
    if (isReadOnly) return;
    if (!window.confirm(`Удалить сотрудника «${emp.fullName}» из штата?`)) {
      return;
    }
    deleteExpertOrgEmployee(emp.id);
    if (employeeDraft.id === emp.id) {
      setIsEmployeeFormOpen(false);
      setEmployeeDraft(EMPTY_EMPLOYEE_DRAFT);
    }
  };

  const subTabs: Array<{
    id: SubTabId;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'profile',
      label: 'Реквизиты и профиль',
      icon: <Building2 className="w-3.5 h-3.5" />,
    },
    {
      id: 'license',
      label: 'Лицензия ЭПБ',
      icon: <ShieldCheck className="w-3.5 h-3.5" />,
    },
    {
      id: 'ndt_lab',
      label: 'Лаборатория НК',
      icon: <FileCheck2 className="w-3.5 h-3.5" />,
    },
    {
      id: 'employees',
      label: 'Сотрудники',
      icon: <Users className="w-3.5 h-3.5" />,
      badge: expertOrgEmployees.length || undefined,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Banner + Sub-navigation strip matching SettingsView style */}
      <div className="bg-[#E8EFF3]/70 dark:bg-blue-950/30 border border-[#DFE6ED] dark:border-blue-800/50 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#15324B] dark:text-blue-200">
        <div className="flex items-start gap-2.5">
          <Building2 className="w-4 h-4 text-[#0358A1] dark:text-blue-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">
              Экспертная организация — реквизиты, лицензия ЭПБ, лаборатория НК и сотрудники
            </div>
            <p className="text-[12px] text-[#345064] dark:text-blue-300/90 mt-0.5">
              Данные подставляются в договоры, заключения ЭПБ, заявления в Ростехнадзор и акты по всей платформе.
            </p>
          </div>
        </div>

        {(draft.shortName || draft.inn) && (
          <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-700 rounded-md px-2.5 py-1 text-[11px]">
            {draft.shortName && (
              <span className="font-semibold text-[#15324B] dark:text-slate-100">
                {draft.shortName}
              </span>
            )}
            {draft.inn && (
              <span className="font-mono tabular-nums text-[#345064] dark:text-slate-400">
                ИНН {draft.inn}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Segmented Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[#F5F7FA] dark:bg-slate-800/80 p-1 rounded-lg border border-[#DFE6ED] dark:border-slate-700 overflow-x-auto text-xs">
          {subTabs.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`h-8 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-[#0358A1] dark:text-sky-300 shadow-xs border border-[#DFE6ED] dark:border-slate-700'
                    : 'text-[#345064] dark:text-slate-300 hover:text-[#15324B]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] font-mono tabular-nums ${
                      active
                        ? 'bg-[#E8EFF3] text-[#0358A1] dark:bg-sky-950 dark:text-sky-300'
                        : 'bg-slate-200/70 text-[#345064] dark:bg-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-TAB 1: РЕКВИЗИТЫ И ПРОФИЛЬ */}
      {subTab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE6ED] dark:border-slate-800">
            <div>
              <h3 className="font-semibold text-[15px] text-[#15324B] dark:text-slate-100 flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#0358A1]" />
                <span>Организационные реквизиты</span>
              </h3>
              <p className="text-xs text-[#345064] dark:text-slate-400 mt-1">
                Подставляются в договоры, заключения ЭПБ и акты; одна запись на платформу
              </p>
            </div>

            {!isReadOnly && (
              <PearlButton
                type="submit"
                variant="primary"
                size="sm"
                icon={<Save className="w-3.5 h-3.5" />}
              >
                Сохранить реквизиты
              </PearlButton>
            )}
          </div>

          <div className="space-y-4">
            {/* Row 1: Full Name */}
            <div>
              <label className={labelClass} htmlFor="exp-org-full-name">
                Полное официальное наименование
              </label>
              <input
                id="exp-org-full-name"
                type="text"
                disabled={isReadOnly}
                value={draft.fullName}
                onChange={(e) => updateField('fullName', e.target.value)}
                placeholder="Общество с ограниченной ответственностью «ЭКСПЕРТНАЯ ОРГАНИЗАЦИЯ»"
                className={inputClass}
              />
            </div>

            {/* Row 2: Short Name */}
            <div>
              <label className={labelClass} htmlFor="exp-org-short-name">
                Сокращённое наименование
              </label>
              <input
                id="exp-org-short-name"
                type="text"
                disabled={isReadOnly}
                value={draft.shortName}
                onChange={(e) => updateField('shortName', e.target.value)}
                placeholder="ООО «ЭКСПЕРТ»"
                className={inputClass}
              />
            </div>

            {/* Row 3: INN + KPP */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className={labelClass} htmlFor="exp-org-inn">
                  ИНН
                </label>
                <input
                  id="exp-org-inn"
                  type="text"
                  disabled={isReadOnly}
                  value={draft.inn}
                  onChange={(e) => updateField('inn', e.target.value)}
                  placeholder="7700000000"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="exp-org-kpp">
                  КПП
                </label>
                <input
                  id="exp-org-kpp"
                  type="text"
                  disabled={isReadOnly}
                  value={draft.kpp}
                  onChange={(e) => updateField('kpp', e.target.value)}
                  placeholder="770001001"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
            </div>

            {/* Row 4: OGRN + Phone */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className={labelClass} htmlFor="exp-org-ogrn">
                  ОГРН
                </label>
                <input
                  id="exp-org-ogrn"
                  type="text"
                  disabled={isReadOnly}
                  value={draft.ogrn || ''}
                  onChange={(e) => updateField('ogrn', e.target.value)}
                  placeholder="1157746000000"
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="exp-org-phone">
                  Контактный телефон
                </label>
                <input
                  id="exp-org-phone"
                  type="text"
                  disabled={isReadOnly}
                  value={draft.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  placeholder="+7 (495) 000-00-00"
                  className={inputClass}
                />
              </div>
            </div>

            {/* Row 5: Email + Signing City */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className={labelClass} htmlFor="exp-org-email">
                  Электронная почта
                </label>
                <input
                  id="exp-org-email"
                  type="email"
                  disabled={isReadOnly}
                  value={draft.email}
                  onChange={(e) => updateField('email', e.target.value)}
                  placeholder="info@expert-org.ru"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="exp-org-city">
                  Город подписания
                </label>
                <input
                  id="exp-org-city"
                  type="text"
                  disabled={isReadOnly}
                  value={draft.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  placeholder="Москва"
                  className={inputClass}
                />
              </div>
            </div>

            {/* Row 6: Legal Address + Postal Address */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className={labelClass} htmlFor="exp-org-legal-address">
                  Юридический адрес
                </label>
                <input
                  id="exp-org-legal-address"
                  type="text"
                  disabled={isReadOnly}
                  value={draft.legalAddress}
                  onChange={(e) => updateField('legalAddress', e.target.value)}
                  placeholder="127000, г. Москва, ул. Промышленная, д. 1, офис 1"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="exp-org-postal-address">
                  Почтовый адрес (если отличается)
                </label>
                <input
                  id="exp-org-postal-address"
                  type="text"
                  disabled={isReadOnly}
                  value={draft.postalAddress}
                  onChange={(e) => updateField('postalAddress', e.target.value)}
                  placeholder="Почтовый адрес для корреспонденции"
                  className={inputClass}
                />
              </div>
            </div>

            {/* Row 7: Director Name + Position */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className={labelClass} htmlFor="exp-org-director-name">
                  Руководитель (ФИО)
                </label>
                <input
                  id="exp-org-director-name"
                  type="text"
                  disabled={isReadOnly}
                  value={draft.directorName}
                  onChange={(e) => updateField('directorName', e.target.value)}
                  placeholder="Иванов Иван Иванович"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass} htmlFor="exp-org-director-pos">
                  Должность руководителя
                </label>
                <input
                  id="exp-org-director-pos"
                  type="text"
                  disabled={isReadOnly}
                  value={draft.directorPosition}
                  onChange={(e) =>
                    updateField('directorPosition', e.target.value)
                  }
                  placeholder="Генеральный директор"
                  className={inputClass}
                />
              </div>
            </div>
          </div>
        </form>
      )}

      {/* SUB-TAB 2: ЛИЦЕНЗИЯ ЭПБ */}
      {subTab === 'license' && (
        <form
          onSubmit={handleSaveLicense}
          className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE6ED] dark:border-slate-800">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-[15px] text-[#15324B] dark:text-slate-100 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0358A1]" />
                  <span>Лицензия на проведение экспертизы промышленной безопасности</span>
                </h3>
                <span
                  className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${EXPIRY_BADGE_STYLES[licenseStatusInfo.state]}`}
                >
                  {licenseStatusInfo.label}
                </span>
              </div>
              <p className="text-xs text-[#345064] dark:text-slate-400 mt-1">
                Данные лицензии Ростехнадзора автоматически подставляются в раздел 1.2 заключений ЭПБ
              </p>
            </div>

            {!isReadOnly && (
              <PearlButton
                type="submit"
                variant="primary"
                size="sm"
                icon={<Save className="w-3.5 h-3.5" />}
              >
                Сохранить лицензию
              </PearlButton>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label className={labelClass} htmlFor="exp-lic-number">
                Регистрационный номер лицензии ЭПБ
              </label>
              <input
                id="exp-lic-number"
                type="text"
                disabled={isReadOnly}
                value={draft.licenseNumber}
                onChange={(e) => updateField('licenseNumber', e.target.value)}
                placeholder="ДЭ-00-012345"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="exp-lic-temp">
                Временный номер (при наличии)
              </label>
              <input
                id="exp-lic-temp"
                type="text"
                disabled={isReadOnly}
                value={draft.licenseTempNumber}
                onChange={(e) =>
                  updateField('licenseTempNumber', e.target.value)
                }
                placeholder="ДЭ-00-..."
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="exp-lic-date">
                Дата предоставления (выдачи) лицензии
              </label>
              <input
                id="exp-lic-date"
                type="date"
                disabled={isReadOnly}
                value={draft.licenseDate}
                onChange={(e) => updateField('licenseDate', e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="exp-lic-authority">
                Лицензирующий орган
              </label>
              <input
                id="exp-lic-authority"
                type="text"
                disabled={isReadOnly}
                value={draft.licenseAuthority || ''}
                onChange={(e) =>
                  updateField('licenseAuthority', e.target.value)
                }
                placeholder="Ростехнадзор"
                className={inputClass}
              />
            </div>

            <div className="md:col-span-2 p-3.5 rounded-lg bg-[#F5F7FA] dark:bg-slate-800/60 border border-[#DFE6ED] dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-4">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#15324B] dark:text-slate-100 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={isReadOnly}
                  checked={draft.licenseIsUnlimited ?? true}
                  onChange={(e) =>
                    updateField('licenseIsUnlimited', e.target.checked)
                  }
                  className="w-4 h-4 rounded border-slate-300 text-[#0358A1] focus:ring-[#0358A1]"
                />
                <span>Лицензия действует бессрочно</span>
              </label>

              {!(draft.licenseIsUnlimited ?? true) && (
                <div className="flex items-center gap-2.5">
                  <label
                    className="text-xs font-semibold text-[#345064] dark:text-slate-300 whitespace-nowrap"
                    htmlFor="exp-lic-valid-until"
                  >
                    Срок действия до
                  </label>
                  <input
                    id="exp-lic-valid-until"
                    type="date"
                    disabled={isReadOnly}
                    value={draft.licenseValidUntil || ''}
                    onChange={(e) =>
                      updateField('licenseValidUntil', e.target.value)
                    }
                    className="h-8 px-2.5 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono tabular-nums text-[#15324B] dark:text-slate-100"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Виды работ ЭПБ */}
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-[#345064] dark:text-slate-300">
              Разрешённые виды работ по проведению ЭПБ (область действия лицензии)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {EPB_LICENSE_WORK_TYPES.map((item) => {
                const checked = (draft.licenseWorkTypes || []).includes(
                  item.code
                );
                return (
                  <label
                    key={item.code}
                    className={`p-3 rounded-lg border text-left transition-colors flex items-start gap-2.5 ${
                      isReadOnly ? 'cursor-default' : 'cursor-pointer'
                    } ${
                      checked
                        ? 'bg-[#E8EFF3]/70 dark:bg-sky-950/30 border-[#0358A1]/50 dark:border-sky-600/60'
                        : 'bg-[#F5F7FA]/60 dark:bg-slate-800/40 border-[#DFE6ED] dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={isReadOnly}
                      checked={checked}
                      onChange={() => toggleWorkType(item.code)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#0358A1] focus:ring-[#0358A1]"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#15324B] dark:text-slate-100">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-[#345064] dark:text-slate-400 mt-0.5">
                        {item.description}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="exp-lic-notes">
              Примечания / реквизиты приказа о предоставлении (переоформлении)
            </label>
            <textarea
              id="exp-lic-notes"
              rows={2}
              disabled={isReadOnly}
              value={draft.licenseNotes || ''}
              onChange={(e) => updateField('licenseNotes', e.target.value)}
              placeholder="Приказ Ростехнадзора № ... от ...; адреса осуществления лицензируемого вида деятельности"
              className={textareaClass}
            />
          </div>
        </form>
      )}

      {/* SUB-TAB 3: ЛАБОРАТОРИЯ НК */}
      {subTab === 'ndt_lab' && (
        <form
          onSubmit={handleSaveLnk}
          className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#DFE6ED] dark:border-slate-800">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-[15px] text-[#15324B] dark:text-slate-100 flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-[#0358A1]" />
                  <span>Лаборатория неразрушающего контроля (ЛНК)</span>
                </h3>
                <span
                  className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${EXPIRY_BADGE_STYLES[lnkStatusInfo.state]}`}
                >
                  {lnkStatusInfo.label}
                </span>
              </div>
              <p className="text-xs text-[#345064] dark:text-slate-400 mt-1">
                Свидетельство об аттестации ЛНК, срок действия и аттестованные методы контроля (используются в ЭПБ)
              </p>
            </div>

            {!isReadOnly && (
              <PearlButton
                type="submit"
                variant="primary"
                size="sm"
                icon={<Save className="w-3.5 h-3.5" />}
              >
                Сохранить данные ЛНК
              </PearlButton>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label className={labelClass} htmlFor="exp-lnk-name">
                Наименование лаборатории НК
              </label>
              <input
                id="exp-lnk-name"
                type="text"
                disabled={isReadOnly}
                value={draft.lnkName || ''}
                onChange={(e) => updateField('lnkName', e.target.value)}
                placeholder="Лаборатория неразрушающего контроля ООО «...»"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="exp-lnk-body">
                Независимый орган по аттестации (система НК)
              </label>
              <input
                id="exp-lnk-body"
                type="text"
                disabled={isReadOnly}
                value={draft.lnkAccreditationBody || ''}
                onChange={(e) =>
                  updateField('lnkAccreditationBody', e.target.value)
                }
                placeholder="Единая система оценки соответствия (ЕС ОС) / НОАЛ"
                className={inputClass}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div>
              <label className={labelClass} htmlFor="exp-lnk-cert">
                Свидетельство об аттестации №
              </label>
              <input
                id="exp-lnk-cert"
                type="text"
                disabled={isReadOnly}
                value={draft.lnkCertNumber}
                onChange={(e) => updateField('lnkCertNumber', e.target.value)}
                placeholder="ЛНК-00А000000"
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="exp-lnk-reg-date">
                Дата выдачи / регистрации
              </label>
              <input
                id="exp-lnk-reg-date"
                type="date"
                disabled={isReadOnly}
                value={draft.lnkRegDate}
                onChange={(e) => updateField('lnkRegDate', e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="exp-lnk-valid-until">
                Свидетельство действительно до
              </label>
              <input
                id="exp-lnk-valid-until"
                type="date"
                disabled={isReadOnly}
                value={draft.lnkValidUntil}
                onChange={(e) => updateField('lnkValidUntil', e.target.value)}
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div>
              <label className={labelClass} htmlFor="exp-lnk-head">
                Руководитель (начальник) ЛНК
              </label>
              <input
                id="exp-lnk-head"
                type="text"
                disabled={isReadOnly}
                value={draft.lnkHeadName || ''}
                onChange={(e) => updateField('lnkHeadName', e.target.value)}
                placeholder="ФИО руководителя лаборатории"
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass} htmlFor="exp-lnk-address">
                Адрес размещения ЛНК
              </label>
              <input
                id="exp-lnk-address"
                type="text"
                disabled={isReadOnly}
                value={draft.lnkAddress || ''}
                onChange={(e) => updateField('lnkAddress', e.target.value)}
                placeholder="Фактический адрес лаборатории"
                className={inputClass}
              />
            </div>
          </div>

          {/* Методы НК */}
          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wide text-[#345064] dark:text-slate-300">
              Виды (методы) неразрушающего контроля
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {NDT_METHOD_OPTIONS.map((method) => {
                const checked = (draft.lnkMethods || []).includes(method.code);
                return (
                  <label
                    key={method.code}
                    className={`px-3 py-2 rounded-lg border text-xs flex items-center gap-2 transition-colors ${
                      isReadOnly ? 'cursor-default' : 'cursor-pointer'
                    } ${
                      checked
                        ? 'bg-[#E8EFF3]/70 dark:bg-sky-950/30 border-[#0358A1]/50 dark:border-sky-600/60 text-[#15324B] dark:text-slate-100 font-semibold'
                        : 'bg-[#F5F7FA]/60 dark:bg-slate-800/40 border-[#DFE6ED] dark:border-slate-800 text-[#345064] dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={isReadOnly}
                      checked={checked}
                      onChange={() => toggleLnkMethod(method.code)}
                      className="w-4 h-4 rounded border-slate-300 text-[#0358A1] focus:ring-[#0358A1]"
                    />
                    <span className="truncate">{method.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="exp-lnk-scope">
              Область аттестации (объекты контроля / секторы)
            </label>
            <textarea
              id="exp-lnk-scope"
              rows={2}
              disabled={isReadOnly}
              value={draft.lnkObjectsScope || ''}
              onChange={(e) => updateField('lnkObjectsScope', e.target.value)}
              placeholder="1. Объекты котлонадзора; 2. Системы газоснабжения; 6. Оборудование нефтяной и газовой промышленности; 11. Здания и сооружения..."
              className={textareaClass}
            />
          </div>
        </form>
      )}

      {/* SUB-TAB 4: СОТРУДНИКИ */}
      {subTab === 'employees' && (
        <div className="space-y-4">
          {/* Summary KPI strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg px-4 py-3">
              <div className="text-[11px] font-medium text-[#345064] dark:text-slate-400">
                Всего сотрудников
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#15324B] dark:text-slate-100 mt-0.5">
                {employeeStats.total}
                <span className="text-xs font-normal text-slate-400 ml-1.5">
                  активных: {employeeStats.activeCount}
                </span>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg px-4 py-3">
              <div className="text-[11px] font-medium text-[#345064] dark:text-slate-400">
                Эксперты ЭПБ
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#0358A1] dark:text-sky-400 mt-0.5">
                {employeeStats.epbCount}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg px-4 py-3">
              <div className="text-[11px] font-medium text-[#345064] dark:text-slate-400">
                Специалисты НК
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-[#15324B] dark:text-slate-100 mt-0.5">
                {employeeStats.ndtCount}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg px-4 py-3">
              <div className="text-[11px] font-medium text-[#345064] dark:text-slate-400">
                Контроль удостоверений
              </div>
              <div
                className={`text-sm font-semibold mt-1 ${
                  employeeStats.attentionCount > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[#0E7354] dark:text-emerald-400'
                }`}
              >
                {employeeStats.attentionCount > 0
                  ? `${employeeStats.attentionCount} требуют продления`
                  : 'В норме'}
              </div>
            </div>
          </div>

          {/* Add / Edit Inline Form */}
          {isEmployeeFormOpen && !isReadOnly && (
            <form
              onSubmit={handleSaveEmployee}
              className="bg-white dark:bg-slate-900 border border-[#0358A1]/40 dark:border-sky-700 rounded-lg p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#DFE6ED] dark:border-slate-800">
                <h3 className="text-[15px] font-semibold text-[#15324B] dark:text-slate-100">
                  {employeeDraft.id
                    ? 'Редактирование карточки сотрудника'
                    : 'Новый сотрудник экспертной организации'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setIsEmployeeFormOpen(false);
                    setEmployeeDraft(EMPTY_EMPLOYEE_DRAFT);
                  }}
                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  aria-label="Закрыть форму"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div>
                  <label className={labelClass} htmlFor="emp-full-name">
                    ФИО *
                  </label>
                  <input
                    id="emp-full-name"
                    type="text"
                    required
                    value={employeeDraft.fullName}
                    onChange={(e) =>
                      setEmployeeDraft((p) => ({
                        ...p,
                        fullName: e.target.value,
                      }))
                    }
                    placeholder="Петров Пётр Петрович"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="emp-position">
                    Должность *
                  </label>
                  <input
                    id="emp-position"
                    type="text"
                    required
                    value={employeeDraft.position}
                    onChange={(e) =>
                      setEmployeeDraft((p) => ({
                        ...p,
                        position: e.target.value,
                      }))
                    }
                    placeholder="Эксперт по промышленной безопасности"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="emp-category">
                    Роль / профиль *
                  </label>
                  <select
                    id="emp-category"
                    value={employeeDraft.category}
                    onChange={(e) =>
                      setEmployeeDraft((p) => ({
                        ...p,
                        category: e.target.value as ExpertOrgEmployeeCategory,
                      }))
                    }
                    className={inputClass}
                  >
                    {(
                      Object.keys(
                        EXPERT_ORG_EMPLOYEE_CATEGORY_LABELS
                      ) as ExpertOrgEmployeeCategory[]
                    ).map((cat) => (
                      <option key={cat} value={cat}>
                        {EXPERT_ORG_EMPLOYEE_CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className={labelClass} htmlFor="emp-cert-num">
                    № удостоверения / аттестата
                  </label>
                  <input
                    id="emp-cert-num"
                    type="text"
                    value={employeeDraft.attestationNumber}
                    onChange={(e) =>
                      setEmployeeDraft((p) => ({
                        ...p,
                        attestationNumber: e.target.value,
                      }))
                    }
                    placeholder="НОА-0000-0000"
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="emp-cert-cat">
                    Категория / уровень
                  </label>
                  <input
                    id="emp-cert-cat"
                    type="text"
                    value={employeeDraft.expertCategory}
                    onChange={(e) =>
                      setEmployeeDraft((p) => ({
                        ...p,
                        expertCategory: e.target.value,
                      }))
                    }
                    placeholder="Первая / II уровень"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="emp-cert-area">
                    Область аттестации (ЭПБ)
                  </label>
                  <input
                    id="emp-cert-area"
                    type="text"
                    value={employeeDraft.attestationArea}
                    onChange={(e) =>
                      setEmployeeDraft((p) => ({
                        ...p,
                        attestationArea: e.target.value,
                      }))
                    }
                    placeholder="Э7 ТУ, Э11 ЗС"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="emp-cert-issued">
                    Выдано
                  </label>
                  <input
                    id="emp-cert-issued"
                    type="date"
                    value={employeeDraft.attestationIssuedAt}
                    onChange={(e) =>
                      setEmployeeDraft((p) => ({
                        ...p,
                        attestationIssuedAt: e.target.value,
                      }))
                    }
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="emp-cert-valid">
                    Действительно до
                  </label>
                  <input
                    id="emp-cert-valid"
                    type="date"
                    value={employeeDraft.attestationValidUntil}
                    onChange={(e) =>
                      setEmployeeDraft((p) => ({
                        ...p,
                        attestationValidUntil: e.target.value,
                      }))
                    }
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[#345064] dark:text-slate-300">
                  Аттестованные методы НК (при наличии)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {NDT_METHOD_OPTIONS.map((m) => {
                    const selected = employeeDraft.ndtMethods.includes(m.code);
                    return (
                      <button
                        key={m.code}
                        type="button"
                        onClick={() => toggleEmployeeNdtMethod(m.code)}
                        className={`h-7 px-2.5 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#0358A1] text-white border-[#0358A1]'
                            : 'bg-[#F5F7FA] dark:bg-slate-800 text-[#345064] dark:text-slate-300 border-[#DFE6ED] dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        {m.code}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div>
                  <label className={labelClass} htmlFor="emp-phone">
                    Телефон
                  </label>
                  <input
                    id="emp-phone"
                    type="text"
                    value={employeeDraft.phone}
                    onChange={(e) =>
                      setEmployeeDraft((p) => ({ ...p, phone: e.target.value }))
                    }
                    placeholder="+7 (900) 000-00-00"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="emp-email">
                    Электронная почта
                  </label>
                  <input
                    id="emp-email"
                    type="email"
                    value={employeeDraft.email}
                    onChange={(e) =>
                      setEmployeeDraft((p) => ({ ...p, email: e.target.value }))
                    }
                    placeholder="expert@org.ru"
                    className={inputClass}
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#15324B] dark:text-slate-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={employeeDraft.isActive}
                      onChange={(e) =>
                        setEmployeeDraft((p) => ({
                          ...p,
                          isActive: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 rounded border-slate-300 text-[#0358A1] focus:ring-[#0358A1]"
                    />
                    <span>Сотрудник в активном штате</span>
                  </label>
                </div>
              </div>

              <div>
                <label className={labelClass} htmlFor="emp-notes">
                  Примечание
                </label>
                <input
                  id="emp-notes"
                  type="text"
                  value={employeeDraft.notes}
                  onChange={(e) =>
                    setEmployeeDraft((p) => ({ ...p, notes: e.target.value }))
                  }
                  placeholder="Дополнительная информация по допускам и графикам"
                  className={inputClass}
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#DFE6ED] dark:border-slate-800">
                <PearlButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setIsEmployeeFormOpen(false);
                    setEmployeeDraft(EMPTY_EMPLOYEE_DRAFT);
                  }}
                >
                  Отмена
                </PearlButton>
                <PearlButton
                  type="submit"
                  variant="primary"
                  size="sm"
                  icon={<Save className="w-3.5 h-3.5" />}
                >
                  {employeeDraft.id ? 'Сохранить изменения' : 'Добавить в штат'}
                </PearlButton>
              </div>
            </form>
          )}

          {/* Staff Directory Card */}
          <div className="bg-white dark:bg-slate-900 border border-[#DFE6ED] dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="p-4 border-b border-[#DFE6ED] dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold text-[15px] text-[#15324B] dark:text-slate-100 flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#0358A1]" />
                  <span>Штатные сотрудники и эксперты</span>
                </h3>
                <p className="text-xs text-[#345064] dark:text-slate-400 mt-0.5">
                  Реестр экспертов ЭПБ, специалистов НК и персонала для подстановки в заключения и приказы
                </p>
              </div>

              {!isReadOnly && (
                <PearlButton
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={openAddEmployee}
                  icon={<Plus className="w-3.5 h-3.5" />}
                >
                  Добавить сотрудника
                </PearlButton>
              )}
            </div>

            {/* Filters toolbar */}
            <div className="px-4 py-3 bg-[#F5F7FA]/70 dark:bg-slate-800/40 border-b border-[#DFE6ED] dark:border-slate-800 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={empSearch}
                  onChange={(e) => setEmpSearch(e.target.value)}
                  placeholder="Поиск по ФИО, должности, № удостоверения, области или методу НК..."
                  className="w-full h-8 pl-8 pr-3 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-[#15324B] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0358A1]"
                />
              </div>

              <select
                value={empCategoryFilter}
                onChange={(e) =>
                  setEmpCategoryFilter(
                    e.target.value as 'all' | ExpertOrgEmployeeCategory
                  )
                }
                aria-label="Фильтр по категории сотрудника"
                className="h-8 px-2.5 rounded-md border border-[#DFE6ED] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-[#15324B] dark:text-slate-100 focus:outline-none focus:border-[#0358A1]"
              >
                <option value="all">Все профили</option>
                {(
                  Object.keys(
                    EXPERT_ORG_EMPLOYEE_CATEGORY_LABELS
                  ) as ExpertOrgEmployeeCategory[]
                ).map((cat) => (
                  <option key={cat} value={cat}>
                    {EXPERT_ORG_EMPLOYEE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>

              <label className="inline-flex items-center gap-2 text-xs text-[#345064] dark:text-slate-300 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={empOnlyActive}
                  onChange={(e) => setEmpOnlyActive(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-slate-300 text-[#0358A1]"
                />
                <span>Только активные</span>
              </label>
            </div>

            {filteredEmployees.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                <div className="text-xs font-semibold text-[#15324B] dark:text-slate-200">
                  {expertOrgEmployees.length === 0
                    ? 'Список сотрудников пока пуст'
                    : 'Сотрудники по выбранным фильтрам не найдены'}
                </div>
                <p className="text-xs text-[#345064] dark:text-slate-400 max-w-md mx-auto">
                  {expertOrgEmployees.length === 0
                    ? 'Добавьте экспертов ЭПБ, специалистов лаборатории НК и руководителей, чтобы подставлять их данные при формировании заключений.'
                    : 'Попробуйте изменить строку поиска или сбросить фильтр профиля.'}
                </p>
                {expertOrgEmployees.length === 0 && !isReadOnly && (
                  <div className="pt-2">
                    <PearlButton
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={openAddEmployee}
                      icon={<Plus className="w-3.5 h-3.5" />}
                    >
                      Добавить первого сотрудника
                    </PearlButton>
                  </div>
                )}
              </div>
            ) : (
              <TableScrollArea
                className="overflow-x-auto"
                title="Таблица прокручивается по горизонтали"
              >
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="py-2.5 px-4">Сотрудник / должность</th>
                      <th className="py-2.5 px-4">Профиль</th>
                      <th className="py-2.5 px-4">Удостоверение и область</th>
                      <th className="py-2.5 px-4">Срок аттестации</th>
                      <th className="py-2.5 px-4">Контакты</th>
                      <th className="py-2.5 px-4 text-right">Действия</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredEmployees.map((emp) => {
                      const certStatus = emp.attestationValidUntil
                        ? getAccreditationExpiryInfo(emp.attestationValidUntil)
                        : null;
                      return (
                        <tr
                          key={emp.id}
                          className={`hover:bg-slate-50/60 dark:hover:bg-slate-800/40 ${
                            emp.isActive ? '' : 'opacity-65'
                          }`}
                        >
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-[#15324B] dark:text-slate-100 flex items-center gap-2">
                              <span>{emp.fullName}</span>
                              {!emp.isActive && (
                                <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 text-[10px] font-medium">
                                  В архиве
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#345064] dark:text-slate-400 mt-0.5">
                              {emp.position}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span className="inline-flex px-2 py-0.5 rounded bg-[#E8EFF3] dark:bg-sky-950/40 text-[#0358A1] dark:text-sky-300 border border-[#DFE6ED] dark:border-sky-800/60 font-medium text-[11px]">
                              {EXPERT_ORG_EMPLOYEE_CATEGORY_LABELS[emp.category]}
                            </span>
                            {emp.expertCategory && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                                {emp.expertCategory}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            {emp.attestationNumber ? (
                              <div className="font-mono tabular-nums font-semibold text-[#15324B] dark:text-slate-200">
                                № {emp.attestationNumber}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                            {emp.attestationArea && (
                              <div className="text-[11px] text-[#345064] dark:text-slate-300 mt-0.5">
                                {emp.attestationArea}
                              </div>
                            )}
                            {emp.ndtMethods && emp.ndtMethods.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {emp.ndtMethods.map((m) => (
                                  <span
                                    key={m}
                                    className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-300"
                                  >
                                    {m}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            {emp.attestationValidUntil ? (
                              <div className="space-y-1">
                                <div className="font-mono tabular-nums text-[#15324B] dark:text-slate-200">
                                  до {formatRuDate(emp.attestationValidUntil)}
                                </div>
                                {certStatus && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${EXPIRY_BADGE_STYLES[certStatus.state]}`}
                                  >
                                    {certStatus.state === 'expired' ? (
                                      <AlertTriangle className="w-3 h-3" />
                                    ) : certStatus.state === 'expiring' ? (
                                      <Clock className="w-3 h-3" />
                                    ) : (
                                      <CheckCircle2 className="w-3 h-3" />
                                    )}
                                    <span>{certStatus.label}</span>
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <div className="space-y-0.5 text-[11px] text-[#345064] dark:text-slate-300">
                              {emp.phone && (
                                <div className="flex items-center gap-1.5 font-mono tabular-nums">
                                  <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span>{emp.phone}</span>
                                </div>
                              )}
                              {emp.email && (
                                <div className="flex items-center gap-1.5">
                                  <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span>{emp.email}</span>
                                </div>
                              )}
                              {!emp.phone && !emp.email && (
                                <span className="text-slate-400">—</span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            {!isReadOnly && (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditEmployee(emp)}
                                  title="Редактировать"
                                  className="p-1.5 rounded-md text-slate-500 hover:text-[#0358A1] hover:bg-[#E8EFF3] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEmployee(emp)}
                                  title="Удалить"
                                  className="p-1.5 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TableScrollArea>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
