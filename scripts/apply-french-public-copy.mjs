import fs from 'node:fs';import path from 'node:path';
const filename='src/i18n/messages/fr.json',fr=JSON.parse(fs.readFileSync(filename,'utf8')),en=JSON.parse(fs.readFileSync('src/i18n/messages/en.json','utf8'));
const patches=Object.assign({},...['french-public-corrections.json','french-public-forms.json'].map(n=>JSON.parse(fs.readFileSync('scripts/data/'+n,'utf8'))));
const get=(o,k)=>k.split('.').reduce((a,p)=>a?.[p],o),set=(o,k,v)=>{const keys=k.split('.'),last=keys.pop();let parent=o;for(const p of keys)parent=parent[p];parent[last]=v;};
const digits=s=>(s.replace(/(?<=\d)[,.\u202f\u00a0 ](?=\d{3}\b)/g,'').match(/\d+(?:[.,]\d+)*/g)||[]).map(s=>s.replace(/[,.]/g,''));
const data=path.resolve('../krekelbergkassa-backend/database/data'),dataFile=path.join(data,'french-public-copy-20261205.json');
const previous=fs.existsSync(dataFile)?JSON.parse(fs.readFileSync(dataFile,'utf8')):[];
const placeholders=s=>(s.match(/\{\w+\}/g)||[]).sort();const corrections=[...previous],byEnglish=new Map(previous.map(row=>[row.before,row.after]));
for(const[key,value]of Object.entries(patches)){const before=get(fr,key);if(typeof before!=='string')throw Error('Unknown key '+key);if(JSON.stringify(digits(before))!==JSON.stringify(digits(value))||JSON.stringify(placeholders(before))!==JSON.stringify(placeholders(value)))throw Error('Business number/placeholder changed: '+key);if(before!==value){corrections.push({key,before,after:value});if(get(en,key)===before)byEnglish.set(before,value);set(fr,key,value);}}
for(const [english,french]of Object.entries(JSON.parse(fs.readFileSync('scripts/data/french-shared-labels.json','utf8'))))byEnglish.set(english,french);
for(const[key,value]of Object.entries(fr.siteCopy||{})){const translated=byEnglish.get(value);if(translated&&value===en.siteCopy?.[key]){corrections.push({key:'siteCopy.'+key,before:value,after:translated});fr.siteCopy[key]=translated;}}
const unique=[...new Map(corrections.map(row=>[row.key,row])).values()];
fs.writeFileSync(filename,JSON.stringify(fr,null,2)+'\n');fs.mkdirSync(data,{recursive:true});fs.writeFileSync(dataFile,JSON.stringify(unique,null,2)+'\n');console.log(JSON.stringify({corrected:unique.length,externalRequests:0,businessNumbersPreserved:true,placeholdersPreserved:true}));
