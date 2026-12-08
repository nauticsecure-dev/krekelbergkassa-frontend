import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const source=fs.readFileSync(new URL('../src/i18n/IntlProvider.tsx',import.meta.url),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
const module={exports:{}};new Function('require','module','exports',js)(createRequire(import.meta.url),module,module.exports);
const {IntlProvider,useIntl}=module.exports;
const serialize=messages=>Object.fromEntries(Object.entries(messages).map(([key,value])=>[key,JSON.stringify(value)]));
function Probe(){const {t}=useIntl();return React.createElement('p',null,[t('home.hero.title'),t('feed.title'),t('footer.copyright',{year:2026}),t('missing',{defaultValue:'€ 45 — {name}',name:'Krekelberg'}),t('cms.editText')].join(' | '));}
test('namespace payload preserves public copy, interpolation, CMS overrides and editor labels in all four locales',()=>{
  for(const locale of ['nl','en','de','fr']){
    const messages=JSON.parse(fs.readFileSync(new URL('../src/i18n/messages/'+locale+'.json',import.meta.url),'utf8'));
    const props={locale,overrides:{'feed.title':'CMS saved <strong>text</strong>'}},render=extra=>renderToStaticMarkup(React.createElement(IntlProvider,{...props,...extra},React.createElement(Probe)));
    assert.equal(render({serializedMessages:serialize(messages)}),render({messages}),locale);
  }
});
test('unused private namespaces are deferred and each accessed namespace is parsed once',()=>{
  const serializedMessages=serialize({home:{title:'Public title'},privateCopy:{title:'Private title'}}),parsed=[],parse=JSON.parse;
  JSON.parse=(text,...args)=>{if(Object.values(serializedMessages).includes(text))parsed.push(text);return parse(text,...args);};
  try{
    function Public(){const {t,messages}=useIntl();assert.equal(messages.home,messages.home);return React.createElement('p',null,t('home.title'));}
    assert.equal(renderToStaticMarkup(React.createElement(IntlProvider,{locale:'fr',serializedMessages},React.createElement(Public))),'<p>Public title</p>');
    assert.deepEqual(parsed,[serializedMessages.home]);
  }finally{JSON.parse=parse;}
});
