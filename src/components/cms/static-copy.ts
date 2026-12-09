/** Matches the backend StaticCopy policy; template fields keep their resolvers. */
export function unsupportedStaticVariables(key: string, value: string): string[] {
  if (key.endsWith('.link')) return [];
  if (!/^(?:i18n\.)?(?:home|diensten(?:\/[^.]+)?|over|over-ons|verkoop|contact|faq|kraanafspraak|globalUx\.serviceDetails|catalog)\./.test(key)) return [];
  const decoded = value.replace(/&#(x[0-9a-f]+|\d+);/gi, (entity, code: string) => {
    const point = code[0].toLowerCase() === 'x' ? parseInt(code.slice(1), 16) : Number(code);
    return point <= 0x10ffff ? String.fromCodePoint(point) : entity;
  }).replace(/&lbrace;|&lcub;/g, '{').replace(/&rbrace;|&rcub;/g, '}').replace(/&colon;/g, ':').replace(/&percnt;/g, '%');
  return Array.from(new Set(decoded.match(/\{\{?\s*[\p{L}_][\p{L}\p{N}_.:-]*\s*\}\}?|(?<![\p{L}\p{N}\/:]):[a-zA-Z_]\w*|%(?:\d+\$)?[sd]/gu) ?? []));
}
