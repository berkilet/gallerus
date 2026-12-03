/**
 * Disables browser behaviours that break the native-app feel (SPEC 6.4): the default context menu, reload
 * shortcuts and drag-and-drop navigation. Developer builds keep F12 / Ctrl+Shift+I.
 */
export function installWebviewGuards(): () => void {
  const onContext = (e: MouseEvent) => {
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && import.meta.env.DEV) return;
    e.preventDefault();
  };
  const onKey = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase();
    if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && k === 'r')) e.preventDefault();
    // Browser print / view-source are not app features.
    if ((e.ctrlKey || e.metaKey) && (k === 'p' || k === 'u') && !e.shiftKey && !e.altKey) e.preventDefault();
  };
  const onDrag = (e: DragEvent) => {
    // Dropping files must never navigate the webview.
    if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
  };
  window.addEventListener('contextmenu', onContext);
  window.addEventListener('keydown', onKey);
  window.addEventListener('dragover', onDrag);
  window.addEventListener('drop', onDrag);
  return () => {
    window.removeEventListener('contextmenu', onContext);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('dragover', onDrag);
    window.removeEventListener('drop', onDrag);
  };
}
