import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import{createRequire}from'node:module';import ts from'typescript';import React from'react';import{renderToStaticMarkup}from'react-dom/server';
const source=fs.readFileSync(new URL('../src/lib/api-error.ts',import.meta.url),'utf8'),js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,module={exports:{}};new Function('require','module','exports',js)(createRequire(import.meta.url),module,module.exports);const{getApiErrorMessage}=module.exports;
test('rendered shared error output suppresses technical details in NL EN DE FR and retains correlation',()=>{try{for(const locale of ['nl','en','de','fr']){globalThis.document={documentElement:{lang:locale}};for(const error of [{status:500,message:'SQLSTATE[23000] password=fixture-secret',requestId:'qa-reference'},new Error('Request timed out'),{status:422,message:'invalid',data:{errors:{email:['PDOException SQLSTATE[23000]']}}}]){const html=renderToStaticMarkup(React.createElement('p',{role:'alert'},getApiErrorMessage(error)));assert.doesNotMatch(html,/SQLSTATE|PDOException|fixture-secret|Request timed out/);if(error.requestId)assert.match(html,/qa-reference/);}}}finally{delete globalThis.document;}});
test('actionable validation and supplied translated copy remain visible',()=>{assert.equal(getApiErrorMessage({status:422,message:'Email address is required.'}),'Email address is required.');assert.equal(getApiErrorMessage(new Error('ECONNRESET'),'Bitte erneut versuchen.'),'Bitte erneut versuchen.');});

test('actual shared ErrorState renders translated safe copy instead of database exception details',()=>{
 const componentSource=fs.readFileSync(new URL('../src/components/admin/DataState.tsx',import.meta.url),'utf8');
 const compiled=ts.transpileModule(componentSource,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 const nativeRequire=createRequire(import.meta.url);
 try { for(const locale of ['nl','en','de','fr']) {
  globalThis.document={documentElement:{lang:locale}};
  const dictionary=JSON.parse(fs.readFileSync(new URL(`../src/i18n/messages/${locale}.json`,import.meta.url),'utf8'));
  const t=key=>key.split('.').reduce((value,part)=>value?.[part],dictionary)??key;
  const componentModule={exports:{}};
  const deps={'@/lib/api-error':module.exports,'@/i18n/IntlProvider':{useIntl:()=>({t})},'@/components/cms/TranslatedText':{TranslatedText:({textKey})=>React.createElement('span',null,t(textKey))},'@/components/ui/Button':{Button:({children})=>React.createElement('button',null,children)},'@/lib/cn':{cn:(...values)=>values.join(' ')},'lucide-react':{AlertTriangle:()=>React.createElement('svg'),Inbox:()=>React.createElement('svg')}};
  new Function('require','module','exports',compiled)(name=>deps[name]??nativeRequire(name),componentModule,componentModule.exports);
  const html=renderToStaticMarkup(React.createElement(componentModule.exports.ErrorState,{message:'SQLSTATE[HY000] password=fixture',onRetry:()=>{}}));
  assert.match(html,/role="alert"/);assert.doesNotMatch(html,/SQLSTATE|fixture|adminNew\./);assert.ok(html.includes(t('adminNew.states.errorTitle')));assert.ok(html.includes(t('adminNew.states.retry')));
 }} finally {delete globalThis.document;}
});
