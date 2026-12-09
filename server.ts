import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas } from '@napi-rs/canvas';
import { createWorker, type Worker } from 'tesseract.js';
import { parseOpoCharacterizingDocument } from './src/lib/opo-characterizing-import';
import { recognizeDocumentFromText } from './src/lib/document-text-recognition';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_EXTRACTED_CHARS = 180_000;
const MAX_OCR_PAGES = 8;
const OCR_RENDER_SCALE = 2;
const MIN_TEXT_LAYER_CHARS = 40;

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

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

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

/**
 * Локальный контур распознавания. Документы с персональными данными
 * не покидают сервер: текст извлекается парсерами, сканы — локальным OCR.
 * Языковые модели поставляются артефактом деплоя (npm run ocr:data), не через git.
 */
const TESSERACT_DATA_DIR = process.env.TESSERACT_DATA_DIR
  ? path.resolve(process.env.TESSERACT_DATA_DIR)
  : path.resolve(__dirname, 'tesseract-data');
const OCR_LANGUAGES = ['rus', 'eng'];
const MIN_MODEL_BYTES = 1_000_000;

/** Языки, для которых нет пригодного файла модели. Пустой массив — OCR готов. */
function missingOcrModels(): string[] {
  return OCR_LANGUAGES.filter((lang) => {
    try {
      return fs.statSync(path.join(TESSERACT_DATA_DIR, `${lang}.traineddata`)).size < MIN_MODEL_BYTES;
    } catch {
      return true;
    }
  });
}

const OCR_SETUP_HINT = `Выполните «npm run ocr:data» (каталог моделей: ${TESSERACT_DATA_DIR})`;

let ocrWorkerPromise: Promise<Worker> | null = null;

function getOcrWorker(): Promise<Worker> {
  if (!ocrWorkerPromise) {
    ocrWorkerPromise = createWorker(OCR_LANGUAGES, 1, {
      langPath: TESSERACT_DATA_DIR,
      cachePath: TESSERACT_DATA_DIR,
      gzip: false,
      cacheMethod: 'none',
      logger: () => {},
    }).catch((error) => {
      ocrWorkerPromise = null;
      throw error;
    });
  }
  return ocrWorkerPromise;
}

async function ocrImage(buffer: Buffer): Promise<string> {
  const worker = await getOcrWorker();
  const { data } = await worker.recognize(buffer);
  return data.text || '';
}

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

type PageLayoutItem = { str: string; x: number; y: number; page: number };

async function extractPdfLayout(buffer: Buffer): Promise<PageLayoutItem[][]> {
  const data = new Uint8Array(buffer);
  const document = await getDocument({ data, useSystemFonts: true }).promise;
  const pages: PageLayoutItem[][] = [];

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();
    pages.push(
      content.items
        .filter((item): item is typeof item & { str: string } => 'str' in item && Boolean(item.str.trim()))
        .map((item) => {
          const textItem = item as { str: string; transform: number[] };
          return {
            str: textItem.str,
            x: textItem.transform[4],
            y: textItem.transform[5],
            page: pageNumber,
          };
        })
    );
  }

  return pages;
}

/** Восстановление читаемого текста из координатной раскладки PDF. */
function layoutToText(pages: PageLayoutItem[][]): string {
  const blocks: string[] = [];

  for (const items of pages) {
    const rows = new Map<number, PageLayoutItem[]>();
    for (const item of items) {
      const key = Math.round(item.y / 4);
      const row = rows.get(key);
      if (row) row.push(item);
      else rows.set(key, [item]);
    }

    const lines = Array.from(rows.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([, cells]) =>
        cells
          .sort((a, b) => a.x - b.x)
          .map((cell) => cell.str)
          .join(' ')
          .replace(/\s{2,}/g, ' ')
          .trim()
      )
      .filter(Boolean);

    if (lines.length > 0) blocks.push(lines.join('\n'));
  }

  return blocks.join('\n\n').slice(0, MAX_EXTRACTED_CHARS);
}

/** Рендер страниц PDF в PNG для OCR (сканы без текстового слоя). */
async function renderPdfPages(buffer: Buffer, maxPages: number): Promise<Buffer[]> {
  const data = new Uint8Array(buffer);
  const document = await getDocument({ data, useSystemFonts: true, disableFontFace: true }).promise;
  const images: Buffer[] = [];
  const pageCount = Math.min(document.numPages, maxPages);

  for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const viewport = page.getViewport({ scale: OCR_RENDER_SCALE });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const context = canvas.getContext('2d');
    await page.render({
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      canvasContext: context as any,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      canvas: canvas as any,
      viewport,
    }).promise;
    images.push(canvas.toBuffer('image/png'));
  }

  return images;
}

