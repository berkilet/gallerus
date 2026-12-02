import { backend } from './platform';
import type { ModuleEntry, ModuleLauncher } from './types';

/** Does nothing; used when no modules are configured (the default). */
export class NoopLauncher implements ModuleLauncher {
  async launch(): Promise<void> {}
}

/**
 * Asks the Tauri backend to spawn the module as a detached process. The backend only accepts ids that exist in
 * `modules.json`, so the configuration file is the allow-list.
 */
export class TauriProcessLauncher implements ModuleLauncher {
  async launch(module: ModuleEntry): Promise<void> {
    await backend.launchModule(module.id);
  }
}

export function createLauncher(modules: ModuleEntry[]): ModuleLauncher {
  return modules.length === 0 ? new NoopLauncher() : new TauriProcessLauncher();
}
