#!/usr/bin/env node
/**
 * Загрузка языковых моделей Tesseract OCR.
 *
 * Модели (~10 МБ) не хранятся в git: они скачиваются в tesseract-data/
 * при подготовке окружения и поставляются артефактом деплоя.
 *
 * Использование:
 *   node scripts/fetch-ocr-data.mjs
 *   TESSERACT_DATA_DIR=/opt/crm/tesseract-data node scripts/fetch-ocr-data.mjs
 */

import fs from 'fs';
import path from 'path';

const LANGS = ['rus', 'eng'];
const SOURCE_BASE = 'https://cdn.jsdelivr.net/npm/@tesseract.js-data';
const SOURCE_VERSION = '4.0.0_best_int';
const MIN_BYTES = 1_000_000;

const targetDir = process.env.TESSERACT_DATA_DIR
  ? path.resolve(process.env.TESSERACT_DATA_DIR)
  : path.resolve('tesseract-data');

async function download(lang) {
  const target = path.join(targetDir, `${lang}.traineddata`);

  if (fs.existsSync(target) && fs.statSync(target).size >= MIN_BYTES) {
    console.log(`  ${lang}.traineddata уже на месте (${(fs.statSync(target).size / 1024 / 1024).toFixed(1)} МБ)`);
    return;
  }

  const url = `${SOURCE_BASE}/${lang}/${SOURCE_VERSION}/${lang}.traineddata.gz`;
  process.stdout.write(`  ${lang}.traineddata ← ${url} ... `);

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} при загрузке ${lang}.traineddata`);
  }

  const gzipped = Buffer.from(await response.arrayBuffer());
  const data = await gunzip(gzipped);

  if (data.length < MIN_BYTES) {
    throw new Error(`Файл ${lang}.traineddata подозрительно мал: ${data.length} байт`);
  }

  fs.writeFileSync(target, data);
  console.log(`ok (${(data.length / 1024 / 1024).toFixed(1)} МБ)`);
}

async function gunzip(buffer) {
  const { gunzipSync } = await import('node:zlib');
  return gunzipSync(buffer);
}

async function main() {
  console.log(`Каталог моделей OCR: ${targetDir}`);
  fs.mkdirSync(targetDir, { recursive: true });

  for (const lang of LANGS) {
    await download(lang);
  }

  console.log('Готово. Локальный OCR доступен без внешних сервисов.');
}

main().catch((error) => {
  console.error('\nНе удалось подготовить модели OCR:', error.message);
  console.error('Скачайте rus.traineddata и eng.traineddata вручную в', targetDir);
  process.exit(1);
});
