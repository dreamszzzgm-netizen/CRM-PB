import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { afterEach, describe, expect, it } from 'vitest';
// Явно .ts: собранный server.js в корне перехватывает резолв './server'
// и не экспортирует внутренние классы.
import { JobConcurrencyLimiter, createApp, type CreateAppOptions } from './server.ts';

const tempDirs: string[] = [];
const activeServers: Server[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crm-pb-server-test-'));
  tempDirs.push(dir);
  return dir;
}

function makeFakeOcrModelsDir(): string {
  const dir = makeTempDir();
  for (const lang of ['rus', 'eng']) {
    const filePath = path.join(dir, `${lang}.traineddata`);
    fs.writeFileSync(filePath, Buffer.alloc(1_050_000, 1));
  }
  return dir;
}

async function startTestServer(options: CreateAppOptions = {}) {
  const emptyOcrDir = options.tesseractDataDir ?? makeTempDir();
  const app = await createApp({
    env: 'test',
    tesseractDataDir: emptyOcrDir,
    ...options,
  });

  const server = await new Promise<Server>((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  activeServers.push(server);

  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    server,
  };
}

async function makeDocxBase64(bodyText: string, entryCount = 1): Promise<string> {
  const zip = new JSZip();
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
     <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
       <w:body><w:p><w:r><w:t>${bodyText}</w:t></w:r></w:p></w:body>
     </w:document>`
  );
  for (let i = 1; i < entryCount; i += 1) {
    zip.file(
      `word/header${i}.xml`,
      `<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>Доп ${i}</w:t></w:r></w:p></w:hdr>`
    );
  }
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return buf.toString('base64');
}

function makeXlsxBase64(rows: unknown[][], sheetNames = ['Лист1']): string {
  const wb = XLSX.utils.book_new();
  for (const name of sheetNames) {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  const out = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return out.toString('base64');
}

function makeMixedTwoPagePdfBase64(page1Text: string): string {
  const doc = new jsPDF();
  doc.text(page1Text, 15, 25);
  doc.addPage();
  // Страница 2 намеренно без текстового слоя (имитация отсканированной страницы)
  doc.rect(20, 20, 120, 40);
  const arrayBuffer = doc.output('arraybuffer');
  return Buffer.from(arrayBuffer).toString('base64');
}

afterEach(async () => {
  await Promise.all(
    activeServers.splice(0).map(
      (srv) =>
        new Promise<void>((resolve) => {
          srv.close(() => resolve());
        })
    )
  );
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('HTTP API сервера и лимиты парсинга', () => {
  it('отдаёт /api/health, JSON 404 на неизвестный /api/* и статику в production', async () => {
    const distDir = makeTempDir();
    fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><html><body>OK</body></html>');

    const { baseUrl } = await startTestServer({
      env: 'production',
      distDir,
    });

    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as {
      ok: boolean;
      ocrReady: boolean;
      limits: { maxPdfPages: number };
    };
    expect(health.ok).toBe(true);
    expect(health.ocrReady).toBe(false);
    expect(health.limits.maxPdfPages).toBe(100);

    const api404 = await fetch(`${baseUrl}/api/non-existent`);
    expect(api404.status).toBe(404);
    expect(api404.headers.get('content-type')).toContain('application/json');

    const spaRes = await fetch(`${baseUrl}/`);
    expect(spaRes.status).toBe(200);
    expect(await spaRes.text()).toContain('OK');
  });

  it('возвращает корректные JSON-ошибки для невалидного JSON, ZIP, base64, размера и битого PDF', async () => {
    const { baseUrl } = await startTestServer({ maxFileBytes: 1024 });

    const badJson = await fetch(`${baseUrl}/api/intake/recognize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not-json',
    });
    expect(badJson.status).toBe(400);
    expect((await badJson.json()).code).toBe('INVALID_JSON');

    const zipRes = await fetch(`${baseUrl}/api/intake/recognize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'archive.zip', base64Data: 'AAAA' }),
    });
    expect(zipRes.status).toBe(400);
    expect((await zipRes.json()).code).toBe('ARCHIVE_STAGE_2');

    const badBase64 = await fetch(`${baseUrl}/api/intake/recognize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'doc.docx', base64Data: '%%%invalid%%%' }),
    });
    expect(badBase64.status).toBe(400);
    expect((await badBase64.json()).code).toBe('INVALID_BASE64');

    const tooBig = await fetch(`${baseUrl}/api/intake/recognize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'big.docx',
        base64Data: Buffer.alloc(2048, 65).toString('base64'),
      }),
    });
    expect(tooBig.status).toBe(413);
    expect((await tooBig.json()).code).toBe('FILE_TOO_LARGE');

    const corruptPdf = await fetch(`${baseUrl}/api/intake/recognize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: 'broken.pdf',
        base64Data: Buffer.from('%PDF-1.4\nnot-a-valid-pdf', 'utf8').toString('base64'),
      }),
    });
    expect(corruptPdf.status).toBe(422);
  });

  it('распознаёт DOCX и отклоняет превышение распакованного объёма DOCX', async () => {
    const { baseUrl } = await startTestServer({
      maxDocxUncompressedBytes: 2500,
    });

    const okBase64 = await makeDocxBase64(
      'Полное наименование организации: ООО «Промышленный Вектор»\nИНН: 7707083893\nЮридический адрес: г. Москва, ул. Тверская, д. 1'
    );

    const okRes = await fetch(`${baseUrl}/api/intake/recognize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'card.docx', base64Data: okBase64 }),
    });
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.parser).toBe('local-text');
    expect(okJson.recognized.organization.inn.value).toBe('7707083893');

    // Сжатый архив маленький по upload-весу, но распакованный XML превышает maxDocxUncompressedBytes (2500 байт)
    const bombBase64 = await makeDocxBase64('A'.repeat(10_000));
    const bombRes = await fetch(`${baseUrl}/api/intake/recognize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'bomb.docx', base64Data: bombBase64 }),
    });
    expect(bombRes.status).toBe(413);
    expect((await bombRes.json()).code).toBe('DOCUMENT_LIMIT_EXCEEDED');
  });

  it('распознаёт XLSX и помечает усечение при превышении лимитов листов/строк', async () => {
    const { baseUrl } = await startTestServer({
      maxSpreadsheetRows: 3,
      maxSpreadsheetSheets: 1,
    });

    const xlsxBase64 = makeXlsxBase64(
      [
        ['Полное наименование', 'ООО «Безопасность ПБ»'],
        ['ИНН', '7707083893'],
        ['Адрес', 'г. Самара, ул. Ленина, д. 5'],
        ['Лишняя строка 4', 'обрежется'],
      ],
      ['Основные', 'Дополнительный']
    );

    const res = await fetch(`${baseUrl}/api/intake/recognize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'rekvizity.xlsx', base64Data: xlsxBase64 }),
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.recognized.organization.inn.value).toBe('7707083893');
    expect(json.truncated).toBe(true);
    expect(json.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it('обрабатывает смешанный PDF постранично: предупреждает без OCR и объединяет текст + OCR в порядке страниц', async () => {
    const pdfBase64 = makeMixedTwoPagePdfBase64(
      'Organization PromTech LLC INN 7707083893 Phone +7 495 123-45-67 Email info@promtech.ru'
    );

    // 1. Без OCR-моделей смешанный PDF отдаёт текст 1-й страницы + предупреждение о пропуске 2-й страницы
    const noOcrServer = await startTestServer();
    const resWithoutOcr = await fetch(`${noOcrServer.baseUrl}/api/intake/recognize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'mixed.pdf', base64Data: pdfBase64 }),
    });
    expect(resWithoutOcr.status).toBe(200);
    const dataWithoutOcr = await resWithoutOcr.json();
    expect(dataWithoutOcr.parser).toBe('local-text');
    expect(dataWithoutOcr.ocrSkippedMissingModels).toBe(true);
    expect(dataWithoutOcr.warnings.length).toBeGreaterThan(0);
    expect(dataWithoutOcr.recognized.organization.inn.value).toBe('7707083893');

    // 2. С установленными моделями OCR: 2-я скан-страница распознаётся локально и объединяется после 1-й страницы
    const ocrDir = makeFakeOcrModelsDir();
    const withOcrServer = await startTestServer({
      tesseractDataDir: ocrDir,
      ocrRecognizer: async () =>
        'Регистрационный номер ОПО А01-12345-0001\nКласс опасности: II\nАдрес места нахождения ОПО: г. Казань, ул. Промышленная, д. 10',
    });

    const resWithOcr = await fetch(`${withOcrServer.baseUrl}/api/intake/recognize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'mixed.pdf', base64Data: pdfBase64 }),
    });
    expect(resWithOcr.status).toBe(200);
    const dataWithOcr = await resWithOcr.json();
    expect(dataWithOcr.parser).toBe('mixed-local-text+ocr');
    expect(dataWithOcr.processedPages).toBe(2);
    expect(dataWithOcr.ocrPagesProcessed).toBe(1);
    expect(dataWithOcr.recognized.organization.inn.value).toBe('7707083893');
    expect(dataWithOcr.recognized.hazardObject.regNumber.value).toBe('А01-12345-0001');
    expect(dataWithOcr.recognized.hazardObject.hazardClass.value).toBe('II');
  });

  it('ограничивает параллельные задачи, частоту запросов и проверяет Bearer-токен', async () => {
    const ocrDir = makeFakeOcrModelsDir();
    let releaseSlowJob!: () => void;
    const slowGate = new Promise<void>((resolve) => {
      releaseSlowJob = resolve;
    });

    const { baseUrl } = await startTestServer({
      tesseractDataDir: ocrDir,
      authToken: 'test-secret-token',
      maxConcurrentJobs: 1,
      maxQueueLength: 0,
      rateLimitMaxRequests: 3,
      ocrRecognizer: async () => {
        await slowGate;
        return 'Полное наименование организации: ООО «Тест Очереди» ИНН 7707083893 Тел +7 495 000-00-00';
      },
    });

    const unauth = await fetch(`${baseUrl}/api/intake/recognize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: 'scan.png', base64Data: Buffer.from('png').toString('base64') }),
    });
    expect(unauth.status).toBe(401);

    const reqInit = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer test-secret-token',
      },
      body: JSON.stringify({
        fileName: 'scan.png',
        base64Data: Buffer.from('fake-png-bytes').toString('base64'),
      }),
    };

    const firstPromise = fetch(`${baseUrl}/api/intake/recognize`, reqInit);
    await new Promise((r) => setTimeout(r, 40));

    const busyRes = await fetch(`${baseUrl}/api/intake/recognize`, reqInit);
    expect(busyRes.status).toBe(503);
    expect((await busyRes.json()).code).toBe('SERVER_BUSY');

    releaseSlowJob();
    const firstRes = await firstPromise;
    expect(firstRes.status).toBe(200);

    const thirdRes = await fetch(`${baseUrl}/api/intake/recognize`, reqInit);
    expect(thirdRes.status).toBe(200);

    const rateRes = await fetch(`${baseUrl}/api/intake/recognize`, reqInit);
    expect(rateRes.status).toBe(429);
    expect((await rateRes.json()).code).toBe('RATE_LIMITED');
  });

  it('запускается напрямую через node server.ts (production smoke test)', async () => {
    const child = spawn(process.execPath, ['server.ts'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: '0',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    try {
      const listeningUrl = await new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('Timed out waiting for node server.ts to start'));
        }, 10_000);

        let stderr = '';
        child.stderr.on('data', (chunk) => {
          stderr += String(chunk);
        });

        child.stdout.on('data', (chunk) => {
          const text = String(chunk);
          const match = /http:\/\/0\.0\.0\.0:(\d+)/.exec(text);
          if (match) {
            clearTimeout(timeout);
            resolve(`http://127.0.0.1:${match[1]}`);
          }
        });

        child.on('exit', (code) => {
          clearTimeout(timeout);
          reject(new Error(`node server.ts exited early (${code}): ${stderr}`));
        });
      });

      const healthRes = await fetch(`${listeningUrl}/api/health`);
      expect(healthRes.status).toBe(200);
      const health = await healthRes.json();
      expect(health.ok).toBe(true);
    } finally {
      child.kill('SIGTERM');
    }
  });
});

