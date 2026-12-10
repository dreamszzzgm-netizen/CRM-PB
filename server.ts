import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createCanvas } from '@napi-rs/canvas';
import { createWorker, type Worker } from 'tesseract.js';
import { parseOpoCharacterizingDocument } from './src/lib/opo-characterizing-import.ts';
import { recognizeDocumentFromText } from './src/lib/document-text-recognition.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_PORT = process.env.PORT !== undefined ? Number(process.env.PORT) : 3000;
const DEFAULT_MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB
const DEFAULT_MAX_EXTRACTED_CHARS = 180_000;
const DEFAULT_MAX_PDF_PAGES = 100;
const DEFAULT_MAX_OCR_PAGES = 8;
const DEFAULT_MAX_DOCX_XML_FILES = 64;
const DEFAULT_MAX_DOCX_UNCOMPRESSED_BYTES = 20 * 1024 * 1024;
const DEFAULT_MAX_SPREADSHEET_SHEETS = 20;
const DEFAULT_MAX_SPREADSHEET_ROWS = 2500;
const DEFAULT_MAX_SPREADSHEET_COLS = 60;
const DEFAULT_MAX_SPREADSHEET_UNCOMPRESSED_BYTES = 30 * 1024 * 1024;
const DEFAULT_MAX_CONCURRENT_JOBS = 2;
const DEFAULT_MAX_QUEUE_LENGTH = 8;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
const DEFAULT_RATE_LIMIT_MAX_REQUESTS = 30;
const DEFAULT_RECOGNITION_TIMEOUT_MS = 45_000;

const OCR_RENDER_SCALE = 2;
const MAX_PDF_CANVAS_DIM = 4096;
const MAX_PDF_CANVAS_PIXELS = 12_000_000;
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

const OCR_LANGUAGES = ['rus', 'eng'];
const MIN_MODEL_BYTES = 1_000_000;