async function ocrPdf(buffer: Buffer): Promise<string> {
  const images = await renderPdfPages(buffer, MAX_OCR_PAGES);
  const parts: string[] = [];
  let totalLength = 0;

  for (const image of images) {
    const text = await ocrImage(image);
    if (!text.trim()) continue;
    parts.push(text);
    totalLength += text.length;
    if (totalLength >= MAX_EXTRACTED_CHARS) break;
  }

  return parts.join('\n\n').slice(0, MAX_EXTRACTED_CHARS);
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

function countMeaningfulChars(text: string): number {
  return text.replace(/\s/g, '').length;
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

    const clientText =
      typeof body.extractedText === 'string' && body.extractedText.trim()
        ? body.extractedText.trim().slice(0, MAX_EXTRACTED_CHARS)
        : '';

    const missingModels = missingOcrModels();

    // 1. PDF: сначала специализированный парсер формы ОПО, затем текстовый слой, затем OCR.
    if (ext === 'pdf') {
      let layout: PageLayoutItem[][] | null = null;
      try {
        layout = await extractPdfLayout(buffer);
      } catch (error) {
        console.warn('PDF text layer extraction failed:', error);
      }

      if (layout) {
        const structured = parseOpoCharacterizingDocument(layout);
        if (structured) {
          res.json({
            fileName: safeFileName,
            format: ext.toUpperCase(),
            parser: 'opo-characterizing',
            recognized: structured,
          });
          return;
        }
      }

      let text = layout ? layoutToText(layout) : '';
      let usedOcr = false;

      if (countMeaningfulChars(text) < MIN_TEXT_LAYER_CHARS) {
        if (missingModels.length > 0) {
          res.status(503).json({
            code: 'OCR_DATA_MISSING',
            error: `PDF не содержит текстового слоя, а модели OCR не установлены (${missingModels.join(', ')}). ${OCR_SETUP_HINT}`,
          });
          return;
        }
        try {
          const ocrText = await ocrPdf(buffer);
          if (countMeaningfulChars(ocrText) > countMeaningfulChars(text)) {
            text = ocrText;
            usedOcr = true;
          }
        } catch (error) {
          console.error('PDF OCR failed:', error);
        }
      }

      if (!text.trim()) {
        res.status(422).json({
          error: `Не удалось извлечь текст из файла «${safeFileName}». Документ пуст, защищён паролем или скан нечитаемого качества.`,
        });
        return;
      }

      const recognized = recognizeDocumentFromText(text, safeFileName);
      recognized.isScanOrImage = usedOcr;

      res.json({
        fileName: safeFileName,
        format: ext.toUpperCase(),
        parser: usedOcr ? 'local-ocr' : 'local-text',
        extractedTextPreview: text.slice(0, 4000),
        recognized,
      });
      return;
    }

    // 2. Изображения: только локальный OCR.
    if (IMAGE_EXTENSIONS.has(ext)) {
      if (missingModels.length > 0) {
        res.status(503).json({
          code: 'OCR_DATA_MISSING',
          error: `Распознавание изображений недоступно: не установлены модели OCR (${missingModels.join(', ')}). ${OCR_SETUP_HINT}`,
        });
        return;
      }

      let text = '';
      try {
        text = await ocrImage(buffer);
      } catch (error) {
        console.error('Image OCR failed:', error);
        res.status(500).json({
          error: 'Локальное распознавание изображения не удалось. Проверьте, что файл не повреждён.',
        });
        return;
      }

      if (countMeaningfulChars(text) < MIN_TEXT_LAYER_CHARS) {
        res.status(422).json({
          error: `На изображении «${safeFileName}» не найден читаемый текст. Загрузите скан лучшего качества или PDF с текстовым слоем.`,
        });
        return;
      }

      const recognized = recognizeDocumentFromText(text, safeFileName);
      recognized.isScanOrImage = true;

      res.json({
        fileName: safeFileName,
        format: ext.toUpperCase(),
        parser: 'local-ocr',
        extractedTextPreview: text.slice(0, 4000),
        recognized,
      });
      return;
    }

    // 3. DOCX / XLSX / XLS: текст извлекается локально.
    let text = clientText;
    if (!text) {
      if (ext === 'docx') {
        text = await extractDocxText(buffer);
      } else if (ext === 'xlsx' || ext === 'xls') {
        text = extractSpreadsheetText(buffer);
      }
    }

    if (!text.trim()) {
      res.status(422).json({
        error: `Не удалось извлечь текст из файла «${safeFileName}». Проверьте, что документ не пустой и не защищён паролем.`,
      });
      return;
    }

    const recognized = recognizeDocumentFromText(text, safeFileName);

    res.json({
      fileName: safeFileName,
      format: ext.toUpperCase(),
      parser: 'local-text',
      extractedTextPreview: text.slice(0, 4000),
      recognized,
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
    const missing = missingOcrModels();
    res.json({
      ok: true,
      recognitionConfigured: true,
      recognitionEngine: 'local',
      ocrLanguages: OCR_LANGUAGES,
      ocrReady: missing.length === 0,
      ocrDataDir: TESSERACT_DATA_DIR,
      externalServicesUsed: false,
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
    console.log(`Recognition: local only (text parsers + Tesseract OCR ${OCR_LANGUAGES.join('+')})`);

    const missing = missingOcrModels();
    if (missing.length > 0) {
      console.warn(
        `OCR: нет моделей ${missing.join(', ')} в ${TESSERACT_DATA_DIR}. Сканы и изображения распознаваться не будут. ${OCR_SETUP_HINT}`
      );
    } else {
      console.log(`OCR: модели ${OCR_LANGUAGES.join('+')} найдены в ${TESSERACT_DATA_DIR}`);
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
