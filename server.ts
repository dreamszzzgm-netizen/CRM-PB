import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_EXTRACTED_CHARS = 180_000;

const ALLOWED_EXTENSIONS = new Set([
  'pdf',
  'docx',
  'xlsx',
  'xls',
  'jpg',
  'jpeg',
  'png',
  'webp',
]);

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
};

const MULTIMODAL_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, num: string) => {
      const code = Number(num);
      return Number.isFinite(code) ? String.fromCharCode(code) : '';
    });
}

function xmlToPlainText(xml: string): string {
  return decodeXmlEntities(
    xml
      .replace(/<w:tab[^>]*\/>/g, '\t')
      .replace(/<w:br[^>]*\/>/g, '\n')
      .replace(/<\/w:p>/g, '\n')
      .replace(/<\/w:tr>/g, '\n')
      .replace(/<\/w:tc>/g, ' | ')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function extractDocxText(buffer: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const parts: string[] = [];
  const candidateFiles = Object.keys(zip.files)
    .filter((name) => /^word\/(document|header\d*|footer\d*)\.xml$/i.test(name))
    .sort((a, b) => {
      if (a === 'word/document.xml') return -1;
      if (b === 'word/document.xml') return 1;
      return a.localeCompare(b);
    });

  let totalLength = 0;
  for (const name of candidateFiles) {
    const file = zip.files[name];
    if (!file || file.dir) continue;
    const xml = await file.async('string');
    const plain = xmlToPlainText(xml);
    if (!plain) continue;
    parts.push(plain);
    totalLength += plain.length;
    if (totalLength >= MAX_EXTRACTED_CHARS) break;
  }

  return parts.join('\n\n').slice(0, MAX_EXTRACTED_CHARS);
}

function extractSpreadsheetText(buffer: Buffer): string {
  const workbook = XLSX.read(buffer, {
    type: 'buffer',
    raw: false,
    cellText: true,
    cellDates: true,
  });

  const sections: string[] = [];
  let totalLength = 0;

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: false,
      defval: '',
    });
    const lines = rows
      .map((row) =>
        (Array.isArray(row) ? row : [])
          .map((cell) => String(cell ?? '').trim())
          .filter(Boolean)
          .join(' | ')
      )
      .filter(Boolean);

    if (lines.length > 0) {
      const block = `[Лист: ${sheetName}]\n${lines.join('\n')}`;
      sections.push(block);
      totalLength += block.length;
      if (totalLength >= MAX_EXTRACTED_CHARS) break;
    }
  }

  return sections.join('\n\n').slice(0, MAX_EXTRACTED_CHARS);
}

const fieldSchema = () => ({
  type: Type.OBJECT,
  properties: {
    value: {
      type: Type.STRING,
      description: 'Извлечённое значение (строкой, без домысливания; пустая строка если отсутствует в документе)',
    },
    sourceExcerpt: {
      type: Type.STRING,
      description: 'Точный фрагмент текста/таблицы из исходного документа, откуда взято значение',
    },
  },
  required: ['value', 'sourceExcerpt'],
});