describe('JobConcurrencyLimiter', () => {
  it('удаляет отменённую запись и будит следующую живую задачу', async () => {
    const limiter = new JobConcurrencyLimiter(1, 3);
    const runningController = new AbortController();
    let releaseFirst!: () => void;
    const first = limiter.run(runningController.signal, () =>
      new Promise<string>((resolve) => {
        releaseFirst = () => resolve('first');
      })
    );

    const cancelledController = new AbortController();
    const cancelled = limiter.run(cancelledController.signal, async () => 'cancelled');
    expect(limiter.queueLength).toBe(1);
    cancelledController.abort();
    await expect(cancelled).rejects.toThrow();
    expect(limiter.queueLength).toBe(0);

    let thirdStarted = false;
    const third = limiter.run(new AbortController().signal, async () => {
      thirdStarted = true;
      return 'third';
    });
    releaseFirst();
    await expect(first).resolves.toBe('first');
    await expect(third).resolves.toBe('third');
    expect(thirdStarted).toBe(true);
    expect(limiter.queueLength).toBe(0);
  });

  it('не запускает работу, если сигнал отменён до получения слота', async () => {
    const limiter = new JobConcurrencyLimiter(1, 3);
    let releaseFirst!: () => void;
    const first = limiter.run(new AbortController().signal, () =>
      new Promise<void>((resolve) => {
        releaseFirst = () => resolve();
      })
    );

    const preAborted = new AbortController();
    preAborted.abort();
    const queued = limiter.run(preAborted.signal, async () => {
      throw new Error('work should not start');
    });
    await expect(queued).rejects.toThrow();
    expect(limiter.queueLength).toBe(0);

    releaseFirst();
    await first;
  });

  it('не считает отменённые записи в лимите очереди', async () => {
    const limiter = new JobConcurrencyLimiter(1, 1);
    let releaseFirst!: () => void;
    const first = limiter.run(new AbortController().signal, () =>
      new Promise<void>((resolve) => {
        releaseFirst = () => resolve();
      })
    );

    const a = new AbortController();
    const queued = limiter.run(a.signal, async () => 'queued');
    a.abort();
    await expect(queued).rejects.toThrow();

    const replacement = limiter.run(new AbortController().signal, async () => 'replacement');
    releaseFirst();
    await first;
    await expect(replacement).resolves.toBe('replacement');
  });
});
