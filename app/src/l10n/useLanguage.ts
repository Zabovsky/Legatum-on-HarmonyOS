import { useSyncExternalStore } from 'react';
import { getLanguage, subscribeLanguage, type Lang } from './index';

/** Re-renders the tree when Settings (or a test) changes the UI language. */
export function useLanguage(): Lang {
  return useSyncExternalStore(subscribeLanguage, getLanguage, getLanguage);
}
