import type { Language } from '../i18n';
import type { ThemePref } from '../style/theme';

/** Settings shared with a host launcher. All fields optional. */
export interface HostSettings {
  theme?: ThemePref;
  language?: Language;
}

/** Provides shared settings such as theme and language (SPEC 2.3). */
export interface HostSettingsProvider {
  readonly id: string;
  load(): Promise<HostSettings>;
  /** Persists changes made inside Taslak. Read-only providers omit this. */
  save?(patch: HostSettings): Promise<void>;
}

/** One launcher shortcut from `modules.json` (SPEC 2.4). */
export interface ModuleEntry {
  id: string;
  name: string;
  /** Built-in icon name (see ModuleBar icons) when `iconDataUrl` is absent. */
  icon?: string;
  /** Resolved by the backend when `icon` points at an image file next to modules.json. */
  iconDataUrl?: string;
  command: string;
  args: string[];
  cwd?: string;
}

export interface ModulesConfig {
  /** Where the shortcut area sits in the bar. */
  position: 'left' | 'right';
  modules: ModuleEntry[];
}

/** Starts an external app as a separate process (SPEC 2.5). */
export interface ModuleLauncher {
  launch(module: ModuleEntry): Promise<void>;
}

/** Arguments parsed by the backend from the command line (SPEC 2.1). */
export interface LaunchArgs {
  theme?: string | null;
  file?: string | null;
  settings?: string | null;
}

export interface AppPaths {
  exeDir: string;
  dataDir: string;
  settingsFile: string;
  modulesFile: string | null;
  recoveryDir: string;
  templatesDir: string;
  /** True when data lives next to the exe (portable mode). */
  portable: boolean;
}
