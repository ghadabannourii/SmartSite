import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// ── Apply persisted theme + language before first render ──────
// This prevents a flash of the wrong theme/direction on load.
(function applyStoredUI() {
  try {
    const raw = localStorage.getItem('smartsite_ui');
    if (!raw) return;
    const { state } = JSON.parse(raw) as { state?: { theme?: string; lang?: string } };
    if (!state) return;
    const { theme = 'dark', lang = 'fr' } = state;
    const root = document.documentElement;
    root.classList.add(theme);
    root.setAttribute('lang', lang);
    root.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
  } catch {
    // Silently ignore parse errors — defaults will be used
  }
})();

createRoot(document.getElementById('root')!).render(<App />);
