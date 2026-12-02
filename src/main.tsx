import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import './style/global.css';
import { applyTheme, systemTheme } from './style/theme';

// Apply a theme immediately to avoid a flash; the store refines it from CLI/settings during init().
applyTheme(systemTheme());

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
