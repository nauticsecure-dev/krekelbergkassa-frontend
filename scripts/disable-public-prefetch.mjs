import fs from 'node:fs';
const files=['src/components/site/Header.tsx','src/components/cms/EditSafeLink.tsx','src/components/cms/EditableHeaderCta.tsx','src/components/cms/EditableHeroCta.tsx','src/components/site/ServicePage.tsx','src/app/[locale]/(site)/page.tsx','src/app/[locale]/(site)/contact/page.tsx','src/app/[locale]/(site)/faq/page.tsx'];
for(const file of files){const text=fs.readFileSync(file,'utf8');const updated=text.replace(/<Link(?=\s)(?![^>]*\bprefetch=)/g,'<Link prefetch={false}');fs.writeFileSync(file,updated);}
