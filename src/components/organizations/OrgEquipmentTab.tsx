import React, { useMemo, useState } from 'react';
import type { EquipmentHistoryEntry, EquipmentItem, HazardObject, Organization } from '../../types';
import { PearlButton } from '../ui/pearl-button';
import { Cpu, Edit2, History, Plus, Trash2 } from 'lucide-react';

interface OrgEquipmentTabProps {
  org: Organization;
  orgOpos: HazardObject[];
  orgEquipment: EquipmentItem[];
  isReadOnly: boolean;
  onSaveEquipment: (
    eq: Partial<EquipmentItem> & { organizationId: string; name: string; factoryNumber: string }
  ) => EquipmentItem;
  onDeleteEquipment: (id: string) => void;
}

const EVENT_TYPE_LABELS: Record<EquipmentHistoryEntry['eventType'], string> = {
  commissioning: 'Ввод в эксплуатацию',
  epb: 'ЭПБ',
  repair: 'Ремонт / модернизация',
  inspection: 'Техническое освидетельствование',
  intake: 'Загрузка из документа',
  other: 'Прочее',
};

export const OrgEquipmentTab: React.FC<OrgEquipmentTabProps> = ({
  org,
  orgOpos,
  orgEquipment,
  isReadOnly,
  onSaveEquipment,
  onDeleteEquipment,
}) => {
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [equipmentType, setEquipmentType] = useState('');
  const [brandModel, setBrandModel] = useState('');
  const [factoryNumber, setFactoryNumber] = useState('');
  const [regNumber, setRegNumber] = useState('');
  const [opoId, setOpoId] = useState('');
  const [manufactureYear, setManufactureYear] = useState('');
  const [commissioningDate, setCommissioningDate] = useState('');
  const [passportCharacteristics, setPassportCharacteristics] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const opoNameById = useMemo(
    () => new Map(orgOpos.map((o) => [o.id, `${o.name}${o.regNumber ? ` (${o.regNumber})` : ''}`])),
    [orgOpos]
  );

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setEquipmentType('');
    setBrandModel('');
    setFactoryNumber('');
    setRegNumber('');
    setOpoId('');
    setManufactureYear('');
    setCommissioningDate('');
    setPassportCharacteristics('');
  };

  const handleEdit = (item: EquipmentItem) => {
    setEditingId(item.id);
    setName(item.name);
    setEquipmentType(item.equipmentType || '');
    setBrandModel(item.brandModel || '');
    setFactoryNumber(item.factoryNumber);
    setRegNumber(item.regNumber || '');
    setOpoId(item.hazardObjectId || '');
    setManufactureYear(item.manufactureYear || '');
    setCommissioningDate(item.commissioningDate || '');
    setPassportCharacteristics(item.passportCharacteristics || '');
    setIsFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !factoryNumber.trim()) return;
    onSaveEquipment({
      id: editingId || undefined,
      organizationId: org.id,
      hazardObjectId: opoId || undefined,
      name: name.trim(),
      equipmentType: equipmentType.trim() || undefined,
      brandModel: brandModel.trim() || undefined,
      factoryNumber: factoryNumber.trim(),
      regNumber: regNumber.trim() || undefined,
      manufactureYear: manufactureYear.trim() || undefined,
      commissioningDate: commissioningDate.trim() || undefined,
      passportCharacteristics: passportCharacteristics.trim() || undefined,
    });
    setIsFormOpen(false);
    resetForm();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">
            Реестр оборудования и технических устройств ({orgEquipment.length})
          </h3>
          <p className="text-xs text-slate-500">
            Паспортные характеристики, заводские номера и история эксплуатации в разрезе ОПО
          </p>
        </div>

        {!isReadOnly && !org.archived && !isFormOpen && (
          <PearlButton
            variant="primary"
            size="xs"
            onClick={() => {
              resetForm();
              setIsFormOpen(true);
            }}
            icon={<Plus className="w-3.5 h-3.5" />}
          >
            Добавить оборудование
          </PearlButton>
        )}
      </div>

      {isFormOpen && (
        <form
          onSubmit={handleSubmit}
          className="p-4 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-2xl space-y-3 shadow-md"
        >
          <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
            {editingId ? 'Редактирование карточки оборудования' : 'Новое оборудование'}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Наименование *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Сосуд под давлением / Кран мостовой"
                className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Заводской номер *
              </label>
              <input
                type="text"
                required
                value={factoryNumber}
                onChange={(e) => setFactoryNumber(e.target.value)}
                placeholder="№ 4589-2019"
                className="w-full px-3 py-1.5 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Тип / вид оборудования
              </label>
              <input
                type="text"
                value={equipmentType}
                onChange={(e) => setEquipmentType(e.target.value)}
                className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Марка / модель
              </label>
              <input
                type="text"
                value={brandModel}
                onChange={(e) => setBrandModel(e.target.value)}
                className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Объект ОПО
              </label>
              <select
                value={opoId}
                onChange={(e) => setOpoId(e.target.value)}
                className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="">Без привязки к ОПО</option>
                {orgOpos.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({o.regNumber || 'б/н'})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Рег. №
                </label>
                <input
                  type="text"
                  value={regNumber}
                  onChange={(e) => setRegNumber(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Год вып.
                </label>
                <input
                  type="text"
                  value={manufactureYear}
                  onChange={(e) => setManufactureYear(e.target.value)}
                  placeholder="2019"
                  className="w-full px-2.5 py-1.5 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Ввод в экспл.
                </label>
                <input
                  type="date"
                  value={commissioningDate}
                  onChange={(e) => setCommissioningDate(e.target.value)}
                  className="w-full px-2 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
              Паспортные характеристики
            </label>
            <textarea
              rows={2}
              value={passportCharacteristics}
              onChange={(e) => setPassportCharacteristics(e.target.value)}
              placeholder="Рабочее давление 1,6 МПа, объём 25 м³, сталь 09Г2С…"
              className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <div className="flex justify-end gap-2">
            <PearlButton
              variant="secondary"
              size="xs"
              onClick={() => {
                setIsFormOpen(false);
                resetForm();
              }}
            >
              Отмена
            </PearlButton>
            <PearlButton type="submit" variant="primary" size="xs">
              Сохранить
            </PearlButton>
          </div>
        </form>
      )}

      {orgEquipment.length === 0 ? (
        <div className="p-6 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-400 text-sm">
          Оборудование пока не добавлено. Оно может создаваться автоматически при распознавании паспортов и ЭПБ.
        </div>
      ) : (
        <div className="space-y-3">
          {orgEquipment.map((item) => {
            const isExpanded = expandedHistoryId === item.id;
            return (
              <div
                key={item.id}
                className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-2.5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Cpu className="w-4 h-4 text-[#0358A1] shrink-0" />
                      <span className="font-bold text-sm text-slate-900 dark:text-slate-100">
                        {item.name}
                      </span>
                      <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                        Зав. № {item.factoryNumber}
                      </span>
                      {item.regNumber && (
                        <span className="font-mono text-xs px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-300">
                          Уч. № {item.regNumber}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 flex flex-wrap gap-3">
                      {item.brandModel && <span>Модель: {item.brandModel}</span>}
                      {item.equipmentType && <span>Вид: {item.equipmentType}</span>}
                      {item.hazardObjectId && (
                        <span>ОПО: {opoNameById.get(item.hazardObjectId) || item.hazardObjectId}</span>
                      )}
                      {item.manufactureYear && <span>Год изг.: {item.manufactureYear}</span>}
                      {item.commissioningDate && <span>Ввод: {item.commissioningDate}</span>}
                    </div>
                    {item.passportCharacteristics && (
                      <div className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 rounded-lg">
                        {item.passportCharacteristics}
                      </div>
                    )}
                  </div>

                  {!isReadOnly && !org.archived && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEdit(item)}
                        className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg"
                        title="Редактировать"
                      >
                        <Edit2 className="w-3.5 h-3.5 relative z-10" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEquipment(item.id)}
                        className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-rose-600"
                        title="Удалить"
                      >
                        <Trash2 className="w-3.5 h-3.5 relative z-10" />
                      </button>
                    </div>
                  )}
                </div>

                {item.history.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setExpandedHistoryId(isExpanded ? null : item.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0358A1] dark:text-sky-400 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>История эксплуатации ({item.history.length})</span>
                    </button>
                    {isExpanded && (
                      <div className="mt-2 space-y-1.5 pl-3 border-l-2 border-[#DFE6ED] dark:border-slate-700">
                        {item.history.map((h) => (
                          <div key={h.id} className="text-xs text-slate-600 dark:text-slate-300">
                            <span className="font-mono font-semibold">{h.date}</span> ·{' '}
                            <span className="font-semibold">{EVENT_TYPE_LABELS[h.eventType]}</span>:{' '}
                            {h.description}
                            {h.documentNumber ? ` (док. ${h.documentNumber})` : ''}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
