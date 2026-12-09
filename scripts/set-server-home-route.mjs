import fs from 'node:fs';
fs.writeFileSync('src/app/[locale]/(site)/page.tsx',`import {notFound} from 'next/navigation';
import {isLocale} from '@/i18n/getMessages';
import {readPageSeo} from '@/lib/seo-server';
import {CmsHomeView} from '@/components/site/CmsHomeView';
import HomeTemplate from '@/components/site/HomeTemplate';
import {homePublicBindings} from '@/components/site/home-public-bindings';
export default async function HomePage({params}:{params:{locale:string}}){
 const{locale}=params;if(!isLocale(locale))notFound();
 const[page,global]=await Promise.all([readPageSeo('',locale),readPageSeo('global',locale)]);
 const content=page?{...page,content_blocks:[...new Map([...(global?.content_blocks??[]),...(page.content_blocks??[])].map(block=>[block.key,block])).values()]}:null;
 return <CmsHomeView><HomeTemplate bindings={homePublicBindings(locale,content)}/></CmsHomeView>;
}
`);
