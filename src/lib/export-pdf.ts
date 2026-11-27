import { Organization, HazardObject, Expertise, DocumentItem, Task } from '../types';
import { TASK_TYPE_LABELS, EXPERTISE_LIFECYCLE_LABELS } from './checklist-templates';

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

  const html = `
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <title>Паспорт промышленной безопасности — ${org.name}</title>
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
      <span class="badge">Дата выгрузки: ${new Date().toLocaleDateString('ru-RU')}</span>
      <div style="font-size: 11px; color: #64748b; margin-top: 4px;">Система ПБ-Эксперт CRM</div>
    </div>
  </div>

  <div class="info-grid">
    <div class="info-item">
      <span class="info-label">Организация (Эксплуатирующая)</span>
      <span class="info-val">${org.name}</span>
    </div>
    <div class="info-item">
      <span class="info-label">Организационно-правовая форма</span>
      <span class="info-val">${org.legalForm || 'Не указана'}</span>
    </div>
    <div class="info-item">
      <span class="info-label">ИНН / КПП</span>
      <span class="info-val">${org.inn}</span>
    </div>
    <div class="info-item">
      <span class="info-label">Юридический / Фактический адрес</span>
      <span class="info-val">${org.address || 'Не указан'}</span>
    </div>
    <div class="info-item">
      <span class="info-label">Контакты</span>
      <span class="info-val">${org.phone || '—'} | ${org.email || '—'}</span>
    </div>
    <div class="info-item">
      <span class="info-label">Ответственное контактное лицо</span>
      <span class="info-val">${org.contactPerson || '—'}</span>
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
            <td><strong>${o.name}</strong></td>
            <td><code>${o.regNumber || '—'}</code></td>
            <td><span class="hazard-pill hazard-${o.hazardClass}">${o.hazardClass} класс</span></td>
            <td>${o.address || '—'}</td>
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
            <td><strong>${e.conclusionNumber || 'б/н'}</strong></td>
            <td>${e.name}</td>
            <td>${e.type}</td>
            <td><code>${e.regNumber || 'На оформлении'}</code></td>
            <td>до ${new Date(e.endDate).toLocaleDateString('ru-RU')}</td>
            <td>${e.expertName}</td>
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
              <td><strong>${d.docType}</strong></td>
              <td>${d.fileName}</td>
              <td>${d.date ? new Date(d.date).toLocaleDateString('ru-RU') : '—'}</td>
              <td>${d.endDate ? new Date(d.endDate).toLocaleDateString('ru-RU') : 'Бессрочно'}</td>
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
      М.П. &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Дата: ${new Date().toLocaleDateString('ru-RU')} г.
    </div>
  </div>

  <div class="footer">
    <div>Сформировано автоматически в программном комплексе «ПБ-Эксперт CRM»</div>
    <div>Страница 1 из 1</div>
  </div>
</body>
</html>
  `;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}

/**
 * Creates and prints a single Task / Expertise Card summary
 */
export function exportTaskPassportPDF(task: Task, org?: Organization) {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return;

  const typeInfo = TASK_TYPE_LABELS[task.taskType] || { label: task.taskType };
  const lifeCycle = task.expertiseStatus ? EXPERTISE_LIFECYCLE_LABELS[task.expertiseStatus] : null;

  const html = `
<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8">
  <title>Карточка задачи — ${task.title}</title>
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
    <h1 class="title">${task.title}</h1>
    <div>Тип: <strong>${typeInfo.label}</strong> | Приоритет: <strong>${task.priority.toUpperCase()}</strong></div>
  </div>

  <div class="card">
    <div class="grid">
      <div>
        <div class="label">Заказчик (Организация)</div>
        <div class="val">${org?.name || '—'} (ИНН: ${org?.inn || '—'})</div>
      </div>
      <div>
        <div class="label">Дедлайн выполнения</div>
        <div class="val">${task.deadline ? new Date(task.deadline).toLocaleDateString('ru-RU') : '—'}</div>
      </div>
      <div>
        <div class="label">Номер экспертизы</div>
        <div class="val">${task.expertiseNumber || 'Не присвоен'}</div>
      </div>
      <div>
        <div class="label">Статус экспертизы</div>
        <div class="val">${lifeCycle ? lifeCycle.label : task.status}</div>
      </div>
      <div>
        <div class="label">Рег. номер Ростехнадзора</div>
        <div class="val">${task.registryNumber || '—'}</div>
      </div>
      <div>
        <div class="label">Дата внесения в реестр</div>
        <div class="val">${task.registryDate || '—'}</div>
      </div>
    </div>
    ${task.description ? `<div style="margin-top: 12px;"><div class="label">Описание работ</div><div style="margin-top: 4px;">${task.description}</div></div>` : ''}
  </div>

  <h3 style="margin: 20px 0 10px 0;">Контрольный чек-лист этапов</h3>
  <div>
    ${task.checklist && task.checklist.length > 0 ? task.checklist.map((item, idx) => `
      <div class="checklist-item">
        <span class="checkbox ${item.isChecked ? 'checked' : ''}">${item.isChecked ? '✓' : ''}</span>
        <span><strong>Шаг ${idx + 1}:</strong> ${item.text}</span>
      </div>
    `).join('') : '<p>Чек-лист не сформирован.</p>'}
  </div>

  <div style="margin-top: 40px; font-size: 11px; color: #94a3b8; text-align: center;">
    ПБ-Эксперт CRM • Создано: ${new Date().toLocaleDateString('ru-RU')}
  </div>
</body>
</html>
  `;

  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
}
