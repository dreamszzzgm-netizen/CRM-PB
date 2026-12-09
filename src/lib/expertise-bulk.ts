import type { Expertise } from '../types';
import type { ExpertiseUnifiedRow } from './expertise-unified';

export function pruneSelectedRowKeys(
  selectedKeys: string[],
  visibleRows: ReadonlyArray<Pick<ExpertiseUnifiedRow, 'key'>>
): string[] {
  if (selectedKeys.length === 0 || visibleRows.length === 0) return [];
  const visibleKeySet = new Set(visibleRows.map((row) => row.key));
  const seen = new Set<string>();
  const result: string[] = [];
  for (const key of selectedKeys) {
    if (visibleKeySet.has(key) && !seen.has(key)) {
      seen.add(key);
      result.push(key);
    }
  }
  return result;
}

export function toggleRowKeySelection(selectedKeys: string[], rowKey: string): string[] {
  if (selectedKeys.includes(rowKey)) {
    return selectedKeys.filter((key) => key !== rowKey);
  }
  return [...selectedKeys, rowKey];
}

export function areAllRowsSelected(
  selectedKeys: string[],
  visibleRows: ReadonlyArray<Pick<ExpertiseUnifiedRow, 'key'>>
): boolean {
  if (visibleRows.length === 0 || selectedKeys.length === 0) return false;
  const selectedSet = new Set(selectedKeys);
  return visibleRows.every((row) => selectedSet.has(row.key));
}

export function areSomeRowsSelected(
  selectedKeys: string[],
  visibleRows: ReadonlyArray<Pick<ExpertiseUnifiedRow, 'key'>>
): boolean {
  if (visibleRows.length === 0 || selectedKeys.length === 0) return false;
  const selectedSet = new Set(selectedKeys);
  let matched = 0;
  for (const row of visibleRows) {
    if (selectedSet.has(row.key)) matched += 1;
  }
  return matched > 0 && matched < visibleRows.length;
}

export function toggleSelectAllRowKeys(
  selectedKeys: string[],
  visibleRows: ReadonlyArray<Pick<ExpertiseUnifiedRow, 'key'>>
): string[] {
  if (visibleRows.length === 0) return [];
  if (areAllRowsSelected(selectedKeys, visibleRows)) {
    return [];
  }
  return visibleRows.map((row) => row.key);
}

export interface PartitionedExpertiseSelection {
  ownExpertises: Expertise[];
  expertiseIds: string[];
  importedRecordIds: string[];
}

export function partitionSelectedExpertiseRows(
  selectedRows: ReadonlyArray<ExpertiseUnifiedRow>
): PartitionedExpertiseSelection {
  const ownExpertises: Expertise[] = [];
  const expertiseIds: string[] = [];
  const importedRecordIds: string[] = [];
  const seenExpIds = new Set<string>();
  const seenZepbIds = new Set<string>();

  for (const row of selectedRows) {
    if (row.expertise) {
      if (!seenExpIds.has(row.expertise.id)) {
        seenExpIds.add(row.expertise.id);
        ownExpertises.push(row.expertise);
        expertiseIds.push(row.expertise.id);
      }
    } else if (row.source === 'imported' && row.primaryRegistryRecord) {
      const recId = row.primaryRegistryRecord.id;
      if (!seenZepbIds.has(recId)) {
        seenZepbIds.add(recId);
        importedRecordIds.push(recId);
      }
    }
  }

  return {
    ownExpertises,
    expertiseIds,
    importedRecordIds,
  };
}
