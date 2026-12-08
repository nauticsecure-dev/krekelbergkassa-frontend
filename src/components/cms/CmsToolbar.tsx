'use client';
import dynamic from 'next/dynamic';
import { useCms } from './CmsProvider';
const Toolbar = dynamic(() => import('./CmsToolbarContent').then(module => module.CmsToolbar), { ssr: false });
/** Load staff-only catalogs and controls after the session is verified. */
export function CmsToolbar() {
  const { canEdit, retainCmsDrafts } = useCms();
  return canEdit || retainCmsDrafts ? <Toolbar /> : null;
}
