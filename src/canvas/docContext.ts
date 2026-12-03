import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { DocState, DocStore } from '../store/docStore';

export const DocStoreContext = createContext<DocStore | null>(null);

export function useDocStore(): DocStore {
  const s = useContext(DocStoreContext);
  if (!s) throw new Error('DocStoreContext missing');
  return s;
}

export function useDoc<T>(selector: (s: DocState) => T): T {
  return useStore(useDocStore(), selector);
}
