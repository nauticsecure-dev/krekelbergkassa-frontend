export const isRichField = (type: string, key: string) => {
  if (/(?:subtitle|tagline|short_description|^(?:i18n\.)?emails?\.)/i.test(key)) return false;
  if (/\.(?:title|heading|label|q|question|button|placeholder|caption)$/i.test(key)) return false;
  const publicCopy = /^(?:i18n\.)?(?:home|over(?:-ons)?|verkoop|diensten(?:\/[^.]+)?|contact|kraanafspraak|faq|globalUx\.serviceDetails)\./.test(key);
  const prose = /(?:\.(?:body|intro|description|desc|answer|a|p\d+)(?:\.\d+)?$|(?:Desc|Description|Body|Intro|Answer|Text)$)/.test(key);
  return ['rich_text', 'long_text', 'paragraph', 'textarea'].includes(type) || (publicCopy && prose);
};

export const safeLink = (url: string) => !/[\s\x00-\x1f\x7f\\<>"']/.test(url)
  && /^(?:https?:\/\/[^/]+|\/(?!\/)|#)/i.test(url);

const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const hasRichText = (value: string) => /<\/?(?:p|div|br|h[234]|strong|b|em|i|ul|ol|li|a)\b[^>]*>/i.test(value);

/** SSR-safe allowlist. Stored/AI HTML is never inserted without this boundary. */
export function safeRichHtml(value: string): string {
  if (!hasRichText(value)) return escape(value).replace(/\n/g, '<br>');
  return value.replace(/<!--[\s\S]*?-->|<[^>]*>/g, token => {
    const tag = token.match(/^<(\/?)(p|div|br|h[234]|strong|b|em|i|ul|ol|li|a)\b([^>]*)>$/i);
    if (!tag) return '';
    const name = tag[2].toLowerCase();
    if (tag[1]) return `</${name}>`;
    if (name !== 'a') return `<${name}>`;
    const href = tag[3].match(/^\s+href=(?:"([^"]*)"|'([^']*)')\s*$/i);
    const url = href?.[1] ?? href?.[2] ?? '';
    return safeLink(url) ? `<a href="${escape(url.replace(/&amp;/g, '&'))}">` : '<a>';
  });
}
