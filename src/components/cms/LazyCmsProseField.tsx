'use client';

import dynamic from 'next/dynamic';

// Existing multi-field dialogs render this field only when opened. Visitors
// should not download the rich editor through their public card imports.
export const CmsProseField = dynamic(
  () => import('./CmsProseField').then(module => module.CmsProseField),
  { ssr: false },
);
