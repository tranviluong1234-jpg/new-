import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withActionTimeout } from '../.tmp-async-action/asyncActionGuard.js';

assert.equal(await withActionTimeout(Promise.resolve('ok'), 100, 'Test'), 'ok');
await assert.rejects(
  withActionTimeout(Promise.reject(new Error('native rejected')), 100, 'Test'),
  /native rejected/,
);
await assert.rejects(
  withActionTimeout(new Promise(() => {}), 15, 'Lưu file'),
  /Lưu file quá thời gian/,
);
let lateRejected = false;
const neverSettles = new Promise((_resolve, reject) => setTimeout(() => { lateRejected = true; reject(new Error('late failure')); }, 35));
await assert.rejects(withActionTimeout(neverSettles, 5, 'Late task'), /Late task quá thời gian/);
await new Promise((resolve) => setTimeout(resolve, 50));
assert.equal(lateRejected, true);
// Source audit: all shared timeout wrappers must delegate to the safe Promise.race helper.
for (const file of [
  '../src/components/BluetoothPrintModal.tsx',
  '../src/components/FilePrintModal.tsx',
  '../src/components/TabCustomers.tsx',
  '../src/components/GoogleDriveSyncPanel.tsx',
  '../src/components/OsmMapModal.tsx',
]) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  assert.match(source, /withActionTimeout\(promise, timeoutMs, label\)/);
  assert.doesNotMatch(source, /promise\.then\(resolve, reject\)\.finally/);
}
const settingsSource = readFileSync(new URL('../src/components/TabSettings.tsx', import.meta.url), 'utf8');
assert.match(settingsSource, /const handleExportJsonBackup = async[\s\S]*?finally \{[\s\S]*?setExportingJson\(false\)/);
assert.match(settingsSource, /registerBackModalHandler\('settings-json-export'/);

console.log('asyncActionGuard: 12/12 checks passed');
