'use client';

import dynamic from 'next/dynamic';

// Visitors do not need the rich editor or image cropper. Keep the existing
// dialogs and their state-recovery behavior, loading their code when opened.
type Modals = typeof import('./CmsModals');
const TextDialog = dynamic(() => import('./CmsModals').then(module => module.TextEditModal), { ssr: false });
const ImageDialog = dynamic(() => import('./CmsModals').then(module => module.ImageEditModal), { ssr: false });
const GlobalDialog = dynamic(() => import('./CmsModals').then(module => module.GlobalSettingsModal), { ssr: false });
const SeoDialog = dynamic(() => import('./CmsModals').then(module => module.SeoEditModal), { ssr: false });

export function TextEditModal(props: Parameters<Modals['TextEditModal']>[0]) {
  return props.open ? <TextDialog {...props} /> : null;
}
export function ImageEditModal(props: Parameters<Modals['ImageEditModal']>[0]) {
  return props.open ? <ImageDialog {...props} /> : null;
}
export function GlobalSettingsModal(props: Parameters<Modals['GlobalSettingsModal']>[0]) {
  return props.open ? <GlobalDialog {...props} /> : null;
}
export function SeoEditModal(props: Parameters<Modals['SeoEditModal']>[0]) {
  return props.open ? <SeoDialog {...props} /> : null;
}
