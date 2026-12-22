// Где что лежит на этом компьютере. Данные живут рядом с репозиторием, в папке chinese-course-data;
// другую папку задаёт переменная окружения CHINESE_COURSE_DATA. Python считает путь по тому же правилу (packs/zh/py/asr.py).
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DATA_DIR = path.resolve(process.env.CHINESE_COURSE_DATA || path.join(ROOT, '..', 'chinese-course-data'));
const WIN = process.platform === 'win32';
export const pythonIn = (dataDir = DATA_DIR) => path.join(dataDir, 'venvs', 'main', ...(WIN ? ['Scripts', 'python.exe'] : ['bin', 'python']));
/** Открыть адрес в браузере по умолчанию. */
export function openUrl(url) { const [c, a] = WIN ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]; spawn(c, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); }
