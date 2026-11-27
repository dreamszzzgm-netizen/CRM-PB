import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { Organization, LEGAL_FORM_OPTIONS } from '../../types';
import { Building2, X, AlertCircle } from 'lucide-react';

interface OrganizationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  orgToEdit?: Organization | null;
}

export const OrganizationDialog: React.FC<OrganizationDialogProps> = ({
  isOpen,
  onClose,
  orgToEdit,
}) => {
  const { createOrUpdateOrg, currentUser } = useApp();

  const [name, setName] = useState('');
  const [legalForm, setLegalForm] = useState('');
  const [inn, setInn] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [allowNotifications, setAllowNotifications] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (orgToEdit) {
      setName(orgToEdit.name);
      setLegalForm(orgToEdit.legalForm || '');
      setInn(orgToEdit.inn);
      setPhone(orgToEdit.phone || '');
      setEmail(orgToEdit.email || '');
      setAddress(orgToEdit.address || '');
      setContactPerson(orgToEdit.contactPerson || '');
      setAllowNotifications(orgToEdit.allowNotifications ?? true);
    } else {
      setName('');
      setLegalForm('');
      setInn('');
      setPhone('');
      setEmail('');
      setAddress('');
      setContactPerson('');
      setAllowNotifications(true);
    }
    setError('');
  }, [orgToEdit, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Укажите наименование организации');
      return;
    }
    if (!inn.trim()) {
      setError('Укажите ИНН организации');
      return;
    }
    if (inn.length < 10 || inn.length > 12 || isNaN(Number(inn))) {
      setError('ИНН должен состоять из 10 или 12 цифр');
      return;
    }

    createOrUpdateOrg({
      id: orgToEdit?.id,
      name: name.trim(),
      legalForm: legalForm || '',
      inn: inn.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      contactPerson: contactPerson.trim(),
      allowNotifications,
    });

    onClose();
  };

  const isReadOnly = currentUser.role === 'viewer';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-lg text-slate-900 dark:text-slate-100">
                {orgToEdit ? 'Редактирование организации' : 'Добавление организации'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Учёт эксплуатирующей организации ОПО
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="flex items-center gap-2 p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl text-sm">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
              Наименование предприятия / организации *
            </label>
            <input
              type="text"
              required
              disabled={isReadOnly}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="ООО «ПромТехСинтез»"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
              Организационно-правовая форма
            </label>
            <select
              disabled={isReadOnly}
              value={legalForm}
              onChange={(e) => setLegalForm(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">— Выберите организационно-правовую форму —</option>
              {LEGAL_FORM_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                ИНН * (10 или 12 цифр)
              </label>
              <input
                type="text"
                required
                maxLength={12}
                disabled={isReadOnly}
                value={inn}
                onChange={(e) => setInn(e.target.value.replace(/\D/g, ''))}
                placeholder="7708123456"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                Контактный телефон
              </label>
              <input
                type="text"
                disabled={isReadOnly}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+7 (495) 123-45-67"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                Электронная почта (Email)
              </label>
              <input
                type="email"
                disabled={isReadOnly}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="safety@company.ru"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
                Контактное лицо (ФИО, должность)
              </label>
              <input
                type="text"
                disabled={isReadOnly}
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Иванов И.И., Главный инженер"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
              Юридический / фактический адрес
            </label>
            <input
              type="text"
              disabled={isReadOnly}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="г. Москва, ул. Промышленная, д. 10"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="pt-2">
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
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
            >
              Отмена
            </button>
            {!isReadOnly && (
              <button
                type="submit"
                className="px-5 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-500 rounded-xl shadow-sm transition-colors"
              >
                {orgToEdit ? 'Сохранить изменения' : 'Добавить организацию'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