class RecognitionLimitError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(message: string, statusCode = 413, code = 'DOCUMENT_LIMIT_EXCEEDED') {
    super(message);
    this.name = 'RecognitionLimitError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

class RecognitionTimeoutError extends Error {
  constructor(message = 'Превышено время ожидания распознавания документа') {
    super(message);
    this.name = 'RecognitionTimeoutError';
  }
}

export interface CreateAppOptions {
  env?: string;
  tesseractDataDir?: string;
  maxFileBytes?: number;
  maxExtractedChars?: number;
  maxPdfPages?: number;
  maxOcrPages?: number;
  maxDocxXmlFiles?: number;
  maxDocxUncompressedBytes?: number;
  maxSpreadsheetSheets?: number;
  maxSpreadsheetRows?: number;
  maxSpreadsheetCols?: number;
  maxSpreadsheetUncompressedBytes?: number;
  maxConcurrentJobs?: number;
  maxQueueLength?: number;
  rateLimitWindowMs?: number;
  rateLimitMaxRequests?: number;
  recognitionTimeoutMs?: number;
  authToken?: string;
  distDir?: string;
  ocrRecognizer?: (buffer: Buffer) => Promise<string>;
}

interface RuntimeLimits {
  maxFileBytes: number;
  maxExtractedChars: number;
  maxPdfPages: number;
  maxOcrPages: number;
  maxDocxXmlFiles: number;
  maxDocxUncompressedBytes: number;
  maxSpreadsheetSheets: number;
  maxSpreadsheetRows: number;
  maxSpreadsheetCols: number;
  maxSpreadsheetUncompressedBytes: number;
  recognitionTimeoutMs: number;
}

function defaultTesseractDataDir(): string {
  return process.env.TESSERACT_DATA_DIR
    ? path.resolve(process.env.TESSERACT_DATA_DIR)
    : path.resolve(__dirname, 'tesseract-data');
}

/** Языки, для которых нет пригодного файла модели. Пустой массив — OCR готов. */
export function missingOcrModels(tesseractDataDir = defaultTesseractDataDir()): string[] {
  return OCR_LANGUAGES.filter((lang) => {
    try {
      return fs.statSync(path.join(tesseractDataDir, `${lang}.traineddata`)).size < MIN_MODEL_BYTES;
    } catch {
      return true;
    }
  });
}

function formatOcrSetupHint(tesseractDataDir: string): string {
  return `Выполните «npm run ocr:data» (каталог моделей: ${tesseractDataDir})`;
}

const ocrWorkersByDir = new Map<string, Promise<Worker>>();

function getOcrWorker(tesseractDataDir: string): Promise<Worker> {
  let workerPromise = ocrWorkersByDir.get(tesseractDataDir);
  if (!workerPromise) {
    workerPromise = createWorker(OCR_LANGUAGES, 1, {
      langPath: tesseractDataDir,
      cachePath: tesseractDataDir,
      gzip: false,
      cacheMethod: 'none',
      logger: () => {},
    }).catch((error) => {
      ocrWorkersByDir.delete(tesseractDataDir);
      throw error;
    });
    ocrWorkersByDir.set(tesseractDataDir, workerPromise);
  }
  return workerPromise;
}

async function recognizeImageWithTesseract(buffer: Buffer, tesseractDataDir: string): Promise<string> {
  const worker = await getOcrWorker(tesseractDataDir);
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

function getZipEntryDeclaredSize(entry: JSZip.JSZipObject): number {
  const internal = entry as unknown as { _data?: { uncompressedSize?: number } };
  const size = internal?._data?.uncompressedSize;
  return typeof size === 'number' && Number.isFinite(size) && size >= 0 ? size : 0;
}

interface TextExtractionResult {
  text: string;
  truncated: boolean;
  warnings: string[];
}

async function extractDocxText(
  buffer: Buffer,
  limits: RuntimeLimits,
  signal: AbortSignal
): Promise<TextExtractionResult> {
  const zip = await JSZip.loadAsync(buffer);
  const allEntryNames = Object.keys(zip.files);
  if (allEntryNames.length > 2000) {
    throw new RecognitionLimitError('Архив DOCX содержит слишком много внутренних файлов');
  }

  const allCandidates = allEntryNames
    .filter((name) => /^word\/(document|header\d*|footer\d*)\.xml$/i.test(name))
    .sort((a, b) => {
      if (a === 'word/document.xml') return -1;
      if (b === 'word/document.xml') return 1;
      return a.localeCompare(b);
    });

  const warnings: string[] = [];
  let truncated = false;
  if (allCandidates.length > limits.maxDocxXmlFiles) {
    truncated = true;
    warnings.push(
      `Обработаны первые ${limits.maxDocxXmlFiles} из ${allCandidates.length} XML-частей DOCX.`
    );
  }
  const candidateFiles = allCandidates.slice(0, limits.maxDocxXmlFiles);

  const parts: string[] = [];
  let totalDecodedBytes = 0;
  let totalLength = 0;
  const utf8Decoder = new TextDecoder('utf-8');

  for (const name of candidateFiles) {
    if (signal.aborted) {
      throw new RecognitionTimeoutError();
    }
    const file = zip.files[name];
    if (!file || file.dir) continue;

    const declaredSize = getZipEntryDeclaredSize(file);
    if (totalDecodedBytes + declaredSize > limits.maxDocxUncompressedBytes) {
      throw new RecognitionLimitError(
        'Распакованный объём DOCX превышает допустимое ограничение'
      );
    }

    const rawBytes = await file.async('uint8array');
    totalDecodedBytes += rawBytes.byteLength;
    if (totalDecodedBytes > limits.maxDocxUncompressedBytes) {
      throw new RecognitionLimitError(
        'Распакованный объём DOCX превышает допустимое ограничение'
      );
    }

    const xml = utf8Decoder.decode(rawBytes);
    const plain = xmlToPlainText(xml);
    if (!plain) continue;
    parts.push(plain);
    totalLength += plain.length;
    if (totalLength >= limits.maxExtractedChars) {
      truncated = true;
      warnings.push(
        `Извлечённый текст DOCX сокращён до ${limits.maxExtractedChars} символов.`
      );
      break;
    }
  }

  const combined = parts.join('\n\n');
  if (combined.length > limits.maxExtractedChars && !truncated) {
    truncated = true;
    warnings.push(
      `Извлечённый текст DOCX сокращён до ${limits.maxExtractedChars} символов.`
    );
  }

  return {
    text: combined.slice(0, limits.maxExtractedChars),
    truncated,
    warnings,
  };
}

async function extractSpreadsheetText(
  buffer: Buffer,
  limits: RuntimeLimits,
  signal: AbortSignal
): Promise<TextExtractionResult> {
  if (signal.aborted) {
    throw new RecognitionTimeoutError();
  }

  // XLSX является ZIP-контейнером — проверяем число записей и заявленный размер до XLSX.read.
  const isZipContainer = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
  if (isZipContainer) {
    const zip = await JSZip.loadAsync(buffer);
    const entries = Object.values(zip.files);
    if (entries.length > 500) {
      throw new RecognitionLimitError('Таблица XLSX содержит слишком много внутренних файлов');
    }
    let declaredTotal = 0;
    for (const entry of entries) {
      if (entry.dir) continue;
      declaredTotal += getZipEntryDeclaredSize(entry);
      if (declaredTotal > limits.maxSpreadsheetUncompressedBytes) {
        throw new RecognitionLimitError(
          'Распакованный объём таблицы XLSX превышает допустимое ограничение'
        );
      }
    }
  }

  const workbook = XLSX.read(buffer, {
    type: 'buffer',
    raw: false,
    cellText: true,
    cellDates: true,
    sheetRows: limits.maxSpreadsheetRows + 1,
  });

  const warnings: string[] = [];
  let truncated = false;

  if (workbook.SheetNames.length > limits.maxSpreadsheetSheets) {
    truncated = true;
    warnings.push(
      `Обработаны первые ${limits.maxSpreadsheetSheets} из ${workbook.SheetNames.length} листов таблицы.`
    );
  }

  const sheetsToRead = workbook.SheetNames.slice(0, limits.maxSpreadsheetSheets);
  const sections: string[] = [];
  let totalLength = 0;
  let rowCapHit = false;
  let colCapHit = false;

  for (const sheetName of sheetsToRead) {
    if (signal.aborted) {
      throw new RecognitionTimeoutError();
    }
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: false,
      defval: '',
    });

    if (rows.length > limits.maxSpreadsheetRows) {
      rowCapHit = true;
    }

    const boundedRows = rows.slice(0, limits.maxSpreadsheetRows);
    const lines = boundedRows
      .map((row) => {
        const arr = Array.isArray(row) ? row : [];
        if (arr.length > limits.maxSpreadsheetCols) {
          colCapHit = true;
        }
        return arr
          .slice(0, limits.maxSpreadsheetCols)
          .map((cell) => String(cell ?? '').trim())
          .filter(Boolean)
          .join(' | ');
      })
      .filter(Boolean);

    if (lines.length > 0) {
      const block = `[Лист: ${sheetName}]\n${lines.join('\n')}`;
      sections.push(block);
      totalLength += block.length;
      if (totalLength >= limits.maxExtractedChars) {
        truncated = true;
        warnings.push(
          `Извлечённый текст таблицы сокращён до ${limits.maxExtractedChars} символов.`
        );
        break;
      }
    }
  }

