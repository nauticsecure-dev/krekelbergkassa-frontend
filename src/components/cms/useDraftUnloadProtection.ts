'use client';
import { useEffect } from 'react';

/** Keep browser refresh/close protection consistent across CMS editing locations. */
export function useDraftUnloadProtection(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const protect = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', protect);
    return () => window.removeEventListener('beforeunload', protect);
  }, [dirty]);
}
