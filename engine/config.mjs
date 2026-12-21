// Пути и адрес. Данные (база, звук, записи голоса, модели) лежат вне репозитория.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = path.resolve(process.env.CHINESE_COURSE_DATA || 'D:\\chinese-course-data');
export const DB_PATH = process.env.COURSE_DB || path.join(DATA_DIR, 'course.sqlite');
export const AUDIO_DIR = path.join(DATA_DIR, 'audio');
export const VOICE_DIR = path.join(DATA_DIR, 'voice');
export const DIST_DIR = path.resolve(process.env.COURSE_DIST || path.join(ROOT, 'dist'));
export const HOST = '127.0.0.1';
export const PORT = Number(process.env.PORT) || 5185;
export const PACK = process.env.COURSE_PACK || 'zh';
for (const d of [DATA_DIR, AUDIO_DIR, VOICE_DIR]) fs.mkdirSync(d, { recursive: true });