  if (rowCapHit) {
    truncated = true;
    warnings.push(
      `Количество строк на листе ограничено первыми ${limits.maxSpreadsheetRows}.`
    );
  }
  if (colCapHit) {
    truncated = true;
    warnings.push(
      `Количество колонок на листе ограничено первыми ${limits.maxSpreadsheetCols}.`
    );
  }

  const combined = sections.join('\n\n');
  if (combined.length > limits.maxExtractedChars && !truncated) {
    truncated = true;
    warnings.push(
      `Извлечённый текст таблицы сокращён до ${limits.maxExtractedChars} символов.`
    );
  }

  return {
    text: combined.slice(0, limits.maxExtractedChars),
    truncated,
    warnings,
  };
}

type PageLayoutItem = { str: string; x: number; y: number; page: number };

interface PdfLayoutResult {
  pages: PageLayoutItem[][];
  totalPages: number;
  processedPages: number;
  truncated: boolean;
}

async function extractPdfLayout(
  buffer: Buffer,
  maxPdfPages: number,
  signal: AbortSignal
): Promise<PdfLayoutResult> {
  const data = new Uint8Array(buffer);
  const loadingTask = getDocument({ data, useSystemFonts: true });
  let document: Awaited<typeof loadingTask.promise> | undefined;
  try {
    document = await loadingTask.promise;
    const totalPages = document.numPages;
    const processedPages = Math.min(totalPages, maxPdfPages);
    const pages: PageLayoutItem[][] = [];

    for (let pageNumber = 1; pageNumber <= processedPages; pageNumber += 1) {
      if (signal.aborted) {
        throw new RecognitionTimeoutError();
      }
      const page = await document.getPage(pageNumber);
      try {
        const content = await page.getTextContent();
        pages.push(
          content.items
            .filter(
              (item): item is typeof item & { str: string } =>
                'str' in item && Boolean(item.str.trim())
            )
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
      } finally {
        page.cleanup();
      }
    }

    return {
      pages,
      totalPages,
      processedPages,
      truncated: totalPages > maxPdfPages,
    };
  } finally {
    try {
      await document?.cleanup?.();
    } catch {
      // ignore cleanup errors
    }
    try {
      await loadingTask.destroy();
    } catch {
      // ignore destroy errors
    }
  }
}

/** Восстановление читаемого текста из координатной раскладки одной страницы PDF. */
function pageItemsToText(items: PageLayoutItem[]): string {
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

  return lines.join('\n');
}

function computeBoundedScale(baseWidth: number, baseHeight: number): number {
  const safeW = Math.max(baseWidth, 1);
  const safeH = Math.max(baseHeight, 1);
  const maxByDim = Math.min(MAX_PDF_CANVAS_DIM / safeW, MAX_PDF_CANVAS_DIM / safeH);
  const maxByPixels = Math.sqrt(MAX_PDF_CANVAS_PIXELS / (safeW * safeH));
  return Math.max(0.25, Math.min(OCR_RENDER_SCALE, maxByDim, maxByPixels));
}

/** Рендер и OCR выбранных страниц PDF с соблюдением лимитов холста и порядка страниц. */
async function ocrSelectedPdfPages(
  buffer: Buffer,
  pageNumbers: number[],
  ocrFn: (img: Buffer) => Promise<string>,
  signal: AbortSignal
): Promise<Map<number, string>> {
  const results = new Map<number, string>();
  if (pageNumbers.length === 0) return results;

  const data = new Uint8Array(buffer);
  const loadingTask = getDocument({ data, useSystemFonts: true, disableFontFace: true });
  let document: Awaited<typeof loadingTask.promise> | undefined;
  try {
    document = await loadingTask.promise;
    for (const pageNumber of pageNumbers) {
      if (signal.aborted) {
        throw new RecognitionTimeoutError();
      }
      if (pageNumber < 1 || pageNumber > document.numPages) continue;

      const page = await document.getPage(pageNumber);
      let pngBuffer: Buffer;
      try {
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = computeBoundedScale(baseViewport.width, baseViewport.height);
        const viewport = page.getViewport({ scale });
        const width = Math.max(1, Math.min(MAX_PDF_CANVAS_DIM, Math.ceil(viewport.width)));
        const height = Math.max(1, Math.min(MAX_PDF_CANVAS_DIM, Math.ceil(viewport.height)));
        const canvas = createCanvas(width, height);
        const context = canvas.getContext('2d');
        await page.render({
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          canvasContext: context as any,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          canvas: canvas as any,
          viewport,
        }).promise;
        pngBuffer = canvas.toBuffer('image/png');
      } finally {
        page.cleanup();
      }

      if (signal.aborted) {
        throw new RecognitionTimeoutError();
      }
      const recognizedText = await ocrFn(pngBuffer);
      results.set(pageNumber, recognizedText);
    }
    return results;
  } finally {
    try {
      await document?.cleanup?.();
    } catch {
      // ignore cleanup errors
    }
    try {
      await loadingTask.destroy();
    } catch {
      // ignore destroy errors
    }
  }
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

function decodeStrictBase64(raw: string, maxBytes: number): Buffer {
  const withoutPrefix = raw.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '');
  if (
    !withoutPrefix ||
    withoutPrefix.length % 4 !== 0 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(withoutPrefix)
  ) {
    throw new RecognitionLimitError('Некорректные base64-данные файла', 400, 'INVALID_BASE64');
  }

  const padding = withoutPrefix.endsWith('==') ? 2 : withoutPrefix.endsWith('=') ? 1 : 0;
  const estimatedBytes = Math.floor((withoutPrefix.length * 3) / 4) - padding;
  if (estimatedBytes > maxBytes) {
    throw new RecognitionLimitError(
      `Размер файла превышает ограничение ${Math.round(maxBytes / (1024 * 1024))} МБ`,
      413,
      'FILE_TOO_LARGE'
    );
  }

  const buffer = Buffer.from(withoutPrefix, 'base64');
  if (buffer.length === 0) {
    throw new RecognitionLimitError('Файл пуст или повреждён', 400, 'EMPTY_FILE');
  }
  if (buffer.length > maxBytes) {
    throw new RecognitionLimitError(
      `Размер файла превышает ограничение ${Math.round(maxBytes / (1024 * 1024))} МБ`,
      413,
      'FILE_TOO_LARGE'
    );
  }
  return buffer;
}

function timingSafeBearerEquals(authHeader: string | undefined, expectedToken: string): boolean {
  if (!authHeader) return false;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) return false;
  const providedHash = crypto.createHash('sha256').update(match[1], 'utf8').digest();
  const expectedHash = crypto.createHash('sha256').update(expectedToken, 'utf8').digest();
  return crypto.timingSafeEqual(providedHash, expectedHash);
}