const RECOGNITION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    detectedDocKind: {
      type: Type.STRING,
      description: 'Предполагаемый вид документа (например: Заключение ЭПБ, Свидетельство ОПО, Карта партнёра, Паспорт оборудования, Договор)',
    },
    summary: {
      type: Type.STRING,
      description: 'Краткое описание содержания документа (1–2 предложения)',
    },
    isScanOrImage: {
      type: Type.BOOLEAN,
      description: 'Признак того, что исходник является сканом или изображением',
    },
    organization: {
      type: Type.OBJECT,
      properties: {
        fullName: fieldSchema(),
        shortName: fieldSchema(),
        inn: fieldSchema(),
        kpp: fieldSchema(),
        ogrn: fieldSchema(),
        legalAddress: fieldSchema(),
        actualAddress: fieldSchema(),
        director: fieldSchema(),
        directorPosition: fieldSchema(),
        phone: fieldSchema(),
        email: fieldSchema(),
        contactPerson: fieldSchema(),
        bankName: fieldSchema(),
        bik: fieldSchema(),
        settlementAccount: fieldSchema(),
        correspondentAccount: fieldSchema(),
      },
      required: [
        'fullName',
        'shortName',
        'inn',
        'kpp',
        'ogrn',
        'legalAddress',
        'actualAddress',
        'director',
        'directorPosition',
        'phone',
        'email',
        'contactPerson',
        'bankName',
        'bik',
        'settlementAccount',
        'correspondentAccount',
      ],
    },
    hazardObject: {
      type: Type.OBJECT,
      properties: {
        name: fieldSchema(),
        regNumber: fieldSchema(),
        hazardClass: fieldSchema(),
        address: fieldSchema(),
        operatingOrgName: fieldSchema(),
        operatingOrgInn: fieldSchema(),
        additionalCharacteristics: fieldSchema(),
      },
      required: [
        'name',
        'regNumber',
        'hazardClass',
        'address',
        'operatingOrgName',
        'operatingOrgInn',
        'additionalCharacteristics',
      ],
    },
    expertise: {
      type: Type.OBJECT,
      properties: {
        objectType: fieldSchema(),
        objectName: fieldSchema(),
        conclusionTitle: fieldSchema(),
        conclusionNumber: fieldSchema(),
        conclusionDate: fieldSchema(),
        validUntil: fieldSchema(),
        expertOrgName: fieldSchema(),
        expertOrgInn: fieldSchema(),
        experts: fieldSchema(),
        regNumber: fieldSchema(),
        regDate: fieldSchema(),
        verdict: fieldSchema(),
      },
      required: [
        'objectType',
        'objectName',
        'conclusionTitle',
        'conclusionNumber',
        'conclusionDate',
        'validUntil',
        'expertOrgName',
        'expertOrgInn',
        'experts',
        'regNumber',
        'regDate',
        'verdict',
      ],
    },
    document: {
      type: Type.OBJECT,
      properties: {
        docType: fieldSchema(),
        title: fieldSchema(),
        docNumber: fieldSchema(),
        docDate: fieldSchema(),
        organizationName: fieldSchema(),
        opoRef: fieldSchema(),
        taskOrProjectHint: fieldSchema(),
        validUntil: fieldSchema(),
        version: fieldSchema(),
      },
      required: [
        'docType',
        'title',
        'docNumber',
        'docDate',
        'organizationName',
        'opoRef',
        'taskOrProjectHint',
        'validUntil',
        'version',
      ],
    },
    equipment: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: fieldSchema(),
          equipmentType: fieldSchema(),
          brandModel: fieldSchema(),
          factoryNumber: fieldSchema(),
          regNumber: fieldSchema(),
          manufactureYear: fieldSchema(),
          commissioningDate: fieldSchema(),
          passportCharacteristics: fieldSchema(),
          exploitationHistoryNote: fieldSchema(),
        },
        required: [
          'name',
          'equipmentType',
          'brandModel',
          'factoryNumber',
          'regNumber',
          'manufactureYear',
          'commissioningDate',
          'passportCharacteristics',
          'exploitationHistoryNote',
        ],
      },
    },
  },
  required: [
    'detectedDocKind',
    'summary',
    'isScanOrImage',
    'organization',
    'hazardObject',
    'expertise',
    'document',
    'equipment',
  ],
};

function buildRecognitionPrompt(safeFileName: string, extension: string): string {
  return [
    'Ты — система интеллектуального разбора юридически значимых документов для CRM в сфере промышленной безопасности РФ (116-ФЗ, ОПО, ЭПБ).',
    `Проанализируй приложенный документ «${safeFileName}» (формат: ${extension.toUpperCase()}).`,
    '',
    'КРИТИЧЕСКИЕ ПРАВИЛА:',
    '1. НЕ ВЫДУМЫВАЙ и не дописывай никакие сведения: номера заключений, регистрационные номера, даты, ИНН, КПП, ОГРН, БИК, счета, классы опасности, заводские номера или ФИО экспертов.',
    '2. Если реквизит явно отсутствует в документе, верни пустые строки {"value": "", "sourceExcerpt": ""}.',
    '3. Сохраняй все ведущие нули в ИНН, КПП, ОГРН, БИК, расчётных/корреспондентских счетах и регистрационных номерах.',
    '4. Даты нормализуй в формат YYYY-MM-DD, если они однозначно указаны в документе (иначе оставь исходную дату строкой).',
    '5. Для expertise.objectType используй один из кодов, если определим: ТУ (технические устройства), ЗС (здания и сооружения), ТП (документация на техперевооружение/консервацию/ликвидацию), ДК (декларация ПБ), ДЛ (прочее / ОПЛ).',
    '6. Для hazardObject.hazardClass используй римскую цифру I, II, III или IV, если указана.',
    '7. Для КАЖДОГО заполненного поля в sourceExcerpt приведи краткую точную цитату/строку из документа, подтверждающую это значение.',
    '8. Если документ — карта партнёра, договор, свидетельство ОПО, заключение ЭПБ, паспорт оборудования или выписка — извлеки все относящиеся к нему сущности (организацию, ОПО, экспертизу, реквизиты самого документа и список оборудования, если есть).',
  ].join('\n');
}

