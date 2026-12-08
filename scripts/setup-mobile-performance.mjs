import fs from 'node:fs';
const root='artifacts/mobile-performance-20261206';
fs.mkdirSync(root,{recursive:true});
let source=fs.readFileSync('scripts/start-local-remediation.mjs','utf8')
  .replaceAll('artifacts/video01-local-fixes-20261205',root)
  .replaceAll('.next-video01-remediation-20261205','.next-mobile-performance-verified-20261206')
  .replace('||3036','||3045');
fs.writeFileSync('scripts/start-mobile-performance.mjs',source);
source=fs.readFileSync('scripts/lighthouse-local-remediation.mjs','utf8')
  .replaceAll('artifacts/video01-local-fixes-20261205',root)
  .replace("'--quiet'","'--quiet','--save-assets'");
fs.writeFileSync('scripts/lighthouse-mobile-performance.mjs',source);
source=fs.readFileSync('scripts/run-local-remediation-browser.mjs','utf8').replaceAll('artifacts/video01-local-fixes-20261205',root)
 .replace('playwright.acceptance.config.ts','playwright.mobile-performance.config.ts')
 .replace("'cms-deferred-faq.spec.ts'","'cms-deferred-faq.spec.ts','cms-media.spec.ts','mobile-performance.spec.ts'");
fs.writeFileSync('scripts/regression-mobile-performance.mjs',source);
