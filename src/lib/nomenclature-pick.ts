import type { ExpertiseType, NomenclatureItem } from '../types';

/**
 * Подбирает позицию номенклатуры для выдачи номера заключения:
 * сначала активная позиция ЭПБ с типом объекта в docType, затем любая
 * активная позиция ЭПБ, затем первая активная позиция.
 */
export const pickNomenclatureForExpertise = (
  items: NomenclatureItem[],
  type: ExpertiseType
): NomenclatureItem | undefined => {
  const active = items.filter((item) => item.status === 'active');
  const expertiseItems = active.filter(
    (item) => item.taskType === 'expertiza_pb'
  );
  const typeMark = `(${type.toUpperCase()})`;

  return (
    expertiseItems.find((item) =>
      item.docType.trim().toUpperCase().endsWith(typeMark)
    ) ||
    expertiseItems[0] ||
    active[0]
  );
};
