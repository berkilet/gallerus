/**
 * Thin wrapper around the Tauri backend. When running in a plain browser (`npm run dev` without Tauri,
 * unit tests) every call falls back to harmless defaults so the UI stays usable.
 */
import type { AppPaths, LaunchArgs, ModulesConfig } from './types';

export function isTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

/** In a browser, launch args can be simulated with query params: `?theme=dark`. */
function browserLaunchArgs(): LaunchArgs {
  const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
  return { theme: q.get('theme'), file: q.get('file'), settings: q.get('settings') };
}

export const backend = {
  async launchArgs(): Promise<LaunchArgs> {
    return isTauri() ? invoke<LaunchArgs>('get_launch_args') : browserLaunchArgs();
  },
  async paths(): Promise<AppPaths | null> {
    return isTauri() ? invoke<AppPaths>('get_paths') : null;
  },
  async readTextFile(path: string): Promise<string> {
    if (!isTauri()) {
      const text = browserFiles.get(path);
      if (text === undefined) throw new Error('File access requires the desktop app');
      return text;
    }
    return invoke<string>('read_text_file', { path });
  },
  /** Reads an external host settings file; returns null when absent. */
  async readHostSettings(path: string): Promise<string | null> {
    return isTauri() ? invoke<string | null>('read_host_settings', { path }) : null;
  },
  /** Reads `host-settings-map.json` (key mapping for external settings) or null. */
  async readSettingsMap(): Promise<string | null> {
    return isTauri() ? invoke<string | null>('read_settings_map') : null;
  },
  async readAppSettings(): Promise<string | null> {
    return isTauri() ? invoke<string | null>('read_app_settings') : null;
  },
  async writeAppSettings(json: string): Promise<void> {
    if (isTauri()) await invoke<void>('write_app_settings', { json });
  },
  async loadModules(): Promise<ModulesConfig> {
    return isTauri() ? invoke<ModulesConfig>('load_modules') : { position: 'right', modules: [] };
  },
  async launchModule(id: string): Promise<void> {
    if (isTauri()) await invoke<void>('launch_module', { id });
  },
  async writeTextFile(path: string, content: string): Promise<void> {
    if (isTauri()) return invoke<void>('write_text_file', { path, content });
    browserDownload(path, new Blob([content], { type: 'application/json' }));
  },
  async writeBinaryFile(path: string, bytes: Uint8Array): Promise<void> {
    if (isTauri()) return invoke<void>('write_binary_file', { path, base64: toBase64(bytes) });
    browserDownload(path, new Blob([bytes as BlobPart]));
  },
  /** Puts a PNG on the system clipboard (desktop app); throws in a browser so the caller can use the web API. */
  async copyPng(bytes: Uint8Array, dpi: number): Promise<void> {
    if (!isTauri()) throw new Error('unsupported');
    return invoke<void>('copy_png_to_clipboard', { base64: toBase64(bytes), dpi });
  },
  /** Native "open" dialog; in a browser a file picker whose content is cached under a pseudo path. */
  async openDialog(filterName: string, extensions: string[]): Promise<string | null> {
    if (isTauri()) {
      const { open } = await import('@tauri-apps/plugin-dialog');
      const r = await open({ multiple: false, directory: false, filters: [{ name: filterName, extensions }] });
      return typeof r === 'string' ? r : null;
    }
    return browserPick(extensions);
  },
  async saveDialog(defaultName: string, filterName: string, extensions: string[]): Promise<string | null> {
    if (isTauri()) {
      const { save } = await import('@tauri-apps/plugin-dialog');
      return save({ defaultPath: defaultName, filters: [{ name: filterName, extensions }] });
    }
    return `download:${defaultName}`;
  },
  async ask(message: string, title: string): Promise<boolean> {
    if (isTauri()) {
      const { ask } = await import('@tauri-apps/plugin-dialog');
      return ask(message, { title, kind: 'warning' });
    }
    return window.confirm(message);
  },
  /** Asks before the window closes while there are unsaved changes. */
  async onCloseRequested(isDirty: () => boolean, confirm: () => Promise<boolean>): Promise<void> {
    if (!isTauri()) {
      window.addEventListener('beforeunload', (e) => {
        if (isDirty()) e.preventDefault();
      });
      return;
    }
    const { getCurrentWindow } = await import('@tauri-apps/api/window');
    await getCurrentWindow().onCloseRequested(async (event) => {
      if (isDirty() && !(await confirm())) event.preventDefault();
    });
  },
  /** App-owned files in the data folder (`recent.json`, `templates/x.taslak`, `recovery/recovery.json`). */
  async readDataFile(name: string): Promise<string | null> {
    if (isTauri()) return invoke<string | null>('read_data_file', { name });
    return safeLocal(() => localStorage.getItem(LOCAL_PREFIX + name));
  },
  async writeDataFile(name: string, content: string): Promise<void> {
    if (isTauri()) return invoke<void>('write_data_file', { name, content });
    safeLocal(() => localStorage.setItem(LOCAL_PREFIX + name, content));
  },
  async deleteDataFile(name: string): Promise<void> {
    if (isTauri()) return invoke<void>('delete_data_file', { name });
    safeLocal(() => localStorage.removeItem(LOCAL_PREFIX + name));
  },
  async listDataFiles(dir: 'templates' | 'recovery'): Promise<string[]> {
    if (isTauri()) return invoke<string[]>('list_data_files', { dir });
    return (
      safeLocal(() =>
        Object.keys(localStorage)
          .filter((k) => k.startsWith(`${LOCAL_PREFIX}${dir}/`))
          .map((k) => k.slice(LOCAL_PREFIX.length + dir.length + 1))
          .sort(),
      ) ?? []
    );
  },
  async onSecondInstance(cb: (args: LaunchArgs) => void): Promise<() => void> {
    if (!isTauri()) return () => {};
    const { listen } = await import('@tauri-apps/api/event');
    return listen<LaunchArgs>('second-instance', (e) => cb(e.payload));
  },
};

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

// ---- Browser fallbacks (dev only) ----
const LOCAL_PREFIX = 'taslak.data:';
function safeLocal<T>(f: () => T): T | null {
  try {
    return f();
  } catch {
    return null;
  }
}
const browserFiles = new Map<string, string>();

function browserDownload(path: string, blob: Blob): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = path.replace(/^download:/, '').split(/[\\/]/).pop() || 'taslak';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function browserPick(extensions: string[]): Promise<string | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = extensions.map((e) => '.' + e).join(',');
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      const path = `browser:${f.name}`;
      browserFiles.set(path, await f.text());
      resolve(path);
    };
    input.click();
  });
}
