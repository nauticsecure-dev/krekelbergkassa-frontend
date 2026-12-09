'use client';
import { useIntl } from '@/i18n/IntlProvider';
import * as React from 'react';
import { RichTextField } from './RichTextField';
import { WritingAssistant } from './WritingAssistant';
import { safeRichHtml } from './rich-text';

/** Reuse the inline editor controls in existing multi-field CMS popups. */
export function CmsProseField({ value, onChange, label, locale, disabled, onPendingChange, id, fieldKey }: {
  value: string; onChange: (value: string) => void; label: string; locale: string; disabled?: boolean;
  onPendingChange: (pending: boolean) => void;
  id?: string; fieldKey?: string;
}) {
  const { t } = useIntl();
  const [preview, setPreview] = React.useState(false);
  return <div className="space-y-3">
    <div className="flex gap-2 text-sm">
      <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>{t('cmsEditorCopy.edit')}</button>
      <button type="button" aria-pressed={preview} onClick={() => setPreview(true)}>{t('cmsEditorCopy.preview')}</button>
    </div>
    {preview && <div className="cms-rich-text rounded-lg border p-4" dangerouslySetInnerHTML={{ __html: safeRichHtml(value) }} />}
    <div hidden={preview}><RichTextField id={id} fieldKey={fieldKey} value={value} onChange={onChange} label={label} disabled={disabled} /></div>
    <WritingAssistant value={value} locale={locale} rich disabled={!!disabled} onApply={onChange} onPendingChange={onPendingChange} />
  </div>;
}
