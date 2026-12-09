export function pageRoute(file, locale = '[locale]') {
  const relative = file.replaceAll('\\', '/').split('src/app/')[1];
  if (!relative?.endsWith('/page.tsx')) return null;
  const parts = relative.slice(0, -9).split('/').filter(part => part && !/^\(.+\)$/.test(part));
  if (parts.some(part => part.includes('[') && part !== '[locale]')) return null;
  return '/' + parts.map(part => part === '[locale]' ? locale : part).join('/');
}
