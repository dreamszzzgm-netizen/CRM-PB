import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  ChevronDown,
  Cpu,
  Edit2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  HazardObject,
  OpoBuildingStructure,
  OpoTechnicalDevice,
  TechnicalDeviceNumberType,
} from '../../types';
import {
  removeBuildingStructure,
  removeTechnicalDevice,
  setTechnicalDeviceNumberType,
  TECHNICAL_DEVICE_NUMBER_LABELS,
  TECHNICAL_DEVICE_NUMBER_SHORT_LABELS,
  upsertBuildingStructure,
  upsertTechnicalDevice,
} from '../../lib/opo-assets';
import { PearlButton } from '../ui/pearl-button';

export type OpoAssetSection = 'devices' | 'buildings';

interface OpoAssetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  opo: HazardObject | null;
  initialSection: OpoAssetSection;
  isReadOnly: boolean;
  onSaveOpo: (
    opo: Partial<HazardObject> & { organizationId: string; name: string }
  ) => HazardObject;
  onNotify?: (title: string) => void;
}

export const OpoAssetsModal: React.FC<OpoAssetsModalProps> = ({
  isOpen,
  onClose,
  opo,
  initialSection,
  isReadOnly,
  onSaveOpo,
  onNotify,
}) => {
  const [activeSection, setActiveSection] = useState<OpoAssetSection>(initialSection);
  const [searchQuery, setSearchQuery] = useState('');

  // Технические устройства — форма
  const [isDeviceFormOpen, setIsDeviceFormOpen] = useState(false);
  const [editingDeviceId, setEditingDeviceId] = useState<string | null>(null);
  const [devName, setDevName] = useState('');
  const [devBrandModel, setDevBrandModel] = useState('');
  const [devNumberType, setDevNumberType] = useState<TechnicalDeviceNumberType>('factory');
  const [devNumberValue, setDevNumberValue] = useState('');
  const [devRegNumber, setDevRegNumber] = useState('');
  const [devCharacteristics, setDevCharacteristics] = useState('');
  const [devManufactureYear, setDevManufactureYear] = useState('');
  const [devCommissioningYear, setDevCommissioningYear] = useState('');
  const [isFormNumberAccordionOpen, setIsFormNumberAccordionOpen] = useState(false);
  const [openRowNumberAccordionId, setOpenRowNumberAccordionId] = useState<string | null>(null);

  // Здания и сооружения — форма
  const [isBuildingFormOpen, setIsBuildingFormOpen] = useState(false);
  const [editingBuildingId, setEditingBuildingId] = useState<string | null>(null);
  const [bldName, setBldName] = useState('');
  const [bldArea, setBldArea] = useState('');
  const [bldWidth, setBldWidth] = useState('');
  const [bldLength, setBldLength] = useState('');
  const [bldHeight, setBldHeight] = useState('');
  const [bldConstructionYear, setBldConstructionYear] = useState('');
  const [bldCommissioningYear, setBldCommissioningYear] = useState('');
  const [bldCadastralNumber, setBldCadastralNumber] = useState('');

  useEffect(() => {
    if (isOpen) {
      setActiveSection(initialSection);
      setSearchQuery('');
      setIsDeviceFormOpen(false);
      setEditingDeviceId(null);
      setIsFormNumberAccordionOpen(false);
      setOpenRowNumberAccordionId(null);
      setIsBuildingFormOpen(false);
      setEditingBuildingId(null);
    }
  }, [isOpen, opo?.id, initialSection]);

  const devices = useMemo(() => opo?.technicalDevices || [], [opo?.technicalDevices]);
  const buildings = useMemo(() => opo?.buildingsStructures || [], [opo?.buildingsStructures]);

  const filteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return devices;
    return devices.filter((d) =>
      [
        d.name,
        d.brandModel,
        d.numberValue,
        d.regNumber,
        d.characteristics,
        d.manufactureYear,
        d.commissioningYear,
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q))
    );
  }, [devices, searchQuery]);

  const filteredBuildings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return buildings;
    return buildings.filter((b) =>
      [
        b.name,
        b.area,
        b.width,
        b.length,
        b.height,
        b.constructionYear,
        b.commissioningYear,
        b.cadastralNumber,
      ]
        .filter(Boolean)
        .some((val) => String(val).toLowerCase().includes(q))
    );
  }, [buildings, searchQuery]);

  if (!isOpen || !opo) return null;

  const resetDeviceForm = () => {
    setEditingDeviceId(null);
    setDevName('');
    setDevBrandModel('');
    setDevNumberType('factory');
    setDevNumberValue('');
    setDevRegNumber('');
    setDevCharacteristics('');
    setDevManufactureYear('');
    setDevCommissioningYear('');
    setIsFormNumberAccordionOpen(false);
  };

  const resetBuildingForm = () => {
    setEditingBuildingId(null);
    setBldName('');
    setBldArea('');
    setBldWidth('');
    setBldLength('');
    setBldHeight('');
    setBldConstructionYear('');
    setBldCommissioningYear('');
    setBldCadastralNumber('');
  };

  const handleOpenNewDevice = () => {
    resetDeviceForm();
    setIsDeviceFormOpen(true);
  };

  const handleEditDevice = (device: OpoTechnicalDevice) => {
    setEditingDeviceId(device.id);
    setDevName(device.name);
    setDevBrandModel(device.brandModel || '');
    setDevNumberType(device.numberType || 'factory');
    setDevNumberValue(device.numberValue || '');
    setDevRegNumber(device.regNumber || '');
    setDevCharacteristics(device.characteristics || '');
    setDevManufactureYear(device.manufactureYear || '');
    setDevCommissioningYear(device.commissioningYear || '');
    setIsFormNumberAccordionOpen(false);
    setIsDeviceFormOpen(true);
  };

  const handleSaveDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!devName.trim()) return;
    const nextDevices = upsertTechnicalDevice(devices, {
      id: editingDeviceId || undefined,
      name: devName,
      brandModel: devBrandModel,
      numberType: devNumberType,
      numberValue: devNumberValue,
      regNumber: devRegNumber,
      characteristics: devCharacteristics,
      manufactureYear: devManufactureYear,
      commissioningYear: devCommissioningYear,
    });
    onSaveOpo({
      ...opo,
      technicalDevices: nextDevices,
    });
    onNotify?.(editingDeviceId ? 'Техническое устройство обновлено' : 'Техническое устройство добавлено');
    setIsDeviceFormOpen(false);
    resetDeviceForm();
  };

  const handleChangeDeviceNumberType = (
    deviceId: string,
    numberType: TechnicalDeviceNumberType
  ) => {
    const nextDevices = setTechnicalDeviceNumberType(devices, deviceId, numberType);
    onSaveOpo({
      ...opo,
      technicalDevices: nextDevices,
    });
    setOpenRowNumberAccordionId(null);
    onNotify?.(`Установлен тип: ${TECHNICAL_DEVICE_NUMBER_LABELS[numberType]}`);
  };

  const handleDeleteDevice = (deviceId: string) => {
    const nextDevices = removeTechnicalDevice(devices, deviceId);
    onSaveOpo({
      ...opo,
      technicalDevices: nextDevices,
    });
    if (editingDeviceId === deviceId) {
      setIsDeviceFormOpen(false);
      resetDeviceForm();
    }
    onNotify?.('Техническое устройство удалено');
  };

  const handleOpenNewBuilding = () => {
    resetBuildingForm();
    setIsBuildingFormOpen(true);
  };

  const handleEditBuilding = (building: OpoBuildingStructure) => {
    setEditingBuildingId(building.id);
    setBldName(building.name);
    setBldArea(building.area || '');
    setBldWidth(building.width || '');
    setBldLength(building.length || '');
    setBldHeight(building.height || '');
    setBldConstructionYear(building.constructionYear || '');
    setBldCommissioningYear(building.commissioningYear || '');
    setBldCadastralNumber(building.cadastralNumber || '');
    setIsBuildingFormOpen(true);
  };

  const handleSaveBuilding = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bldName.trim()) return;
    const nextBuildings = upsertBuildingStructure(buildings, {
      id: editingBuildingId || undefined,
      name: bldName,
      area: bldArea,
      width: bldWidth,
      length: bldLength,
      height: bldHeight,
      constructionYear: bldConstructionYear,
      commissioningYear: bldCommissioningYear,
      cadastralNumber: bldCadastralNumber,
    });
    onSaveOpo({
      ...opo,
      buildingsStructures: nextBuildings,
    });
    onNotify?.(
      editingBuildingId ? 'Здание / сооружение обновлено' : 'Здание / сооружение добавлено'
    );
    setIsBuildingFormOpen(false);
    resetBuildingForm();
  };

  const handleDeleteBuilding = (buildingId: string) => {
    const nextBuildings = removeBuildingStructure(buildings, buildingId);
    onSaveOpo({
      ...opo,
      buildingsStructures: nextBuildings,
    });
    if (editingBuildingId === buildingId) {
      setIsBuildingFormOpen(false);
      resetBuildingForm();
    }
    onNotify?.('Здание / сооружение удалено');
  };

  const handleSwitchSection = (section: OpoAssetSection) => {
    setActiveSection(section);
    setSearchQuery('');
    setOpenRowNumberAccordionId(null);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-2 sm:p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-6xl w-full max-h-[88vh] min-h-[420px] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-[#0358A1] dark:text-sky-400">
                ОПО · {opo.hazardClass} класс
              </span>
              {opo.regNumber && (
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  · Рег. № {opo.regNumber}
                </span>
              )}
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
              {opo.name}
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="pearl-btn pearl-btn-secondary h-8 w-8 p-0 rounded-lg shrink-0"
            aria-label="Закрыть окно состава ОПО"
          >
            <X className="w-4 h-4 relative z-10" />
          </button>
        </div>

        {/* Section Tabs & Actions */}
        <div className="px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => handleSwitchSection('devices')}
              className={`py-2.5 px-3 border-b-2 text-[13px] font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === 'devices'
                  ? 'border-[#0358A1] text-[#0358A1] dark:text-sky-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Cpu className="w-4 h-4" />
              <span>Технические устройства</span>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                ({devices.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchSection('buildings')}
              className={`py-2.5 px-3 border-b-2 text-[13px] font-semibold transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                activeSection === 'buildings'
                  ? 'border-[#0358A1] text-[#0358A1] dark:text-sky-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Здания и сооружения</span>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                ({buildings.length})
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 py-2 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск по списку..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-none w-44 sm:w-56"
              />
            </div>

            {!isReadOnly && activeSection === 'devices' && !isDeviceFormOpen && (
              <PearlButton
                variant="primary"
                size="xs"
                onClick={handleOpenNewDevice}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Добавить ТУ
              </PearlButton>
            )}

            {!isReadOnly && activeSection === 'buildings' && !isBuildingFormOpen && (
              <PearlButton
                variant="primary"
                size="xs"
                onClick={handleOpenNewBuilding}
                icon={<Plus className="w-3.5 h-3.5" />}
              >
                Добавить здание
              </PearlButton>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 p-6 overflow-y-auto bg-slate-50/50 dark:bg-slate-900/30 space-y-4">
          {/* SECTION 1: ТЕХНИЧЕСКИЕ УСТРОЙСТВА */}
          {activeSection === 'devices' && (
            <>
              {isDeviceFormOpen && (
                <form
                  onSubmit={handleSaveDevice}
                  className="p-4 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-2xl space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                      {editingDeviceId
                        ? 'Редактирование технического устройства'
                        : 'Новое техническое устройство'}
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Наименование *
                      </label>
                      <input
                        type="text"
                        required
                        value={devName}
                        onChange={(e) => setDevName(e.target.value)}
                        placeholder="Сосуд, работающий под давлением"
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Марка, модель
                      </label>
                      <input
                        type="text"
                        value={devBrandModel}
                        onChange={(e) => setDevBrandModel(e.target.value)}
                        placeholder="РГС-50 / КС-45717К"
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    {/* Ячейка Зав. № с аккордеоном выбора Зав. № либо Инвентарный номер */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11px] font-semibold text-slate-500 uppercase">
                          {TECHNICAL_DEVICE_NUMBER_LABELS[devNumberType]}
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsFormNumberAccordionOpen((prev) => !prev)}
                          aria-expanded={isFormNumberAccordionOpen}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0358A1] dark:text-sky-400 hover:underline cursor-pointer"
                        >
                          <span>Выбор типа номера</span>
                          <ChevronDown
                            className={`w-3.5 h-3.5 transition-transform duration-150 ${
                              isFormNumberAccordionOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>

                      {isFormNumberAccordionOpen && (
                        <div className="mb-2 border border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50 dark:bg-slate-800/70 divide-y divide-slate-200 dark:divide-slate-700 overflow-hidden">
                          {(['factory', 'inventory'] as TechnicalDeviceNumberType[]).map(
                            (option) => (
                              <button
                                key={option}
                                type="button"
                                onClick={() => {
                                  setDevNumberType(option);
                                  setIsFormNumberAccordionOpen(false);
                                }}
                                className={`w-full px-3 py-1.5 text-xs text-left flex items-center justify-between cursor-pointer transition-colors ${
                                  devNumberType === option
                                    ? 'bg-blue-50 dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-300 font-semibold'
                                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                              >
                                <span>{TECHNICAL_DEVICE_NUMBER_LABELS[option]}</span>
                                {devNumberType === option && (
                                  <span className="text-[11px]">Выбрано</span>
                                )}
                              </button>
                            )
                          )}
                        </div>
                      )}

                      <input
                        type="text"
                        value={devNumberValue}
                        onChange={(e) => setDevNumberValue(e.target.value)}
                        placeholder={
                          devNumberType === 'factory' ? 'Зав. № 01458' : 'Инв. № 000412'
                        }
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Рег. №
                      </label>
                      <input
                        type="text"
                        value={devRegNumber}
                        onChange={(e) => setDevRegNumber(e.target.value)}
                        placeholder="№ 77-04812"
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Год изготовления
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={devManufactureYear}
                        onChange={(e) => setDevManufactureYear(e.target.value)}
                        placeholder="2018"
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Год ввода в эксплуатацию
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={devCommissioningYear}
                        onChange={(e) => setDevCommissioningYear(e.target.value)}
                        placeholder="2019"
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Характеристики
                      </label>
                      <input
                        type="text"
                        value={devCharacteristics}
                        onChange={(e) => setDevCharacteristics(e.target.value)}
                        placeholder="P=1.6 МПа, V=25 м³"
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <PearlButton
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        setIsDeviceFormOpen(false);
                        resetDeviceForm();
                      }}
                    >
                      Отмена
                    </PearlButton>
                    <PearlButton type="submit" variant="primary" size="xs">
                      Сохранить устройство
                    </PearlButton>
                  </div>
                </form>
              )}

              {devices.length === 0 && !isDeviceFormOpen ? (
                <div className="p-8 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                  <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Технические устройства не добавлены
                  </div>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Внесите технические устройства ОПО с заводскими или инвентарными номерами, регистрационными номерами, характеристиками и годами эксплуатации.
                  </p>
                  {!isReadOnly && (
                    <PearlButton
                      variant="primary"
                      size="xs"
                      onClick={handleOpenNewDevice}
                      icon={<Plus className="w-3.5 h-3.5" />}
                    >
                      Добавить техническое устройство
                    </PearlButton>
                  )}
                </div>
              ) : filteredDevices.length === 0 && !isDeviceFormOpen ? (
                <div className="p-6 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs text-slate-400">
                  По запросу «{searchQuery}» технические устройства не найдены
                </div>
              ) : (
                filteredDevices.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <th className="py-2.5 px-3">Наименование</th>
                            <th className="py-2.5 px-3">Марка, модель</th>
                            <th className="py-2.5 px-3 min-w-[170px]">Зав. № / Инв. №</th>
                            <th className="py-2.5 px-3">Рег. №</th>
                            <th className="py-2.5 px-3">Характеристики</th>
                            <th className="py-2.5 px-3 whitespace-nowrap">Год изг.</th>
                            <th className="py-2.5 px-3 whitespace-nowrap">Ввод в экспл.</th>
                            {!isReadOnly && <th className="py-2.5 px-3 text-right">Действия</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {filteredDevices.map((device) => {
                            const isRowAccOpen = openRowNumberAccordionId === device.id;
                            const numType = device.numberType || 'factory';
                            return (
                              <tr
                                key={device.id}
                                className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 align-top"
                              >
                                <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100">
                                  {device.name}
                                </td>
                                <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                                  {device.brandModel || '—'}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <span className="text-[10px] font-semibold uppercase text-slate-400 mr-1.5">
                                          {TECHNICAL_DEVICE_NUMBER_SHORT_LABELS[numType]}:
                                        </span>
                                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                                          {device.numberValue || '—'}
                                        </span>
                                      </div>
                                      {!isReadOnly && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setOpenRowNumberAccordionId((prev) =>
                                              prev === device.id ? null : device.id
                                            )
                                          }
                                          aria-expanded={isRowAccOpen}
                                          className="p-1 rounded-md text-slate-400 hover:text-[#0358A1] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                                          title="Выбрать Зав. № или Инвентарный номер"
                                        >
                                          <ChevronDown
                                            className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                              isRowAccOpen ? 'rotate-180' : ''
                                            }`}
                                          />
                                        </button>
                                      )}
                                    </div>

                                    {isRowAccOpen && !isReadOnly && (
                                      <div className="border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-800/70 divide-y divide-slate-200 dark:divide-slate-700 overflow-hidden">
                                        {(
                                          ['factory', 'inventory'] as TechnicalDeviceNumberType[]
                                        ).map((option) => (
                                          <button
                                            key={option}
                                            type="button"
                                            onClick={() =>
                                              handleChangeDeviceNumberType(device.id, option)
                                            }
                                            className={`w-full px-2.5 py-1 text-[11px] text-left flex items-center justify-between cursor-pointer transition-colors ${
                                              numType === option
                                                ? 'bg-blue-50 dark:bg-blue-950/60 text-[#0358A1] dark:text-sky-300 font-semibold'
                                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                            }`}
                                          >
                                            <span>{TECHNICAL_DEVICE_NUMBER_LABELS[option]}</span>
                                            {numType === option && <span>✓</span>}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                  {device.regNumber || '—'}
                                </td>
                                <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 max-w-[240px]">
                                  {device.characteristics || '—'}
                                </td>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                  {device.manufactureYear || '—'}
                                </td>
                                <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                  {device.commissioningYear || '—'}
                                </td>
                                {!isReadOnly && (
                                  <td className="py-2.5 px-3">
                                    <div className="flex items-center justify-end gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleEditDevice(device)}
                                        className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-blue-600"
                                        title="Редактировать"
                                      >
                                        <Edit2 className="w-3.5 h-3.5 relative z-10" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteDevice(device.id)}
                                        className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-rose-600"
                                        title="Удалить"
                                      >
                                        <Trash2 className="w-3.5 h-3.5 relative z-10" />
                                      </button>
                                    </div>
                                  </td>
                                )}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              )}
            </>
          )}

          {/* SECTION 2: ЗДАНИЯ И СООРУЖЕНИЯ */}
          {activeSection === 'buildings' && (
            <>
              {isBuildingFormOpen && (
                <form
                  onSubmit={handleSaveBuilding}
                  className="p-4 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-2xl space-y-3"
                >
                  <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                    {editingBuildingId
                      ? 'Редактирование здания / сооружения'
                      : 'Новое здание или сооружение'}
                  </h4>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Наименование *
                      </label>
                      <input
                        type="text"
                        required
                        value={bldName}
                        onChange={(e) => setBldName(e.target.value)}
                        placeholder="Здание котельной / Дымовая труба"
                        className="w-full px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Кадастровый номер
                      </label>
                      <input
                        type="text"
                        value={bldCadastralNumber}
                        onChange={(e) => setBldCadastralNumber(e.target.value)}
                        placeholder="77:01:0004012:104"
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Площадь, м²
                      </label>
                      <input
                        type="text"
                        value={bldArea}
                        onChange={(e) => setBldArea(e.target.value)}
                        placeholder="450"
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Ширина, м
                      </label>
                      <input
                        type="text"
                        value={bldWidth}
                        onChange={(e) => setBldWidth(e.target.value)}
                        placeholder="15"
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Длина, м
                      </label>
                      <input
                        type="text"
                        value={bldLength}
                        onChange={(e) => setBldLength(e.target.value)}
                        placeholder="30"
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Высота, м
                      </label>
                      <input
                        type="text"
                        value={bldHeight}
                        onChange={(e) => setBldHeight(e.target.value)}
                        placeholder="8.5"
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Год постройки
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={bldConstructionYear}
                        onChange={(e) => setBldConstructionYear(e.target.value)}
                        placeholder="2015"
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                        Год ввода в экспл.
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={bldCommissioningYear}
                        onChange={(e) => setBldCommissioningYear(e.target.value)}
                        placeholder="2016"
                        className="w-full px-3 py-1.5 text-sm font-mono tabular-nums rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <PearlButton
                      variant="secondary"
                      size="xs"
                      onClick={() => {
                        setIsBuildingFormOpen(false);
                        resetBuildingForm();
                      }}
                    >
                      Отмена
                    </PearlButton>
                    <PearlButton type="submit" variant="primary" size="xs">
                      Сохранить здание
                    </PearlButton>
                  </div>
                </form>
              )}

              {buildings.length === 0 && !isBuildingFormOpen ? (
                <div className="p-8 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl space-y-3">
                  <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    Здания и сооружения не добавлены
                  </div>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Внесите здания и сооружения ОПО с габаритами (площадь, ширина, длина, высота), годами постройки и ввода в эксплуатацию, а также кадастровым номером.
                  </p>
                  {!isReadOnly && (
                    <PearlButton
                      variant="primary"
                      size="xs"
                      onClick={handleOpenNewBuilding}
                      icon={<Plus className="w-3.5 h-3.5" />}
                    >
                      Добавить здание / сооружение
                    </PearlButton>
                  )}
                </div>
              ) : filteredBuildings.length === 0 && !isBuildingFormOpen ? (
                <div className="p-6 text-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-xs text-slate-400">
                  По запросу «{searchQuery}» здания и сооружения не найдены
                </div>
              ) : (
                filteredBuildings.length > 0 && (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            <th className="py-2.5 px-3">Наименование</th>
                            <th className="py-2.5 px-3 whitespace-nowrap">Площадь</th>
                            <th className="py-2.5 px-3 whitespace-nowrap">Ширина</th>
                            <th className="py-2.5 px-3 whitespace-nowrap">Длина</th>
                            <th className="py-2.5 px-3 whitespace-nowrap">Высота</th>
                            <th className="py-2.5 px-3 whitespace-nowrap">Год постр.</th>
                            <th className="py-2.5 px-3 whitespace-nowrap">Ввод в экспл.</th>
                            <th className="py-2.5 px-3">Кадастровый номер</th>
                            {!isReadOnly && <th className="py-2.5 px-3 text-right">Действия</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {filteredBuildings.map((building) => (
                            <tr
                              key={building.id}
                              className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                            >
                              <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-slate-100">
                                {building.name}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {building.area || '—'}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {building.width || '—'}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {building.length || '—'}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {building.height || '—'}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {building.constructionYear || '—'}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {building.commissioningYear || '—'}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {building.cadastralNumber || '—'}
                              </td>
                              {!isReadOnly && (
                                <td className="py-2.5 px-3">
                                  <div className="flex items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleEditBuilding(building)}
                                      className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-blue-600"
                                      title="Редактировать"
                                    >
                                      <Edit2 className="w-3.5 h-3.5 relative z-10" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteBuilding(building.id)}
                                      className="pearl-btn pearl-btn-secondary h-7 w-7 p-0 rounded-lg hover:text-rose-600"
                                      title="Удалить"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 relative z-10" />
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-end">
          <PearlButton variant="secondary" size="sm" onClick={onClose}>
            Закрыть
          </PearlButton>
        </div>
      </div>
    </div>
  );
};
