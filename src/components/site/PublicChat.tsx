'use client';

import Script from 'next/script';
import { useCompanyContact } from '@/lib/hooks/useCompanyContact';

export function PublicChat() {
  const { showChat } = useCompanyContact();
  return showChat ? <Script id="answer24-webchat" src="https://app.answer24.nl/webchat.js"
    data-key="01m49vdm4na4e8erpv71hwvez9" strategy="lazyOnload" /> : null;
}
