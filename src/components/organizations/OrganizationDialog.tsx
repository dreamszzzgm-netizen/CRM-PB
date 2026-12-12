import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { Organization, OrgType, ORG_TYPE_LABELS, LEGAL_FORM_OPTIONS } from '../../types';
import { normalizeOrganizationShortName } from '../../lib/organization-fields';
import { Building2, X, AlertCircle, Landmark, ChevronDown, Check } from 'lucide-react';
import { PearlButton } from '@/components/ui/pearl-button';

interface OrganizationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  orgToEdit?: Organization | null;
}

const ORG_TYPE_BUTTONS: OrgType[] = ['legal_entity', 'individual_entrepreneur', 'branch'];

export const OrganizationDialog: React.FC<OrganizationDialogProps> = ({
  isOpen,
  onClose,
  orgToEdit,
}) => {
  const { createOrUpdateOrg, currentUser, organizations } = useApp();

  // Тип и общие поля
  const [orgType, setOrgType] = useState<OrgType>('legal_entity');
  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [inn, setInn] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  // Реквизиты, зависящие от типа
  const [kpp, setKpp] = useState('');
  const [ogrn, setOgrn] = useState('');
  const [ogrnip, setOgrnip] = useState('');
  const [legalForm, setLegalForm] = useState('');
  const [legalAddress, setLegalAddress] = useState('');
  const [actualAddress, setActualAddress] = useState('');
  const [homeAddress, setHomeAddress] = useState('');
  const [director, setDirector] = useState('');
  const [directorPosition, setDirectorPosition] = useState('');
  const [parentOrganizationId, setParentOrganizationId] = useState('');

  // Банковские реквизиты (хранятся вместе, четыре поля)
  const [bank, setBank] = useState('');
  const [bik, setBik] = useState('');
  const [account, setAccount] = useState('');
  const [correspondentAccount, setCorrespondentAccount] = useState('');

  const [allowNotifications, setAllowNotifications] = useState(true);
  const [isOrgTypeAccordionOpen, setIsOrgTypeAccordionOpen] = useState(false);
  const [error, setError] = useState('');
  // Версия организации на момент открытия формы — для защиты от конфликтов между вкладками
  const [openedUpdatedAt, setOpenedUpdatedAt] = useState<string | null>(null);

  const isReadOnly = currentUser.role === 'viewer';
  const isBranch = orgType === 'branch';
  const isIp = orgType === 'individual_entrepreneur';

  // Головные организации: только активные юрлица, не сами мы
  const parentCandidates = organizations.filter(
    (o) => (o.orgType || 'legal_entity') === 'legal_entity' && !o.archived && o.id !== orgToEdit?.id
  );

  useEffect(() => {
    if (!isOpen) return;
    if (orgToEdit) {
      setOrgType(orgToEdit.orgType || 'legal_entity');
      setName(orgToEdit.name);
      setShortName(orgToEdit.shortName || '');
      setInn(orgToEdit.inn);
      setPhone(orgToEdit.phone || '');
      setEmail(orgToEdit.email || '');
      setKpp(orgToEdit.kpp || '');
      setOgrn(orgToEdit.ogrn || '');
      setOgrnip(orgToEdit.ogrnip || '');
      setLegalForm(orgToEdit.legalForm || '');
      setLegalAddress(orgToEdit.legalAddress || orgToEdit.address || '');
      setActualAddress(orgToEdit.actualAddress || '');
      setHomeAddress(orgToEdit.homeAddress || orgToEdit.address || '');
      setDirector(orgToEdit.director || '');
      setDirectorPosition(orgToEdit.directorPosition || '');
      setParentOrganizationId(orgToEdit.parentOrganizationId || '');
      setBank(orgToEdit.bankDetails?.bank || '');
      setBik(orgToEdit.bankDetails?.bik || '');
      setAccount(orgToEdit.bankDetails?.settlementAccount || '');
      setCorrespondentAccount(orgToEdit.bankDetails?.correspondentAccount || '');
      setAllowNotifications(orgToEdit.allowNotifications ?? true);
      // Снимок версии на момент открытия — по нему ловим конфликт сохранения
      setOpenedUpdatedAt(orgToEdit.updatedAt || null);
    } else {
      setOrgType('legal_entity');
      setName('');
      setShortName('');
      setInn('');
      setPhone('');
      setEmail('');
      setKpp('');
      setOgrn('');
      setOgrnip('');
      setLegalForm('');
      setLegalAddress('');
      setActualAddress('');
      setHomeAddress('');
      setDirector('');
      setDirectorPosition('');
      setParentOrganizationId('');
      setBank('');
      setBik('');
      setAccount('');
      setCorrespondentAccount('');
      setAllowNotifications(true);
      setOpenedUpdatedAt(null);
    }
    setIsOrgTypeAccordionOpen(false);
    setError('');
    // Инициализация выполняется один раз на открытие/смену организации,
    // чтобы контекстные обновления не затирали ввод пользователя
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, orgToEdit?.id]);

  if (!isOpen) return null;

  const handleParentChange = (value: string) => {
    setParentOrganizationId(value);
    const parent = organizations.find((o) => o.id === value);
    if (parent) setInn(parent.inn);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Укажите полное наименование');
      return;
    }

    if (isBranch && !parentOrganizationId) {
      setError('Для филиала выберите головную организацию из списка');
      return;
    }

    // ИНН: для филиала подставляется из головной организации автоматически
    if (!isBranch) {
      const expectedLength = isIp ? 12 : 10;
      if (!inn.trim()) {
        setError('Укажите ИНН');
        return;
      }
      if (inn.length !== expectedLength || isNaN(Number(inn))) {
        setError(
          isIp
            ? 'ИНН индивидуального предпринимателя должен состоять из 12 цифр'
            : 'ИНН юридического лица должен состоять из 10 цифр'
        );
        return;
      }
    }

    // КПП: 9 цифр, обязательно для юрлица и филиала; у ИП не используется
    if (!isIp) {
      if (kpp.trim().length !== 9 || isNaN(Number(kpp))) {
        setError('КПП должен состоять из 9 цифр');
        return;
      }
    }

    // ОГРН / ОГРНИП
    if (isIp) {
      if (ogrnip.trim().length !== 15 || isNaN(Number(ogrnip))) {
        setError('ОГРНИП должен состоять из 15 цифр');
        return;
      }
    } else if (!isBranch) {
      if (ogrn.trim().length !== 13 || isNaN(Number(ogrn))) {
        setError('ОГРН должен состоять из 13 цифр');
        return;
      }
    }

    // Филиал: свой КПП должен отличаться от КПП головной организации
    if (isBranch && parentOrganizationId) {
      const parent = organizations.find((o) => o.id === parentOrganizationId);
      if (parent?.kpp && parent.kpp === kpp.trim()) {
        setError('КПП филиала должен отличаться от КПП головной организации');
        return;
      }
    }

    // Банковские реквизиты: если заполнено хоть что-то — проверяем форматы
    const bankFilled = bank.trim() || bik.trim() || account.trim() || correspondentAccount.trim();
    if (bankFilled) {
      if (bik.trim().length !== 9 || isNaN(Number(bik))) {
        setError('БИК должен состоять из 9 цифр');
        return;
      }
      if (account.trim().length !== 20 || isNaN(Number(account))) {
        setError('Расчётный счёт должен состоять из 20 цифр');
        return;
      }
      if (correspondentAccount.trim().length !== 20 || isNaN(Number(correspondentAccount))) {
        setError('Корреспондентский счёт должен состоять из 20 цифр');
        return;
      }
    }

    // Кто-то изменил организацию после открытия формы (другая вкладка) — предупреждаем
    if (orgToEdit?.id && openedUpdatedAt) {
      const fresh = organizations.find((o) => o.id === orgToEdit.id);
      if (fresh && fresh.updatedAt !== openedUpdatedAt) {
        setError('Организация была изменена в другой вкладке. Обновите карточку и повторите сохранение.');
        return;
      }
    }

    try {
      createOrUpdateOrg(
        {
          id: orgToEdit?.id,
          name: name.trim(),
          shortName: normalizeOrganizationShortName(orgType, shortName),
          orgType,
          inn: inn.trim(),
          phone: phone.trim(),
          email: email.trim(),
          kpp: isIp ? '' : kpp.trim(),
          ogrn: isIp || isBranch ? '' : ogrn.trim(),
          ogrnip: isIp ? ogrnip.trim() : '',
          legalForm,
          legalAddress: legalAddress.trim(),
          actualAddress: actualAddress.trim(),
          homeAddress: homeAddress.trim(),
          director: isIp ? '' : director.trim(),
          directorPosition: isIp ? '' : directorPosition.trim(),
          bankDetails: {
            bank: bank.trim(),
            bik: bik.trim(),
            settlementAccount: account.trim(),
            correspondentAccount: correspondentAccount.trim(),
          },
          parentOrganizationId: isBranch ? parentOrganizationId : '',
          allowNotifications,
        },
        orgToEdit?.id && openedUpdatedAt ? { expectedUpdatedAt: openedUpdatedAt } : undefined
      );

      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось сохранить данные организации в хранилище браузера.'
      );
    }
  };

  const inputClass =
    'w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
  const monoInputClass =
    'w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono';
  const labelClass =
    'block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1';
  const sectionTitleClass =
    'text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 pt-1';

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-none sm:rounded-2xl max-w-6xl w-full h-full sm:h-[94vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">

        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-900 dark:text-slate-100">
                {orgToEdit ? 'Редактирование организации' : 'Добавление организации'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Шаг 1 — выберите тип, шаг 2 — заполните реквизиты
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

        {/* Body Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {error && (
            <div className="flex items-center gap-2 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Шаг 1: Тип организации (аккордеон) */}
          <div>
            <label className={labelClass}>Тип контрагента *</label>
            <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden">
              <button
                type="button"
                disabled={isReadOnly}
                aria-expanded={isOrgTypeAccordionOpen}
                onClick={() => setIsOrgTypeAccordionOpen((prev) => !prev)}
                className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left text-sm font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-800/80 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <span>{ORG_TYPE_LABELS[orgType]}</span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-150 ${
                    isOrgTypeAccordionOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isOrgTypeAccordionOpen && (
                <div className="border-t border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-700/80 bg-slate-50/70 dark:bg-slate-900/40">
                  {ORG_TYPE_BUTTONS.map((t) => {
                    const isSelected = orgType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => {
                          setOrgType(t);
                          setIsOrgTypeAccordionOpen(false);
                        }}
                        className={`w-full px-3.5 py-2 text-left text-sm flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-300 font-semibold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                        }`}
                      >
                        <span>{ORG_TYPE_LABELS[t]}</span>
                        {isSelected && <Check className="w-4 h-4 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Шаг 2: Общие данные */}
          <div>
            <label className={labelClass}>Наименование (полное) *</label>
            <input
              type="text"
              required
              disabled={isReadOnly}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ООО «ПромТехСинтез»"
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>
                {isBranch ? 'ИНН (из головной организации)' : `ИНН * (${isIp ? '12' : '10'} цифр)`}
              </label>
              <input
                type="text"
                required={!isBranch}
                maxLength={isIp ? 12 : 10}
                disabled={isReadOnly || isBranch}
                value={inn}
                onChange={(e) => setInn(e.target.value.replace(/\D/g, ''))}
                placeholder={isIp ? '770812345678' : '7708123456'}
                className={`${monoInputClass} ${isBranch ? 'opacity-70 cursor-not-allowed' : ''}`}
              />
              {isBranch && (
                <p className="text-[11px] text-slate-400 mt-1">
                  ИНН подставится автоматически из головной организации и станет недоступным для редактирования.
                </p>
              )}
            </div>
            <div>
              <label className={labelClass}>Телефон (по желанию)</label>
              <input
                type="text"
                disabled={isReadOnly}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+7 (495) 123-45-67"
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Email (по желанию)</label>
            <input
              type="email"
              disabled={isReadOnly}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="safety@company.ru"
              className={inputClass}
            />
          </div>

          {/* Юридическое лицо */}
          {orgType === 'legal_entity' && (
            <div className="p-4 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-2xl space-y-4">
              <div className={sectionTitleClass}>Реквизиты юридического лица</div>
              <div>
                <label className={labelClass}>Сокращённое наименование</label>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={shortName}
                  onChange={(e) => setShortName(e.target.value)}
                  placeholder="ООО «Вертикаль»"
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>КПП * (9 цифр)</label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={9}
                    disabled={isReadOnly}
                    value={kpp}
                    onChange={(e) => setKpp(e.target.value.replace(/\D/g, ''))}
                    placeholder="770801001"
                    className={monoInputClass}
                  />
                </div>
                <div>
                  <label className={labelClass}>ОГРН * (13 цифр)</label>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={13}
                    disabled={isReadOnly}
                    value={ogrn}
                    onChange={(e) => setOgrn(e.target.value.replace(/\D/g, ''))}
                    placeholder="1027700132195"
                    className={monoInputClass}
                  />
                </div>
              </div>
              <div>
                <label className={labelClass}>Организационно-правовая форма</label>
                <select
                  disabled={isReadOnly}
                  value={legalForm}
                  onChange={(e) => setLegalForm(e.target.value)}
                  className={inputClass}
                >
                  <option value="">— Выберите организационно-правовую форму —</option>
                  {LEGAL_FORM_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Руководитель (если есть)</label>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={director}
                  onChange={(e) => setDirector(e.target.value)}
                  placeholder="Петров П.П."
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Должность руководителя</label>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={directorPosition}
                  onChange={(e) => setDirectorPosition(e.target.value)}
                  placeholder="Генеральный директор"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Юридический адрес (если есть)</label>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={legalAddress}
                  onChange={(e) => setLegalAddress(e.target.value)}
                  placeholder="г. Москва, ул. Промышленная, д. 10"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Фактический адрес (если есть)</label>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={actualAddress}
                  onChange={(e) => setActualAddress(e.target.value)}
                  placeholder="г. Москва, ул. Промышленная, д. 10, стр. 2"
                  className={inputClass}
                />
              </div>
            </div>
          )}

          {/* Индивидуальный предприниматель */}
          {isIp && (
            <div className="p-4 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-2xl space-y-4">
              <div className={sectionTitleClass}>Реквизиты индивидуального предпринимателя</div>
              <div>
                <label className={labelClass}>ОГРНИП * (15 цифр)</label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={15}
                  disabled={isReadOnly}
                  value={ogrnip}
                  onChange={(e) => setOgrnip(e.target.value.replace(/\D/g, ''))}
                  placeholder="304500000012345"
                  className={monoInputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Адрес места жительства</label>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={homeAddress}
                  onChange={(e) => setHomeAddress(e.target.value)}
                  placeholder="г. Курган, ул. Гоголя, д. 109, кв. 35"
                  className={inputClass}
                />
              </div>
              <p className="text-[11px] text-slate-400">
                КПП и ОГРН у ИП не используются. Отдельное поле «Руководитель» не показывается: ИП и есть руководитель.
              </p>
            </div>
          )}

          {/* Филиал */}
          {isBranch && (
            <div className="p-4 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-2xl space-y-4">
              <div className={sectionTitleClass}>Данные филиала</div>
              <div>
                <label className={labelClass}>Головная организация *</label>
                <select
                  required
                  disabled={isReadOnly}
                  value={parentOrganizationId}
                  onChange={(e) => handleParentChange(e.target.value)}
                  className={inputClass}
                >
                  <option value="">— Выберите головную организацию —</option>
                  {parentCandidates.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} (ИНН: {o.inn})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>КПП филиала * (9 цифр)</label>
                <input
                  type="text"
                  required
                  inputMode="numeric"
                  maxLength={9}
                  disabled={isReadOnly}
                  value={kpp}
                  onChange={(e) => setKpp(e.target.value.replace(/\D/g, ''))}
                  placeholder="772901001"
                  className={monoInputClass}
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Укажите КПП филиала — он должен отличаться от КПП головной организации. ОГРН у филиала не указывается.
                </p>
              </div>
            </div>
          )}

          {/* Банковские реквизиты */}
          <div className="p-4 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-2xl space-y-4">
            <div className="flex items-center gap-2">
              <Landmark className="w-3.5 h-3.5 text-blue-500" />
              <div className={sectionTitleClass}>Банковские реквизиты (по желанию, хранятся вместе)</div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Банк</label>
                <input
                  type="text"
                  disabled={isReadOnly}
                  value={bank}
                  onChange={(e) => setBank(e.target.value)}
                  placeholder="ПАО «Сбербанк»"
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>БИК (9 цифр)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={9}
                  disabled={isReadOnly}
                  value={bik}
                  onChange={(e) => setBik(e.target.value.replace(/\D/g, ''))}
                  placeholder="044525225"
                  className={monoInputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Расчётный счёт (20 цифр)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={20}
                  disabled={isReadOnly}
                  value={account}
                  onChange={(e) => setAccount(e.target.value.replace(/\D/g, ''))}
                  placeholder="40702810400000012345"
                  className={monoInputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Корреспондентский счёт (20 цифр)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={20}
                  disabled={isReadOnly}
                  value={correspondentAccount}
                  onChange={(e) => setCorrespondentAccount(e.target.value.replace(/\D/g, ''))}
                  placeholder="30101810400000000225"
                  className={monoInputClass}
                />
              </div>
            </div>
          </div>

          <div className="pt-1">
            <label className="flex items-center gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                disabled={isReadOnly}
                checked={allowNotifications}
                onChange={(e) => setAllowNotifications(e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
              />
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Разрешить отправку автоматических уведомлений об истечении экспертиз и документов
              </span>
            </label>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
            <PearlButton variant="secondary" size="md" onClick={onClose}>
              Отмена
            </PearlButton>
            {!isReadOnly && (
              <PearlButton type="submit" variant="primary" size="md">
                {orgToEdit ? 'Сохранить' : 'Добавить организацию'}
              </PearlButton>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
