import assert from 'node:assert/strict';

const posted = [];
globalThis.self = {
  onmessage: null,
  postMessage: (message) => posted.push(message),
};
await import('../.tmp-json-worker/jsonBackupExport.worker.js?test=1');

const goodPayload = {
  app: 'VĨ LƯƠNG BUSINESS',
  orders: [{ id: 'order-1', deposit: 5500000 }],
  settings: { theme: 'liquid-glass' },
};
globalThis.self.onmessage({ data: { id: 17, payload: goodPayload } });
assert.equal(posted.length, 1);
assert.equal(posted[0].id, 17);
assert.equal(posted[0].ok, true);
assert.deepEqual(JSON.parse(posted[0].json), goodPayload);

const circular = {};
circular.self = circular;
globalThis.self.onmessage({ data: { id: 18, payload: circular } });
assert.equal(posted.length, 2);
assert.equal(posted[1].id, 18);
assert.equal(posted[1].ok, false);
assert.match(posted[1].error, /circular|circular structure|cyclic/i);

globalThis.self.onmessage({ data: { id: 19, action: 'parse', text: JSON.stringify(goodPayload) } });
assert.equal(posted.length, 3);
assert.equal(posted[2].id, 19);
assert.equal(posted[2].ok, true);
assert.deepEqual(posted[2].payload, goodPayload);

globalThis.self.onmessage({ data: { id: 20, action: 'parse', text: '{broken-json' } });
assert.equal(posted.length, 4);
assert.equal(posted[3].id, 20);
assert.equal(posted[3].ok, false);
assert.match(posted[3].error, /JSON|property|position/i);

console.log('jsonBackupExport.worker: 4/4 tests passed');
