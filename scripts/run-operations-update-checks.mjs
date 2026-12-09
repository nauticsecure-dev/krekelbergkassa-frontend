import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const frontend = fileURLToPath(new URL('../', import.meta.url));
const backend = path.resolve(frontend, '../krekelbergkassa-backend');
const output = path.join(frontend, 'artifacts/operations-update-20261206');
const filter = 'configured_890_cm|sea_lady_reschedule|calendar_move_cannot|board_transitions_enforce|service_plan_is_versioned|planned_locations_reserve|current_team_members_can|worker_photo_is_linked|movement_lifecycle_and|service_board_preserves';
const result = spawnSync('php', ['vendor/phpunit/phpunit/phpunit', '--colors=never', '--filter', filter,
  '--log-junit', path.join(output, 'backend-junit.xml'), 'tests/Feature/Appointments', 'tests/Feature/Boats/YardCanvasTest.php'], {
  cwd: backend, windowsHide: true, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024,
  env: { ...process.env, VIEW_COMPILED_PATH: path.join(output, 'views'), APP_CONFIG_CACHE: path.join(output, 'isolated-config.php'), APP_ROUTES_CACHE: path.join(output, 'isolated-routes.php') },
});
fs.writeFileSync(path.join(output, 'backend-tests.txt'), (result.stdout || '') + (result.stderr || ''));
fs.writeFileSync(path.join(output, 'backend-check.json'), JSON.stringify({ exitCode: result.status, error: result.error?.message, date: '2026-12-06', scope: 'Focused appointment and yard regression checks', filter, database: 'isolated SQLite memory', broaderSuite: 'INTERRUPTED: runner process ended without a report; no pass claimed' }, null, 2));
console.log((result.stdout || '') + (result.stderr || ''));
process.exitCode = result.status ?? 1;