function sanitizeFileName(rawName: unknown): string {
  if (typeof rawName !== 'string') return 'document';
  const base = path.basename(rawName).replace(/[\u0000-\u001f<>:"/\\|?*]/g, '_').trim();
  return base.slice(0, 180) || 'document';
}

function getExtension(fileName: string): string {
  const parts = fileName.split('.');
  return parts.length > 1 ? parts.pop()!.toLowerCase() : '';
}

function isGeminiApiKeyConfigured(): boolean {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

async function handleRecognize(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  try {
    const body = req.body as {
      fileName?: unknown;
      mimeType?: unknown;
      base64Data?: unknown;
      extractedText?: unknown;
    } | null;

    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'Некорректное тело запроса' });
      return;
    }

    const safeFileName = sanitizeFileName(body.fileName);
    const ext = getExtension(safeFileName);

    if (ext === 'zip') {
      res.status(400).json({
        code: 'ARCHIVE_STAGE_2',
        error: 'Пакетная распаковка ZIP-архивов предусмотрена на последующем этапе. Загрузите файлы PDF, DOCX, XLSX, XLS, JPG или PNG напрямую.',
      });
      return;
    }

    if (!ALLOWED_EXTENSIONS.has(ext)) {
      res.status(400).json({
        error: `Формат файла «.${ext || '?'}» не поддерживается. Допустимы: PDF, DOCX, XLSX, XLS, JPG, PNG, WEBP.`,
      });
      return;
    }

    if (typeof body.base64Data !== 'string' || !body.base64Data.trim()) {
      res.status(400).json({ error: 'Отсутствуют данные файла для распознавания' });
      return;
    }

    const cleanBase64 = body.base64Data.replace(/^data:[^;]+;base64,/, '').trim();
    const buffer = Buffer.from(cleanBase64, 'base64');

    if (buffer.length === 0) {
      res.status(400).json({ error: 'Файл пуст или повреждён' });
      return;
    }

    if (buffer.length > MAX_FILE_BYTES) {
      res.status(413).json({
        error: `Размер файла превышает ограничение ${Math.round(MAX_FILE_BYTES / (1024 * 1024))} МБ`,
      });
      return;
    }

    if (!isGeminiApiKeyConfigured()) {
      res.status(503).json({
        code: 'MISSING_API_KEY',
        error: 'Сервер распознавания не настроен: отсутствует серверный ключ GEMINI_API_KEY.',
      });
      return;
    }

    const expectedMime = MIME_BY_EXTENSION[ext];
    const requestedMime = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    const effectiveMime =
      MULTIMODAL_MIME_TYPES.has(requestedMime) ? requestedMime : expectedMime;

    let textContent =
      typeof body.extractedText === 'string' && body.extractedText.trim()
        ? body.extractedText.trim().slice(0, MAX_EXTRACTED_CHARS)
        : '';

    if (!MULTIMODAL_MIME_TYPES.has(effectiveMime)) {
      if (!textContent) {
        if (ext === 'docx') {
          textContent = await extractDocxText(buffer);
        } else if (ext === 'xlsx' || ext === 'xls') {
          textContent = extractSpreadsheetText(buffer);
        }
      }

      if (!textContent) {
        res.status(422).json({
          error: `Не удалось извлечь текст из файла «${safeFileName}». Проверьте, что документ не пустой и не защищён паролем.`,
        });
        return;
      }
    }

    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const promptText = buildRecognitionPrompt(safeFileName, ext);
    const contents = MULTIMODAL_MIME_TYPES.has(effectiveMime)
      ? [
          {
            inlineData: {
              data: cleanBase64,
              mimeType: effectiveMime,
            },
          },
          promptText,
        ]
      : `${promptText}\n\n=== ИЗВЛЕЧЁННОЕ СОДЕРЖИМОЕ ДОКУМЕНТА ===\n${textContent}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents,
      config: {
        responseMimeType: 'application/json',
        responseSchema: RECOGNITION_RESPONSE_SCHEMA,
        temperature: 0.1,
      },
    });

    const rawJson = response.text;
    if (!rawJson) {
      res.status(502).json({
        error: 'Модель распознавания вернула пустой ответ. Повторите попытку.',
      });
      return;
    }

    const parsed = JSON.parse(rawJson);
    res.json({
      fileName: safeFileName,
      format: ext.toUpperCase(),
      extractedTextPreview: textContent ? textContent.slice(0, 4000) : undefined,
      recognized: parsed,
    });
  } catch (error) {
    console.error('Document recognition error:', error);
    const message =
      error instanceof Error
        ? error.message
        : 'Непредвиденная ошибка распознавания документа';
    res.status(500).json({ error: `Ошибка распознавания: ${message}` });
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '28mb' }));

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      recognitionConfigured: isGeminiApiKeyConfigured(),
      supportedFormats: Array.from(ALLOWED_EXTENSIONS),
      upcomingConnectors: ['zip_archives', 'external_api'],
    });
  });

  app.post('/api/intake/recognize', handleRecognize);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.use('*', async (req, res, next) => {
      if (req.originalUrl.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const templatePath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(templatePath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CRM-PB server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
