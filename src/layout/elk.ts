/**
 * elkjs access. In the app the layout runs in a Web Worker (bundled elk-worker script, no CDN); in Node tests the
 * synchronous bundled build is used.
 */
import type { ELK } from 'elkjs/lib/elk-api';

let instance: Promise<ELK> | null = null;

export function getElk(): Promise<ELK> {
  if (!instance) {
    instance = (async () => {
      if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
        const [{ default: ElkApi }, { default: workerUrl }] = await Promise.all([import('elkjs/lib/elk-api.js'), import('elkjs/lib/elk-worker.min.js?url')]);
        return new ElkApi({ workerFactory: () => new Worker(workerUrl) }) as ELK;
      }
      const { default: ElkBundled } = await import('elkjs/lib/elk.bundled.js');
      return new ElkBundled() as ELK;
    })();
  }
  return instance;
}
