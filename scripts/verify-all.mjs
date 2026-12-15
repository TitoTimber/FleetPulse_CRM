// Local-dev verification runner executing all API test scripts sequentially.
import { spawnSync } from 'child_process';
import path from 'path';

const scripts = [
  'scripts/verify-core.mjs',
  'scripts/verify-deals-and-ai.mjs',
  'scripts/verify-work-management.mjs',
  'scripts/verify-dashboard.mjs',
];

for (const script of scripts) {
  console.log(`\n=== Running ${script} ===`);
  const res = spawnSync(process.execPath, [path.resolve(script)], {
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    console.error(`Verification failed in ${script} (exit ${res.status})`);
    process.exit(res.status || 1);
  }
}

console.log('\nAll verification scripts passed.');
