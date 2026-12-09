/** Recheck editable proposals at Apply; provider validation predates manual edits. */
export function proposalPreservesFacts(source: string, proposal: string, rich: boolean): boolean {
  const tokens = (value: string) => {
    const doc = new DOMParser().parseFromString(rich ? value : '', 'text/html');
    const text = rich ? doc.body.textContent ?? '' : value;
    const protectedText = text.match(/\{\{[^}]+\}\}|\{[\w.:-]+\}|:[a-zA-Z_]\w*|%(?:\d+\$)?[sd]|https?:\/\/[^\s<>"']+|[\w.+-]+@[\w.-]+\.[a-zA-Z]+|\d+(?:[.,:]\d+)*/gu) ?? [];
    const links = rich ? Array.from(doc.querySelectorAll('a[href]'), a => `href:${a.getAttribute('href')}`) : [];
    const quantities = (text.match(/(?:\d{1,2}:\d{2}\s*[-–—]\s*\d{1,2}:\d{2}|[€£$]\s*\d+(?:[.,]\d+)*|\d+(?:[.,]\d+)*\s*(?:tonnes?|tons?|tonnen|kg|kilograms?|kilogrammes?|kilogramm|kilogram|%|eur(?:os?)?|usd|gbp)(?!\p{L}))/giu) ?? [])
      .map(quantity => `quantity:${quantity.toLowerCase().replace(/\s+/gu, '').replace(/[–—]/gu, '-')
        .replace(/tonnen|tonnes|tonne|tons/gu, 'ton')
        .replace(/kilogrammes|kilogramme|kilograms|kilogramm|kilogram/gu, 'kg').replace(/euros?/gu, 'eur')}`);
    return JSON.stringify([...protectedText, ...links, ...quantities].sort());
  };
  return tokens(source) === tokens(proposal);
}
