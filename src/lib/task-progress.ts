export interface ChecklistProgress {
  total: number;
  completed: number;
  percent: number;
  allDone: boolean;
}

export function getChecklistProgress(
  items?: ReadonlyArray<{ isChecked: boolean }> | null
): ChecklistProgress {
  const total = items?.length ?? 0;
  const completed = items?.filter((item) => item.isChecked).length ?? 0;
  const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    total,
    completed,
    percent,
    allDone: total > 0 && completed === total,
  };
}
