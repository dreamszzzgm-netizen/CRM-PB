import { jsPDF } from 'jspdf';
import { Organization, HazardObject, Expertise, DocumentItem, Task, User } from '../types';
import { TASK_TYPE_LABELS, EXPERTISE_LIFECYCLE_LABELS } from './checklist-templates';
import { getExpertiseTypeLabel } from './expertise-draft';
import { escapeHtml } from './html-escape';

/**
 * Builds the HTML of the organization safety passport.
 * Exported for tests: every user-controlled value must pass through `escapeHtml`
 * before it reaches `document.write` in a same-origin window.
 */
export function buildOrganizationPassportHtml(
  org: Organization,
  opos: HazardObject[],
  expertises: Expertise[],
  documents: DocumentItem[]
): string {
  const today = escapeHtml(new Date().toLocaleDateString('ru-RU'));

  return `
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <title>Паспорт промышленной безопасности — ${escapeHtml(org.name)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif; margin: 40px; color: #1e293b; background: #fff; font-size: 13px; line-height: 1.5; }
    .header { border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-start; }
    .title { font-size: 20px; font-weight: 700; color: #0f172a; margin: 0 0 6px 0; text-transform: uppercase; }
    .subtitle { font-size: 13px; color: #64748b; margin: 0; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 4px; font-weight: 600; font-size: 11px; background: #e0f2fe; color: #0369a1; }
    .section-title { font-size: 15px; font-weight: 700; margin: 24px 0 12px 0; color: #0f172a; border-left: 4px solid #0284c7; padding-left: 8px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 20px; background: #f8fafc; padding: 16px; border-radius: 8px; border: 1px solid #e2e8f0; }
    .info-item { display: flex; flex-direction: column; }
    .info-label { font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 600; margin-bottom: 2px; }
    .info-val { font-size: 13px; font-weight: 600; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 12px; }
    th { background: #f1f5f9; color: #475569; text-align: left; padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: 600; }
    td { padding: 8px 10px; border: 1px solid #e2e8f0; vertical-align: top; }
    tr:nth-child(even) { background: #fafafa; }
    .hazard-pill { display: inline-block; padding: 2px 6px; border-radius: 3px; font-size: 10px; font-weight: 700; }
    .hazard-I { background: #fee2e2; color: #991b1b; }
    .hazard-II { background: #ffedd5; color: #9a3412; }
    .hazard-III { background: #fef9c3; color: #854d0e; }
    .hazard-IV { background: #f1f5f9; color: #475569; }
    .status-ok { color: #166534; font-weight: 600; }
    .status-warn { color: #991b1b; font-weight: 600; }
    .footer { margin-top: 40px; border-top: 1px solid #e2e8f0; padding-top: 16px; display: flex; justify-content: space-between; font-size: 11px; color: #64748b; }
    .signature-box { margin-top: 30px; display: flex; justify-content: space-between; padding: 0 20px; }
    .sign-col { width: 45%; border-top: 1px solid #000; padding-top: 6px; text-align: center; }
    @media print {
      body { margin: 20px; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="background: #0284c7; color: white; padding: 12px 20px; border-radius: 8px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: center;">
    <div><strong>Сформирован официальный паспорт промышленной безопасности</strong> (ПБ-Эксперт CRM)</div>
    <button onclick="window.print()" style="background: white; color: #0284c7; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 700; cursor: pointer;">Печать / Сохранить в PDF</button>
  </div>

  <div class="header">
    <div>
      <h1 class="title">Справка-Паспорт промышленной безопасности</h1>
      <p class="subtitle">Сведения об организации, опасных производственных объектах и действующих экспертизах</p>
    </div>
    <div style="text-align: right;">
      <span class="badge">Дата выгрузки: ${today}</span>
      <div style="font-size: 11px; color: #64748b; margin-top: 4px;">Система ПБ-Эксперт CRM</div>
    </div>
  </div>

  <div class="info-grid">
    <div class="info-item">
      <span class="info-label">Организация (Эксплуатирующая)</span>
      <span class="info-val">${escapeHtml(org.name)}</span>
    </div>
    <div class="info-item">
      <span class="info-label">Организационно-правовая форма</span>
      <span class="info-val">${escapeHtml(org.legalForm) || 'Не указана'}</span>
    </div>
    <div class="info-item">
      <span class="info-label">ИНН / КПП</span>
      <span class="info-val">${escapeHtml(org.inn)}</span>
    </div>
    <div class="info-item">
      <span class="info-label">Юридический / Фактический адрес</span>
      <span class="info-val">${escapeHtml(org.address) || 'Не указан'}</span>
    </div>
    <div class="info-item">
      <span class="info-label">Контакты</span>
      <span class="info-val">${escapeHtml(org.phone) || '—'} | ${escapeHtml(org.email) || '—'}</span>
    </div>
    <div class="info-item">
      <span class="info-label">Ответственное контактное лицо</span>
      <span class="info-val">${escapeHtml(org.contactPerson) || '—'}</span>
    </div>
    <div class="info-item">
      <span class="info-label">Всего ОПО в реестре</span>
      <span class="info-val">${opos.length} ед. (Активных экспертиз: ${expertises.length})</span>
    </div>
  </div>

  <div class="section-title">1. Реестр опасных производственных объектов (ОПО)</div>
  ${opos.length === 0 ? '<p style="color: #64748b;">Опасные производственные объекты не зарегистрированы.</p>' : `
    <table>
      <thead>
        <tr>
          <th style="width: 30px;">№</th>
          <th>Наименование ОПО</th>
          <th>Рег. номер</th>
          <th style="width: 80px;">Класс</th>
          <th>Фактический адрес объекта</th>
        </tr>
      </thead>
      <tbody>
        ${opos.map((o, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${escapeHtml(o.name)}</strong></td>
            <td><code>${escapeHtml(o.regNumber) || '—'}</code></td>
            <td><span class="hazard-pill hazard-${escapeHtml(o.hazardClass)}">${escapeHtml(o.hazardClass)} класс</span></td>
            <td>${escapeHtml(o.address) || '—'}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `}

  <div class="section-title">2. Реестр экспертиз промышленной безопасности (ЭПБ)</div>
  ${expertises.length === 0 ? '<p style="color: #64748b;">Экспертизы промышленной безопасности отсутствуют.</p>' : `
    <table>
      <thead>
        <tr>
          <th style="width: 30px;">№</th>
          <th>№ Заключения</th>
          <th>Наименование экспертизы</th>
          <th>Тип</th>
          <th>Рег. № РТН</th>
          <th>Срок действия</th>
          <th>Эксперт</th>
        </tr>
      </thead>
      <tbody>
        ${expertises.map((e, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${escapeHtml(e.conclusionNumber) || 'б/н'}</strong></td>
            <td>${escapeHtml(e.name)}</td>
            <td>${escapeHtml(getExpertiseTypeLabel(e.type))}</td>
            <td><code>${escapeHtml(e.regNumber) || 'На оформлении'}</code></td>
            <td>до ${escapeHtml(new Date(e.endDate).toLocaleDateString('ru-RU'))}</td>
            <td>${escapeHtml(e.expertName)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `}

  <div class="section-title">3. Разрешительные и локальные документы</div>
  ${documents.length === 0 ? '<p style="color: #64748b;">Документы не прикреплены.</p>' : `
    <table>
      <thead>
        <tr>
          <th style="width: 30px;">№</th>
          <th>Тип документа</th>
          <th>Имя файла</th>
          <th>Дата выдачи</th>
          <th>Действует до</th>
          <th>Статус</th>
        </tr>
      </thead>
      <tbody>
        ${documents.map((d, idx) => {
          const isExp = d.endDate && new Date(d.endDate) < new Date();
          return `
            <tr>
              <td>${idx + 1}</td>
              <td><strong>${escapeHtml(d.docType)}</strong></td>
              <td>${escapeHtml(d.fileName)}</td>
              <td>${d.date ? escapeHtml(new Date(d.date).toLocaleDateString('ru-RU')) : '—'}</td>
              <td>${d.endDate ? escapeHtml(new Date(d.endDate).toLocaleDateString('ru-RU')) : 'Бессрочно'}</td>
              <td><span class="${isExp ? 'status-warn' : 'status-ok'}">${isExp ? 'Просрочен' : 'Действует'}</span></td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `}

  <div class="signature-box">
    <div class="sign-col">
      Руководитель экспертной группы / Главный эксперт<br><br>
      ___________________ / ___________________
    </div>
    <div class="sign-col">
      М.П. &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Дата: ${today} г.
    </div>
  </div>

  <div class="footer">
    <div>Сформировано автоматически в программном комплексе «ПБ-Эксперт CRM»</div>
    <div>Страница 1 из 1</div>
  </div>
</body>
</html>
  `;
}

/**
 * Creates and triggers a print/save document dialog with rich Russian Cyrillic typography,
 * official government-styled header, stamps, signatures, and structured tables.
 */
export function exportOrganizationPassportPDF(
  org: Organization,
  opos: HazardObject[],
  expertises: Expertise[],
  documents: DocumentItem[]
) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;

  const html = buildOrganizationPassportHtml(org, opos, expertises, documents);

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}

/**
 * Builds the HTML of a single task / expertise card.
 * Exported for tests: see `buildOrganizationPassportHtml` for the escaping contract.
 */
export function buildTaskPassportHtml(task: Task, org?: Organization): string {
  const typeInfo = TASK_TYPE_LABELS[task.taskType] || { label: task.taskType };
  const lifeCycle = task.expertiseStatus ? EXPERTISE_LIFECYCLE_LABELS[task.expertiseStatus] : null;
  const today = escapeHtml(new Date().toLocaleDateString('ru-RU'));

  return `
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <title>Карточка задачи — ${escapeHtml(task.title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 40px; color: #1e293b; font-size: 13px; line-height: 1.5; }
    .header { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px; }
    .title { font-size: 18px; font-weight: bold; margin: 0 0 4px 0; }
    .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin-bottom: 20px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .label { font-size: 11px; text-transform: uppercase; color: #64748b; font-weight: 600; }
    .val { font-weight: 600; color: #0f172a; }
    .checklist-item { padding: 6px 0; border-bottom: 1px solid #f1f5f9; display: flex; align-items: center; gap: 8px; }
    .checkbox { width: 14px; height: 14px; border: 1px solid #475569; display: inline-block; text-align: center; line-height: 12px; font-size: 10px; font-weight: bold; }
    .checkbox.checked { background: #10b981; color: white; border-color: #10b981; }
    @media print { .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="no-print" style="margin-bottom: 20px;">
    <button onclick="window.print()" style="background: #0284c7; color: white; border: none; padding: 8px 16px; border-radius: 6px; font-weight: 700; cursor: pointer;">Печать / PDF</button>
  </div>

  <div class="header">
    <div style="font-size: 11px; color: #64748b;">ПБ-ЭКСПЕРТ CRM | КАРТОЧКА ЗАДАЧИ И ЭКСПЕРТИЗЫ</div>
    <h1 class="title">${escapeHtml(task.title)}</h1>
    <div>Тип: <strong>${escapeHtml(typeInfo.label)}</strong> | Приоритет: <strong>${escapeHtml(task.priority).toUpperCase()}</strong></div>
  </div>

  <div class="card">
    <div class="grid">
      <div>
        <div class="label">Заказчик (Организация)</div>
        <div class="val">${escapeHtml(org?.name) || '—'} (ИНН: ${escapeHtml(org?.inn) || '—'})</div>
      </div>
      <div>
        <div class="label">Дедлайн выполнения</div>
        <div class="val">${task.deadline ? escapeHtml(new Date(task.deadline).toLocaleDateString('ru-RU')) : '—'}</div>
      </div>
      <div>
        <div class="label">Номер экспертизы</div>
        <div class="val">${escapeHtml(task.expertiseNumber) || 'Не присвоен'}</div>
      </div>
      <div>
        <div class="label">Статус экспертизы</div>
        <div class="val">${escapeHtml(lifeCycle ? lifeCycle.label : task.status)}</div>
      </div>
      <div>
        <div class="label">Рег. номер Ростехнадзора</div>
        <div class="val">${escapeHtml(task.registryNumber) || '—'}</div>
      </div>
      <div>
        <div class="label">Дата внесения в реестр</div>
        <div class="val">${escapeHtml(task.registryDate) || '—'}</div>
      </div>
    </div>
    ${task.description ? `<div style="margin-top: 12px;"><div class="label">Описание работ</div><div style="margin-top: 4px;">${escapeHtml(task.description)}</div></div>` : ''}
  </div>

  <h3 style="margin: 20px 0 10px 0;">Контрольный чек-лист этапов</h3>
  <div>
    ${task.checklist && task.checklist.length > 0 ? task.checklist.map((item, idx) => `
      <div class="checklist-item">
        <span class="checkbox ${item.isChecked ? 'checked' : ''}">${item.isChecked ? '✓' : ''}</span>
        <span><strong>Шаг ${idx + 1}:</strong> ${escapeHtml(item.text)}</span>
      </div>
    `).join('') : '<p>Чек-лист не сформирован.</p>'}
  </div>

  <div style="margin-top: 40px; font-size: 11px; color: #94a3b8; text-align: center;">
    ПБ-Эксперт CRM • Создано: ${today}
  </div>
</body>
</html>
  `;
}

/**
 * Creates and prints a single Task / Expertise Card summary
 */
export function exportTaskPassportPDF(task: Task, org?: Organization) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;

  const html = buildTaskPassportHtml(task, org);

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}


export interface TaskAnalyticsReportInput {
  periodLabel: string;
  activeViewLabel: string;
  totalOrgs: number;
  totalOpos: number;
  totalExps: number;
  tasks: Task[];
  users: User[];
  comparisonRows?: Array<{ label: string; current: number; previous: number }>;
}

/**
 * Generates and downloads a real A4 PDF summary of task analytics & KPI state
 * via off-screen high-DPI canvas rendering + jsPDF so Cyrillic typography renders crisply.
 */
export function exportTaskAnalyticsReportPDF(input: TaskAnalyticsReportInput) {
  const {
    periodLabel,
    activeViewLabel,
    totalOrgs,
    totalOpos,
    totalExps,
    tasks,
    users,
    comparisonRows = [],
  } = input;

  const now = new Date();
  const totalTasks = tasks.length;
  const doneTasks = tasks.filter((t) => t.status === 'done').length;
  const cancelledTasks = tasks.filter((t) => t.status === 'cancelled').length;
  const overdueTasks = tasks.filter((t) => {
    if (t.status === 'done' || t.status === 'cancelled' || !t.deadline) return false;
    return new Date(t.deadline) < now;
  }).length;
  const overdueShare = totalTasks > 0 ? Math.round((overdueTasks / totalTasks) * 100) : 0;
  const completionRate = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  const statusCounts: Array<{ label: string; count: number; color: string }> = [
    { label: 'Новые', count: tasks.filter((t) => t.status === 'new').length, color: '#3b82f6' },
    { label: 'В работе', count: tasks.filter((t) => t.status === 'in_progress').length, color: '#f59e0b' },
    { label: 'Ожидание', count: tasks.filter((t) => t.status === 'waiting').length, color: '#8b5cf6' },
    { label: 'Отложена', count: tasks.filter((t) => t.status === 'paused').length, color: '#64748b' },
    { label: 'На проверке', count: tasks.filter((t) => t.status === 'review').length, color: '#06b6d4' },
    { label: 'Выполнено', count: doneTasks, color: '#10b981' },
    { label: 'Отменено', count: cancelledTasks, color: '#94a3b8' },
  ];

  // Build A4 canvas (1240 x 1754 px at ~150 DPI)
  const W = 1240;
  const H = 1754;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);

  // Header band
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, W, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
  ctx.fillText('АНАЛИТИЧЕСКИЙ ОТЧЁТ ПО ЗАДАЧАМ И ПБ', 56, 68);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '20px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
  ctx.fillText(
    `ПБ-Эксперт CRM • Раздел: ${activeViewLabel} • Период: ${periodLabel} • Сформировано: ${now.toLocaleString('ru-RU')}`,
    56,
    110
  );

  // KPI Cards Row
  const kpis = [
    { title: 'Всего задач', val: String(totalTasks), sub: `Выполнено: ${completionRate}%`, accent: '#2563eb' },
    { title: 'Просрочено задач', val: String(overdueTasks), sub: `Доля просрочки: ${overdueShare}%`, accent: overdueTasks > 0 ? '#dc2626' : '#059669' },
    { title: 'Организаций / ОПО', val: `${totalOrgs} / ${totalOpos}`, sub: `Экспертиз ПБ: ${totalExps}`, accent: '#0f766e' },
    { title: 'Сотрудников в работе', val: String(users.length), sub: 'Исполнители и эксперты', accent: '#7c3aed' },
  ];

  const cardW = 266;
  const cardH = 128;
  kpis.forEach((k, idx) => {
    const x = 56 + idx * (cardW + 21);
    const y = 185;
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeRect(x, y, cardW, cardH);

    ctx.fillStyle = k.accent;
    ctx.fillRect(x, y, 8, cardH);

    ctx.fillStyle = '#475569';
    ctx.font = 'bold 17px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.fillText(k.title, x + 22, y + 36);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 36px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.fillText(k.val, x + 22, y + 84);

    ctx.fillStyle = '#64748b';
    ctx.font = '15px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.fillText(k.sub, x + 22, y + 112);
  });

  // Section 1: Task Status Bar Chart
  let curY = 365;
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
  ctx.fillText('1. Распределение задач по статусам', 56, curY);
  curY += 24;

  const maxCount = Math.max(1, ...statusCounts.map((s) => s.count));
  statusCounts.forEach((s, idx) => {
    const rowY = curY + idx * 54;
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 18px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.fillText(s.label, 56, rowY + 26);

    const barX = 240;
    const maxBarW = 820;
    const barW = Math.max(6, Math.round((s.count / maxCount) * maxBarW));
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(barX, rowY + 6, maxBarW, 28);
    ctx.fillStyle = s.color;
    ctx.fillRect(barX, rowY + 6, barW, 28);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 18px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    const pct = totalTasks > 0 ? Math.round((s.count / totalTasks) * 100) : 0;
    ctx.fillText(`${s.count} (${pct}%)`, barX + maxBarW + 18, rowY + 26);
  });

  // Section 2: Period comparison metrics if provided
  curY = 740;
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
  ctx.fillText(`2. Динамика показателей за период (${periodLabel})`, 56, curY);
  curY += 20;

  if (comparisonRows.length > 0) {
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(56, curY + 12, W - 112, 42);
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 17px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.fillText('Показатель', 76, curY + 39);
    ctx.fillText('Текущий период', 680, curY + 39);
    ctx.fillText('Предыдущий период', 920, curY + 39);

    comparisonRows.slice(0, 6).forEach((row, idx) => {
      const ry = curY + 54 + idx * 46;
      ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      ctx.fillRect(56, ry, W - 112, 46);
      ctx.strokeStyle = '#e2e8f0';
      ctx.strokeRect(56, ry, W - 112, 46);

      ctx.fillStyle = '#0f172a';
      ctx.font = '18px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
      ctx.fillText(row.label, 76, ry + 29);
      ctx.font = 'bold 18px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
      ctx.fillText(String(row.current), 720, ry + 29);
      ctx.fillStyle = '#64748b';
      ctx.fillText(String(row.previous), 980, ry + 29);
    });
    curY += 54 + comparisonRows.slice(0, 6).length * 46 + 44;
  } else {
    curY += 40;
  }

  // Section 3: Workload by Assignee
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 24px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
  ctx.fillText('3. Нагрузка по исполнителям', 56, curY);
  curY += 18;

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(56, curY + 12, W - 112, 42);
  ctx.fillStyle = '#334155';
  ctx.font = 'bold 17px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
  ctx.fillText('Сотрудник', 76, curY + 39);
  ctx.fillText('Активные', 660, curY + 39);
  ctx.fillText('Выполнено', 820, curY + 39);
  ctx.fillText('Просрочено', 990, curY + 39);

  users.slice(0, 8).forEach((u, idx) => {
    const uTasks = tasks.filter((t) => t.assigneeId === u.id || (t.assigneeIds || []).includes(u.id));
    const uDone = uTasks.filter((t) => t.status === 'done').length;
    const uActive = uTasks.filter((t) => t.status !== 'done' && t.status !== 'cancelled').length;
    const uOverdue = uTasks.filter(
      (t) => t.status !== 'done' && t.status !== 'cancelled' && t.deadline && new Date(t.deadline) < now
    ).length;

    const ry = curY + 54 + idx * 44;
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
    ctx.fillRect(56, ry, W - 112, 44);
    ctx.strokeStyle = '#e2e8f0';
    ctx.strokeRect(56, ry, W - 112, 44);

    ctx.fillStyle = '#0f172a';
    ctx.font = '17px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
    ctx.fillText(u.fullName, 76, ry + 28);
    ctx.fillText(String(uActive), 690, ry + 28);
    ctx.fillStyle = '#059669';
    ctx.fillText(String(uDone), 855, ry + 28);
    ctx.fillStyle = uOverdue > 0 ? '#dc2626' : '#64748b';
    ctx.fillText(String(uOverdue), 1030, ry + 28);
  });

  // Footer
  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px system-ui, -apple-system, Segoe UI, Arial, sans-serif';
  ctx.fillText('Сформировано в программном комплексе ПБ-Эксперт CRM', 56, H - 48);

  const imgData = canvas.toDataURL('image/png');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
  pdf.save(`PB_Task_Analytics_Report_${now.toISOString().split('T')[0]}.pdf`);
}
