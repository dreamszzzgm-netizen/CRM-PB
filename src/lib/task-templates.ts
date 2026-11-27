import { TaskType } from '../types';

/**
 * Шаблоны типовых задач: выбор шаблона автоматически заполняет
 * «Название задачи» и «Описание задачи» (и тип задачи) в диалоге создания задачи.
 */
export interface TaskTemplate {
  id: string;
  /** Заготовка для поля «Название задачи» */
  title: string;
  /** Заготовка для поля «Описание задачи» */
  description: string;
  /** Тип задачи, выставляемый автоматически при выборе шаблона */
  taskType: TaskType;
  /** Отличительные ключевые слова для автоподбора шаблона по введённому названию */
  keywords: string[];
}

export const TASK_TEMPLATES: TaskTemplate[] = [
  {
    id: 'tpl-dogovor-uslug',
    title: 'Договор оказания услуг',
    description: 'Составить Договор оказания услуг',
    taskType: 'dogovor',
    keywords: ['договор'],
  },
  {
    id: 'tpl-ekspertiza-pb',
    title: 'Провести экспертизу ПБ',
    description: 'Провести экспертизу ПБ',
    taskType: 'expertiza_pb',
    keywords: ['экспертизу пб', 'экспертиза пб', 'экспертизы пб', 'эпб'],
  },
  {
    id: 'tpl-polozhenie-pk',
    title: 'Положение о производственном контроле',
    description: 'Подготовить Положение о производственном контроле',
    taskType: 'polozhenie_pk',
    keywords: ['положение'],
  },
  {
    id: 'tpl-pmla',
    title: 'ПМЛА',
    description: 'Подготовить План мероприятий по локализации и ликвидации аварий',
    taskType: 'pmla',
    keywords: ['пмла'],
  },
  {
    id: 'tpl-registraciya-opo',
    title: 'Регистрация ОПО',
    description: 'Подготовить Сведения, характеризующие ОПО',
    taskType: 'other',
    keywords: ['регистрация опо', 'регистрации опо', 'регистрацию опо'],
  },
  {
    id: 'tpl-dokumenty-licenzii',
    title: 'Документы для лицензии',
    description: 'Подготовить заявление и документы',
    taskType: 'other',
    keywords: ['лицензи'],
  },
  {
    id: 'tpl-raschet-finreserva',
    title: 'Расчет финрезерва и материальных ресурсов',
    description: 'Подготовить Расчет финрезерва',
    taskType: 'other',
    keywords: ['финрезерв', 'финансовых и материальных', 'финансового резерва'],
  },
  {
    id: 'tpl-prikazy-instrukcii',
    title: 'Приказы, инструкции',
    description: 'Подготовить Приказы или инструкции',
    taskType: 'other',
    keywords: ['приказ', 'инструкци'],
  },
  {
    id: 'tpl-uchet-sosudov',
    title: 'Документы для постановки на учет сосудов (оборудования)',
    description: 'Подготовить Акт готовности и заявления и документы',
    taskType: 'other',
    keywords: ['сосуд', 'постановка на учет'],
  },
  {
    id: 'tpl-otchet-pk',
    title: 'Отчет о производственном контроле',
    description: 'Подготовить Отчет о производственном контроле',
    taskType: 'other',
    keywords: [
      'отчет о производственном контроле',
      'отчет по производственному контролю',
      'отчет о пк',
      'отчет по пк',
    ],
  },
  {
    id: 'tpl-strahovanie-opo',
    title: 'Документы для страхования ОПО',
    description: 'Подготовить документы для страхования',
    taskType: 'other',
    keywords: ['страхование опо', 'страхования опо', 'страхованию опо', 'страховании опо'],
  },
  {
    id: 'tpl-strahovanie-lla',
    title: 'Документы для страхования локализации и ликвидации последствий аварий',
    description: 'Подготовить документы для страхования',
    taskType: 'other',
    keywords: [
      'страхование локализации',
      'страхования локализации',
      'страхование ликвидации',
      'страхования ликвидации',
    ],
  },
  {
    id: 'tpl-pismo',
    title: 'Подготовить письмо',
    description: 'Подготовить письмо',
    taskType: 'other',
    keywords: ['письмо'],
  },
];

const normalize = (s: string): string =>
  s
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Подбирает шаблон задачи по введённому названию.
 * 1) Совпадение по названию шаблона (точное или вхождение от 4 символов);
 * 2) Иначе — по ключевым словам (только для названий из 2+ слов);
 *    побеждает шаблон с наибольшим числом совпадений, при равенстве — с самым длинным совпавшим ключевым словом.
 */
export function findTaskTemplateByTitle(title: string): TaskTemplate | null {
  const t = normalize(title);
  if (!t) return null;

  // 1. Совпадение по названию шаблона
  for (const tpl of TASK_TEMPLATES) {
    const n = normalize(tpl.title);
    if (t === n) return tpl;
    if (t.includes(n) && Math.min(t.length, n.length) >= 4) return tpl;
    if (n.includes(t) && t.length >= 6) return tpl;
  }

  // 2. По ключевым словам — только когда введено 2+ слова
  if (t.split(' ').length < 2) return null;

  let best: TaskTemplate | null = null;
  let bestHits = 0;
  let bestKwLen = 0;
  for (const tpl of TASK_TEMPLATES) {
    for (const kw of tpl.keywords) {
      const k = normalize(kw);
      if (!t.includes(k)) continue;
      const hits = (t.match(new RegExp(k, 'g')) || []).length;
      if (hits > bestHits || (hits === bestHits && k.length > bestKwLen)) {
        best = tpl;
        bestHits = hits;
        bestKwLen = k.length;
      }
    }
  }
  return best;
}
