require('node:fs').mkdirSync('.expo', { recursive: true });
const { spawnSync } = require('node:child_process');
// The parity fixture only writes every figure to a file, so it runs when asked for one: PARITY_OUT=before.json, then
// PARITY_OUT=after.json on the changed code, and compare the two files.
const parity = process.env.PARITY_OUT ? ['src/perf/outputParity.test.ts'] : [];
const result = spawnSync(
  process.execPath,
  [
    'scripts/test.cjs',
    '--runInBand',
    '--roots',
    'src',
    '--runTestsByPath',
    'src/perf/loadPerf.test.ts',
    ...parity,
  ],
  {
    stdio: 'inherit',
    env: { ...process.env, PERF: '1' },
  }
);
process.exit(result.status ?? 1);
