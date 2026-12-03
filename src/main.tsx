import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './style/global.css';
import { applyTheme, systemTheme } from './style/theme';
import { loadIcons } from './icons/registry';

// Apply a theme immediately to avoid a flash; the store refines it from CLI/settings during init().
applyTheme(systemTheme());
// The icon outlines are a separate chunk; fetch it right away so icons are ready before they are needed.
void loadIcons();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Dev-only hook used by the Playwright smoke tests (stripped from production builds).
if (import.meta.env.DEV) {
  void Promise.all([
    import('./store/appStore'),
    import('./export/sample'),
    import('./export/svg'),
    import('./export/raster'),
    import('./export/pdf'),
    import('./connectors/devCheck'),
  ]).then(([app, sample, svg, raster, pdf, devCheck]) => {
    (window as unknown as Record<string, unknown>).__taslak = { useApp: app.useApp, sample, svg, raster, pdf, check: devCheck.countCrossings };
  });
}