interface QueuedJob {
  resolve: () => void;
  reject: (err: Error) => void;
  settled: boolean;
}

export class JobConcurrencyLimiter {
  private readonly maxConcurrent: number;
  private readonly maxQueue: number;
  private active = 0;
  private queue: QueuedJob[] = [];

  constructor(maxConcurrent: number, maxQueue: number) {
    this.maxConcurrent = maxConcurrent;
    this.maxQueue = maxQueue;
  }

  /** Количество живых ожидающих задач — отменённые записи не учитываются. */
  get queueLength(): number {
    return this.queue.filter((entry) => !entry.settled).length;
  }

  async run<T>(signal: AbortSignal, fn: () => Promise<T>): Promise<T> {
    if (this.active >= this.maxConcurrent) {
      if (this.queueLength >= this.maxQueue) {
        throw new RecognitionLimitError(
          'Сервер распознавания перегружен, повторите попытку чуть позже',
          503,
          'SERVER_BUSY'
        );
      }
      await new Promise<void>((resolve, reject) => {
        // В очередь кладётся тот же объект, который удаляет onAbort.
        // Раньше здесь создавался второй объект, и отменённые задачи оставались в очереди.
        const entry: QueuedJob = {
          resolve: () => {},
          reject: () => {},
          settled: false,
        };
        const onAbort = () => {
          entry.reject(new RecognitionTimeoutError());
        };
        entry.resolve = () => {
          if (entry.settled) return;
          entry.settled = true;
          signal.removeEventListener('abort', onAbort);
          this.queue = this.queue.filter((item) => item !== entry);
          resolve();
        };
        entry.reject = (err: Error) => {
          if (entry.settled) return;
          entry.settled = true;
          signal.removeEventListener('abort', onAbort);
          this.queue = this.queue.filter((item) => item !== entry);
          reject(err);
        };
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });
        this.queue.push(entry);
      });
    }

    if (signal.aborted) throw new RecognitionTimeoutError();

    this.active += 1;
    try {
      return await fn();
    } finally {
      this.active -= 1;
      // Пропускаем отменённые записи, иначе следующий живой запрос не проснётся.
      while (this.queue.length > 0) {
        const next = this.queue.shift()!;
        if (next.settled) continue;
        next.resolve();
        break;
      }
    }
  }
}

