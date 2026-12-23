import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDataGate } from '../opencard/src/utils/startup.ts';

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test('injected startup data avoids the fallback read entirely', async () => {
  const host = { level: 1 };
  let reads = 0;
  const gate = createInitialDataGate(async () => { reads++; return { level: 2 }; });
  assert.equal(gate.offer(host), true);
  assert.equal(await gate.start(), host);
  assert.equal(reads, 0);
});

test('a late host payload releases a stalled fallback without resetting the committed game', async () => {
  const request = deferred();
  const sources = [];
  const gate = createInitialDataGate(() => request.promise, { onResolve: source => sources.push(source) });
  const ready = gate.start();
  await Promise.resolve();
  const host = { level: 1 };
  assert.equal(gate.offer(host), true);
  assert.equal(await ready, host);
  request.resolve({ level: 12 });
  await Promise.resolve();
  assert.equal(await gate.start(), host);
  assert.equal(gate.offer({ level: 3 }), false);
  assert.deepEqual(sources, ['injected']);
});

test('missing or invalid host data preserves a single in-flight fallback', async () => {
  let reads = 0;
  const request = deferred();
  const gate = createInitialDataGate(() => { reads++; return request.promise; });
  const first = gate.start();
  assert.equal(gate.offer(null), false);
  assert.equal(gate.start(), first);
  await Promise.resolve();
  assert.equal(reads, 1);
  const fetched = { level: 1 };
  request.resolve(fetched);
  assert.equal(await first, fetched);
});

test('explicit retry continues to require a fresh response', async () => {
  const fresh = { revision: 2 };
  const gate = createInitialDataGate(async () => fresh, { allowInjected: false });
  assert.equal(gate.offer({ revision: 1 }), false);
  assert.equal(await gate.start(), fresh);
});

test('a failed fallback keeps its failure result instead of inventing game data', async () => {
  const gate = createInitialDataGate(async () => { throw new Error('read failed'); });
  assert.equal(await gate.start(), null);
});

test('unmount cancels result delivery and safely consumes a later rejection', async () => {
  const request = deferred();
  const gate = createInitialDataGate(() => request.promise);
  const ready = gate.start();
  await Promise.resolve();
  gate.cancel();
  assert.equal(await ready, null);
  request.reject(new Error('late request failure'));
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(gate.offer({ level: 1 }), false);
});

test('different card instances do not share injected or fetched state', async () => {
  const a = createInitialDataGate(async () => ({ card: 'a' }));
  const b = createInitialDataGate(async () => ({ card: 'b' }));
  a.offer({ card: 'host-a' });
  assert.deepEqual(await a.start(), { card: 'host-a' });
  assert.deepEqual(await b.start(), { card: 'b' });
});
