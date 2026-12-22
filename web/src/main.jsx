import { createRoot } from 'react-dom/client';
import '@fontsource/golos-text/400.css';
import '@fontsource/golos-text/500.css';
import '@fontsource/golos-text/700.css';
// Азербайджанский: в Golos у ğ нет чашечки, а ə нет вовсе
import '@fontsource/noto-sans/latin-400.css';
import '@fontsource/noto-sans/latin-ext-400.css';
import '@fontsource/noto-sans/latin-500.css';
import '@fontsource/noto-sans/latin-ext-500.css';
import '@fontsource/noto-sans/latin-700.css';
import '@fontsource/noto-sans/latin-ext-700.css';
import './styles.css';
import { setLang } from './i18n.jsx';

/** Сначала узнаём язык, потом грузим экраны: подписи в них вычисляются при загрузке. */
async function boot() {
  let lang = 'ru'; try { lang = (await (await fetch('/api/settings')).json()).lang; } catch { /* сервер молчит: экран сам покажет ошибку */ }
  const load = { az: () => Promise.all([import('../../engine/i18n/az.json'), import('@pack/i18n/az.json')]), en: () => Promise.all([import('../../engine/i18n/en.json'), import('@pack/i18n/en.json')]) }[lang];
  setLang(lang, ...(load ? (await load()).map((m) => m.default) : []));
  const { default: App } = await import('./App.jsx'); createRoot(document.getElementById('root')).render(<App />);
}
boot();
