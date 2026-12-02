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
    if (!isTauri()) throw new Error('File access requires the desktop app');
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
  async onSecondInstance(cb: (args: LaunchArgs) => void): Promise<() => void> {
    if (!isTauri()) return () => {};
    const { listen } = await import('@tauri-apps/api/event');
    return listen<LaunchArgs>('second-instance', (e) => cb(e.payload));
  },
};