class SlidingWindowRateLimiter {
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly hits = new Map<string, number[]>();

  constructor(windowMs: number, maxRequests: number) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
  }

  check(key: string): { allowed: boolean; retryAfterSeconds: number } {
    if (this.maxRequests <= 0) return { allowed: true, retryAfterSeconds: 0 };
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) || []).filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      this.hits.set(key, recent);
      const oldest = recent[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      return { allowed: false, retryAfterSeconds };
    }

    recent.push(now);
    this.hits.set(key, recent);

    if (this.hits.size > 1000) {
      for (const [entryKey, timestamps] of this.hits.entries()) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          this.hits.delete(entryKey);
        }
      }
    }

    return { allowed: true, retryAfterSeconds: 0 };
  }
}

async function runWithTimeout<T>(
  controller: AbortController,
  timeoutMs: number,
  work: () => Promise<T>
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new RecognitionTimeoutError());
    }, timeoutMs);
  });

  try {
    return await Promise.race([work(), timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function createApp(options: CreateAppOptions = {}) {
  const env = options.env ?? process.env.NODE_ENV ?? 'development';
  const tesseractDataDir = options.tesseractDataDir ?? defaultTesseractDataDir();
  const authToken = (options.authToken ?? process.env.RECOGNIZE_AUTH_TOKEN ?? '').trim();
  const limits: RuntimeLimits = {
    maxFileBytes: options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES,
    maxExtractedChars: options.maxExtractedChars ?? DEFAULT_MAX_EXTRACTED_CHARS,
    maxPdfPages: options.maxPdfPages ?? DEFAULT_MAX_PDF_PAGES,
    maxOcrPages: options.maxOcrPages ?? DEFAULT_MAX_OCR_PAGES,
    maxDocxXmlFiles: options.maxDocxXmlFiles ?? DEFAULT_MAX_DOCX_XML_FILES,
    maxDocxUncompressedBytes:
      options.maxDocxUncompressedBytes ?? DEFAULT_MAX_DOCX_UNCOMPRESSED_BYTES,
    maxSpreadsheetSheets: options.maxSpreadsheetSheets ?? DEFAULT_MAX_SPREADSHEET_SHEETS,
    maxSpreadsheetRows: options.maxSpreadsheetRows ?? DEFAULT_MAX_SPREADSHEET_ROWS,
    maxSpreadsheetCols: options.maxSpreadsheetCols ?? DEFAULT_MAX_SPREADSHEET_COLS,
    maxSpreadsheetUncompressedBytes:
      options.maxSpreadsheetUncompressedBytes ?? DEFAULT_MAX_SPREADSHEET_UNCOMPRESSED_BYTES,
    recognitionTimeoutMs: options.recognitionTimeoutMs ?? DEFAULT_RECOGNITION_TIMEOUT_MS,
  };

  const ocrFn =
    options.ocrRecognizer ?? ((img: Buffer) => recognizeImageWithTesseract(img, tesseractDataDir));

  const limiter = new JobConcurrencyLimiter(
    options.maxConcurrentJobs ?? DEFAULT_MAX_CONCURRENT_JOBS,
    options.maxQueueLength ?? DEFAULT_MAX_QUEUE_LENGTH
  );

  const rateLimiter = new SlidingWindowRateLimiter(
    options.rateLimitWindowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS,
    options.rateLimitMaxRequests ?? DEFAULT_RATE_LIMIT_MAX_REQUESTS
  );

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '28mb' }));

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const missing = missingOcrModels(tesseractDataDir);
    res.json({
      ok: true,
      recognitionConfigured: true,
      recognitionEngine: 'local',
      ocrLanguages: OCR_LANGUAGES,
      ocrReady: missing.length === 0,
      ocrDataDir: tesseractDataDir,
      authRequired: Boolean(authToken),
      externalServicesUsed: false,
      supportedFormats: Array.from(ALLOWED_EXTENSIONS),
      upcomingConnectors: ['zip_archives', 'external_api'],
      limits: {
        maxFileBytes: limits.maxFileBytes,
        maxPdfPages: limits.maxPdfPages,
        maxOcrPages: limits.maxOcrPages,
      },
    });
  });

  app.post('/api/intake/recognize', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (authToken && !timingSafeBearerEquals(req.header('authorization'), authToken)) {
      res.status(401).json({
        code: 'UNAUTHORIZED',
        error: 'Требуется корректный токен авторизации для распознавания документов',
      });
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const rateCheck = rateLimiter.check(clientIp);
    if (!rateCheck.allowed) {
      res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
      res.status(429).json({
        code: 'RATE_LIMITED',
        error: 'Превышен лимит частоты запросов на распознавание. Повторите попытку позже.',
      });
      return;
    }

    const controller = new AbortController();
    const onClose = () => {
      if (!res.writableFinished) {
        controller.abort();
      }
    };
    res.on('close', onClose);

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
          error:
            'Пакетная распаковка ZIP-архивов предусмотрена на последующем этапе. Загрузите файлы PDF, DOCX, XLSX, XLS, JPG или PNG напрямую.',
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

      const buffer = decodeStrictBase64(body.base64Data, limits.maxFileBytes);
      const clientText =
        typeof body.extractedText === 'string' && body.extractedText.trim()
          ? body.extractedText.trim().slice(0, limits.maxExtractedChars)
          : '';
      const missingModels = missingOcrModels(tesseractDataDir);
      const ocrSetupHint = formatOcrSetupHint(tesseractDataDir);

      await runWithTimeout(controller, limits.recognitionTimeoutMs, async () => {
        await limiter.run(controller.signal, async () => {
          if (controller.signal.aborted) {
            throw new RecognitionTimeoutError();
          }

          // 1. PDF: форма ОПО -> пофайлово/постранично текстовый слой + локальный OCR для скан-страниц.
          if (ext === 'pdf') {
            let layout: PdfLayoutResult;
            try {
              layout = await extractPdfLayout(
                buffer,
                limits.maxPdfPages,
                controller.signal
              );
            } catch (error) {
              if (error instanceof RecognitionTimeoutError) throw error;
              res.status(422).json({
                error: `Не удалось прочитать PDF «${safeFileName}». Документ повреждён или защищён паролем.`,
              });
              return;
            }

            const warnings: string[] = [];
            let truncated = layout.truncated;
            if (layout.truncated) {
              warnings.push(
                `Документ содержит ${layout.totalPages} стр.; обработаны первые ${limits.maxPdfPages} стр.`
              );
            }

            const structured = parseOpoCharacterizingDocument(layout.pages);
            if (structured) {
              res.json({
                fileName: safeFileName,
                format: ext.toUpperCase(),
                parser: 'opo-characterizing',
                totalPages: layout.totalPages,
                processedPages: layout.processedPages,
                ocrPagesProcessed: 0,
                truncated,
                warnings,
                recognized: structured,
              });
              return;
            }

            const pageTexts = layout.pages.map((items) => pageItemsToText(items));
            const scannedPageNumbers: number[] = [];
            let textLayerPagesCount = 0;

            pageTexts.forEach((pageText, index) => {
              if (countMeaningfulChars(pageText) < MIN_TEXT_LAYER_CHARS) {
                scannedPageNumbers.push(index + 1);
              } else {
                textLayerPagesCount += 1;
              }
            });

            let ocrPagesProcessed = 0;
            let ocrSkippedMissingModels = false;

            if (scannedPageNumbers.length > 0) {
              if (
                textLayerPagesCount === 0 &&
                scannedPageNumbers.length === layout.pages.length &&
                missingModels.length > 0
              ) {
                res.status(503).json({
                  code: 'OCR_DATA_MISSING',
                  error: `PDF не содержит текстового слоя, а модели OCR не установлены (${missingModels.join(', ')}). ${ocrSetupHint}`,
                });
                return;
              }

              if (missingModels.length > 0) {
                ocrSkippedMissingModels = true;
                warnings.push(
                  `Часть страниц (${scannedPageNumbers.length} из ${layout.processedPages}) не содержит текстового слоя и пропущена: модели OCR не установлены (${missingModels.join(', ')}).`
                );
              } else {
                const pagesToOcr = scannedPageNumbers.slice(0, limits.maxOcrPages);
                if (scannedPageNumbers.length > limits.maxOcrPages) {
                  truncated = true;
                  warnings.push(
                    `Распознано через OCR ${limits.maxOcrPages} из ${scannedPageNumbers.length} сканированных страниц.`
                  );
                }

                const ocrResults = await ocrSelectedPdfPages(
                  buffer,
                  pagesToOcr,
                  ocrFn,
                  controller.signal
                );
                for (const pageNum of pagesToOcr) {
                  const ocrText = ocrResults.get(pageNum) || '';
                  if (
                    countMeaningfulChars(ocrText) >
                    countMeaningfulChars(pageTexts[pageNum - 1] || '')
                  ) {
                    pageTexts[pageNum - 1] = ocrText;
                    ocrPagesProcessed += 1;
                  }
                }
              }
            }

            let text = pageTexts
              .map((p) => p.trim())
              .filter(Boolean)
              .join('\n\n');

            if (text.length > limits.maxExtractedChars) {
              text = text.slice(0, limits.maxExtractedChars);
              truncated = true;
              warnings.push(
                `Извлечённый текст PDF сокращён до ${limits.maxExtractedChars} символов.`
              );
            }

            if (!text.trim()) {
              res.status(422).json({
                error: `Не удалось извлечь текст из файла «${safeFileName}». Документ пуст, защищён паролем или скан нечитаемого качества.`,
              });
              return;
            }

            const recognized = recognizeDocumentFromText(text, safeFileName);
            const usedOcr = ocrPagesProcessed > 0;
            recognized.isScanOrImage = usedOcr && textLayerPagesCount === 0;

            const parser =
              usedOcr && textLayerPagesCount > 0
                ? 'mixed-local-text+ocr'
                : usedOcr
                  ? 'local-ocr'
                  : 'local-text';

            res.json({
              fileName: safeFileName,
              format: ext.toUpperCase(),
              parser,
              totalPages: layout.totalPages,
              processedPages: layout.processedPages,
              ocrPagesProcessed,
              ocrSkippedMissingModels,
              truncated,
              warnings,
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
                error: `Распознавание изображений недоступно: не установлены модели OCR (${missingModels.join(', ')}). ${ocrSetupHint}`,
              });
              return;
            }

            let text = '';
            try {
              text = await ocrFn(buffer);
            } catch (error) {
              if (error instanceof RecognitionTimeoutError) throw error;
              res.status(500).json({
                error:
                  'Локальное распознавание изображения не удалось. Проверьте, что файл не повреждён.',
              });
              return;
            }

            if (countMeaningfulChars(text) < MIN_TEXT_LAYER_CHARS) {
              res.status(422).json({
                error: `На изображении «${safeFileName}» не найден читаемый текст. Загрузите скан лучшего качества или PDF с текстовым слоем.`,
              });
              return;
            }

            const truncated = text.length > limits.maxExtractedChars;
            const boundedText = text.slice(0, limits.maxExtractedChars);
            const warnings = truncated
              ? [`Распознанный текст сокращён до ${limits.maxExtractedChars} символов.`]
              : [];

            const recognized = recognizeDocumentFromText(boundedText, safeFileName);
            recognized.isScanOrImage = true;

            res.json({
              fileName: safeFileName,
              format: ext.toUpperCase(),
              parser: 'local-ocr',
              truncated,
              warnings,
              extractedTextPreview: boundedText.slice(0, 4000),
              recognized,
            });
            return;
          }

          // 3. DOCX / XLSX / XLS: текст извлекается локально.
          let extracted: TextExtractionResult;
          if (clientText) {
            extracted = {
              text: clientText,
              truncated: false,
              warnings: [],
            };
          } else if (ext === 'docx') {
            extracted = await extractDocxText(buffer, limits, controller.signal);
          } else {
            extracted = await extractSpreadsheetText(buffer, limits, controller.signal);
          }

          if (!extracted.text.trim()) {
            res.status(422).json({
              error: `Не удалось извлечь текст из файла «${safeFileName}». Проверьте, что документ не пустой и не защищён паролем.`,
            });
            return;
          }

          const recognized = recognizeDocumentFromText(extracted.text, safeFileName);

          res.json({
            fileName: safeFileName,
            format: ext.toUpperCase(),
            parser: 'local-text',
            truncated: extracted.truncated,
            warnings: extracted.warnings,
            extractedTextPreview: extracted.text.slice(0, 4000),
            recognized,
          });
        });
      });
    } catch (error) {
      if (res.headersSent) return;

      if (error instanceof RecognitionLimitError) {
        if (error.statusCode === 503) {
          res.setHeader('Retry-After', '5');
        }
        res.status(error.statusCode).json({
          code: error.code,
          error: error.message,
        });
        return;
      }

      if (error instanceof RecognitionTimeoutError) {
        res.status(504).json({
          code: 'RECOGNITION_TIMEOUT',
          error: error.message,
        });
        return;
      }

      const message =
        error instanceof Error
          ? error.message
          : 'Непредвиденная ошибка распознавания документа';
      res.status(500).json({ error: `Ошибка распознавания: ${message}` });
    } finally {
      res.off('close', onClose);
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Маршрут API не найден' });
  });

  if (env === 'production') {
    const distDir = options.distDir ?? path.resolve(__dirname, 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (!fs.existsSync(indexHtmlPath)) {
        res
          .status(503)
          .send('Клиентская сборка (dist/index.html) не найдена. Выполните «npm run build».');
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  } else if (env !== 'test') {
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

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) return;
    const errObj = err as { type?: string; status?: number; message?: string };
    if (errObj?.type === 'entity.too.large' || errObj?.status === 413) {
      res.status(413).json({
        code: 'PAYLOAD_TOO_LARGE',
        error: 'Размер тела запроса превышает допустимое ограничение',
      });
      return;
    }
    if (err instanceof SyntaxError && 'body' in errObj) {
      res.status(400).json({
        code: 'INVALID_JSON',
        error: 'Некорректный JSON в теле запроса',
      });
      return;
    }
    console.error('Unhandled Express error:', err);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  });

  return app;
}

export async function startServer(port = DEFAULT_PORT, options: CreateAppOptions = {}) {
  const app = await createApp(options);
  const tesseractDataDir = options.tesseractDataDir ?? defaultTesseractDataDir();

  return await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const server = app.listen(port, '0.0.0.0', () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      console.log(`CRM-PB server listening on http://0.0.0.0:${actualPort}`);
      console.log(
        `Recognition: local only (text parsers + Tesseract OCR ${OCR_LANGUAGES.join('+')})`
      );

      const missing = missingOcrModels(tesseractDataDir);
      if (missing.length > 0) {
        console.warn(
          `OCR: нет моделей ${missing.join(', ')} в ${tesseractDataDir}. Сканы и изображения распознаваться не будут. ${formatOcrSetupHint(tesseractDataDir)}`
        );
      } else {
        console.log(`OCR: модели ${OCR_LANGUAGES.join('+')} найдены в ${tesseractDataDir}`);
      }
      resolve(server);
    });
  });
}

const isMainModule =
  process.env.CRM_SERVER_NO_AUTOSTART !== '1' &&
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMainModule) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
