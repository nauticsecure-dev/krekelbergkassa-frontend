import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cli = path.join(root, 'artifacts/website-acceptance/tools/node_modules/lighthouse/cli/index.js');
if (!fs.existsSync(cli)) throw new Error('Install Lighthouse in artifacts/website-acceptance/tools first; see WEBSITE_ACCEPTANCE.md.');
const directory = path.join(root, 'artifacts/website-acceptance/lighthouse');
fs.mkdirSync(directory, { recursive: true });
const summary = { environment: 'local Next.js development server; not production performance acceptance', pages: [] };
for (const [name, route] of [['home', '/nl'], ['service', '/nl/diensten/winterstalling'], ['contact', '/nl/contact']]) {
  for (const device of ['mobile', 'desktop']) {
    const output = path.join(directory, `${name}-${device}.json`);
    console.log(`Auditing ${route} on ${device}…`);
    const args = [cli, `http://localhost:3030${route}`, '--chrome-flags=--headless',
      '--only-categories=performance,accessibility,best-practices,seo', '--output=json', `--output-path=${output}`, '--quiet', '--max-wait-for-load=20000'];
    if (device === 'desktop') args.push('--preset=desktop');
    const result = spawnSync(process.execPath, args, { cwd: root, windowsHide: true, timeout: 180000,
      env: { ...process.env, CHROME_PATH: chromium.executablePath() }, encoding: 'utf8' });
    fs.writeFileSync(path.join(directory, `${name}-${device}.log`), `${result.stdout || ''}${result.stderr || ''}`);
    if (result.status !== 0 || !fs.existsSync(output)) {
      summary.pages.push({ route, device, status: 'FAILED', reason: result.error?.message || 'Inspect audit log' });
      console.log('Audit could not complete; inspect its log.');
    } else {
      const report = JSON.parse(fs.readFileSync(output, 'utf8'));
      const scores = Object.fromEntries(Object.entries(report.categories).map(([key, value]) => [key, Math.round(value.score * 100)]));
      const findings = Object.values(report.audits).filter(audit => audit.score !== null && audit.score < 1 && audit.scoreDisplayMode !== 'informative')
        .map(audit => ({ id: audit.id, title: audit.title, score: audit.score, value: audit.displayValue }));
      summary.pages.push({ route, device, status: report.runtimeError ? 'FAILED' : 'MEASURED', scores, findings, warnings: report.runWarnings, runtimeError: report.runtimeError });
      console.log(JSON.stringify(scores));
    }
    fs.writeFileSync(path.join(root, 'artifacts/website-acceptance/lighthouse-summary.json'), JSON.stringify(summary, null, 2));
  }
}
if (summary.pages.some(page => page.status === 'FAILED')) process.exitCode = 1;
