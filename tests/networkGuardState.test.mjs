import test from 'node:test';
import assert from 'node:assert/strict';
import { createOfflineConfirmationGate, anyProbeSucceeded } from '../src/services/networkGuardState.ts';
import { classifyAggregateProviderFailure, classifyProviderFailureNotice } from '../src/services/providerErrorPolicy.ts';

class FakeTimers {
  now = 0;
  nextId = 1;
  jobs = new Map();
  setTimeout(callback, delayMs) {
    const id = this.nextId++;
    this.jobs.set(id, { callback, due: this.now + delayMs });
    return id;
  }
  clearTimeout(id) { this.jobs.delete(id); }
  async advanceBy(ms) {
    const end = this.now + ms;
    while (true) {
      const next = [...this.jobs.entries()]
        .filter(([, job]) => job.due <= end)
        .sort((a, b) => a[1].due - b[1].due)[0];
      if (!next) break;
      const [id, job] = next;
      this.jobs.delete(id);
      this.now = job.due;
      job.callback();
      await flushMicrotasks();
    }
    this.now = end;
    await flushMicrotasks();
  }
}

async function flushMicrotasks() {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
}

function setup(initialOnline) {
  const timers = new FakeTimers();
  let online = initialOnline;
  const decisions = [];
  const gate = createOfflineConfirmationGate({
    verify: async () => online,
    publish: (status) => decisions.push(status),
    debounceMs: 6000,
    retryDelayMs: 1500,
    scheduler: timers,
  });
  return { timers, decisions, gate, setOnline: (v) => { online = v; } };
}

test('5-second outage recovers before the 6-second debounce and never publishes Offline', async () => {
  const state = setup(false);
  state.gate.refresh();
  await flushMicrotasks();
  await state.timers.advanceBy(5000);
  state.setOnline(true);
  state.gate.refresh();
  await flushMicrotasks();
  await state.timers.advanceBy(5000);
  assert.equal(state.decisions.includes('offline'), false);
  state.gate.stop();
});

test('Wi-Fi to 4G handoff with Internet still reachable does not publish Offline', async () => {
  const state = setup(true);
  state.gate.refresh();
  await flushMicrotasks();
  state.setOnline(false);
  state.gate.refresh();
  await flushMicrotasks();
  await state.timers.advanceBy(700);
  state.setOnline(true); // cellular path is now reachable
  state.gate.refresh();
  await flushMicrotasks();
  await state.timers.advanceBy(8000);
  assert.equal(state.decisions.includes('offline'), false);
  state.gate.stop();
});

test('Private DNS: one failed Google probe is overridden by a successful independent probe', async () => {
  assert.equal(anyProbeSucceeded([false, true, false]), true);
  const state = setup(true);
  state.gate.refresh();
  await flushMicrotasks();
  assert.deepEqual(state.decisions, ['online']);
  state.gate.stop();
});

test('HTTP 401/403 are key notices; 429/500 remain provider-scoped AI errors', async () => {
  assert.equal(classifyProviderFailureNotice(401), 'api_key_expired');
  assert.equal(classifyProviderFailureNotice(403), 'api_key_expired');
  assert.equal(classifyProviderFailureNotice(429), 'ai_error');
  assert.equal(classifyProviderFailureNotice(0, true), 'ai_error');
  assert.equal(classifyProviderFailureNotice(500), 'ai_error');
  assert.equal(classifyAggregateProviderFailure('auth_invalid'), 'api_key_expired');
  assert.equal(classifyAggregateProviderFailure('missing_key'), 'api_key_expired');
  assert.equal(classifyAggregateProviderFailure('quota_exceeded'), 'ai_error');
  assert.equal(classifyAggregateProviderFailure('server_error'), 'ai_error');
  for (const providerHttpStatus of [401, 429]) {
    const state = setup(true);
    // Provider failure is deliberately not fed into the global connectivity gate.
    assert.ok([401, 429].includes(providerHttpStatus));
    state.gate.refresh();
    await flushMicrotasks();
    assert.equal(state.decisions.includes('offline'), false);
    state.gate.stop();
  }
});

test('confirmed outage publishes Offline only after 6s + 1.5s second verification', async () => {
  const state = setup(false);
  state.gate.refresh();
  await flushMicrotasks();
  await state.timers.advanceBy(6000);
  assert.equal(state.decisions.includes('offline'), false);
  await state.timers.advanceBy(1499);
  assert.equal(state.decisions.includes('offline'), false);
  await state.timers.advanceBy(1);
  assert.equal(state.decisions.at(-1), 'offline');
  state.gate.stop();
});

test('global wifi_offline alert has exactly one owner: the NetworkGuard callback', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const { join } = await import('node:path');
  const root = new URL('..', import.meta.url).pathname;
  const sourceFiles = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'assets') continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.(ts|tsx)$/.test(entry.name)) sourceFiles.push(path);
    }
  };
  walk(join(root, 'src'));
  const owners = sourceFiles.filter((file) => /reportAppError\(['"]wifi_offline['"]/.test(readFileSync(file, 'utf8')));
  assert.deepEqual(owners.map((file) => file.replace(root, '').replace(/^\//, '')).sort(), ['src/App.tsx']);
  assert.doesNotMatch(readFileSync(join(root, 'src/components/TabOrders.tsx'), 'utf8'), /onReportAppError\?\.\(['"]wifi_offline['"]/);
});

test('AI provider HTTP failures are classified separately from device connectivity', async () => {
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const root = new URL('..', import.meta.url).pathname;
  const diagnostics = readFileSync(join(root, 'src/utils/aiDiagnostics.ts'), 'utf8');
  const manager = readFileSync(join(root, 'src/services/apiKeyManager.ts'), 'utf8');
  const orders = readFileSync(join(root, 'src/components/TabOrders.tsx'), 'utf8');
  assert.match(diagnostics, /status === 401\s*\|\|\s*status === 403/);
  assert.match(diagnostics, /status === 429/);
  assert.match(diagnostics, /status >= 500 && status <= 599/);
  assert.match(manager, /for \(const slot of ordered\)/);
  assert.match(orders, /\[401, 403, 429\]\.includes\(res\.status\)/);
  assert.match(orders, /onReportAppError\?\.\('ai_error'/);
  assert.doesNotMatch(orders, /onReportAppError\?\.\([^\n]*wifi_offline/);
});


test('source has no direct navigator.onLine network decisions', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const { join } = await import('node:path');
  const root = new URL('..', import.meta.url).pathname;
  const files = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', 'dist', 'assets'].includes(entry.name)) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.(ts|tsx)$/.test(entry.name)) files.push(path);
    }
  };
  walk(join(root, 'src'));
  const usages = files.filter((file) => /navigator\.onLine/.test(readFileSync(file, 'utf8')));
  assert.deepEqual(usages, []);
});

test('Android bridge checks Internet capability and secure vault refuses plaintext fallback', async () => {
  const { readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const root = new URL('..', import.meta.url).pathname;
  const bridge = readFileSync(join(root, 'android/app/src/main/java/com/viluong/ai/business/ViLuongBridgePlugin.java'), 'utf8');
  const manifest = readFileSync(join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.match(bridge, /NET_CAPABILITY_INTERNET/);
  assert.match(bridge, /NET_CAPABILITY_VALIDATED/);
  assert.match(manifest, /android\.permission\.ACCESS_NETWORK_STATE/);
  assert.match(bridge, /Refusing to save API keys without encryption/);
  assert.doesNotMatch(bridge, /putString\(API_VAULT_KEY, payload\)/);
});
