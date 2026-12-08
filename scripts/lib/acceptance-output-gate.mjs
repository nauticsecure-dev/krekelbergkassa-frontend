export function assertOutputEvidence(report) {
  if (report.status !== 'PASS') return;
  if (!report.gitSha || !report.sourceFingerprint || !report.inventory?.length || !report.renderedOutputChecks?.length) throw Error('PASS requires revision, source fingerprint, inventory and rendered output evidence');
  if (report.renderedOutputChecks.some(check => check.status !== 'PASS' || !check.artifact)) throw Error('Incorrect or untested rendered output cannot PASS');
}
