import test from 'node:test';
import assert from 'node:assert/strict';
import * as card from '../opencard/src/utils/number-game.ts';
import * as landing from '../src/utils/number-game.ts';

for (const [name, game] of [['card', card], ['landing', landing]]) {
  const { readNumberSumProgress, NUMBER_SUM_STORAGE_KEY: key } = game;

  test(`${name}: a first visit never reads a nonexistent score or overwrites storage`, async () => {
    let reads = 0;
    const result = await readNumberSumProgress({
      async getStorageInfo() { return { keys: ['number-sum-audio-v1'] }; },
      async getStorage() { reads++; throw new Error('must not read a missing key'); },
      setStorage() { throw new Error('must not overwrite progress'); },
    });
    assert.equal(result, null);
    assert.equal(reads, 0);
  });

  test(`${name}: an existing score is restored exactly once with its best records`, async () => {
    const saved = { version: 2, maxLevel: 3, last: { level: 3, flips: 9, usedSeconds: 23, completedAt: 123 },
      best: { '1': { flips: 2, usedSeconds: 4, updatedAt: 100 }, '3': { flips: 9, usedSeconds: 23, updatedAt: 123 } } };
    let reads = 0;
    assert.deepEqual(await readNumberSumProgress({
      async getStorageInfo() { return { keys: [key] }; },
      async getStorage(options) { assert.deepEqual(options, { key }); reads++; return { data: saved }; },
    }), saved);
    assert.equal(reads, 1);
  });

  test(`${name}: removal between the key check and read is a handled cache miss`, async () => {
    assert.equal(await readNumberSumProgress({
      async getStorageInfo() { return { keys: [key] }; },
      async getStorage() { throw { errNo: 100401, errMsg: 'getStorage:fail data not found' }; },
    }), null);
  });

  test(`${name}: a real storage failure keeps its cause and allows a later retry`, async () => {
    const error = { errNo: 100492, errMsg: 'getStorage:fail native exception' };
    const storage = {
      async getStorageInfo() { return { keys: [key] }; },
      async getStorage() { throw error; },
    };
    await assert.rejects(readNumberSumProgress(storage), value => value === error);
    storage.getStorage = async () => ({ data: game.createEmptyProgress() });
    assert.deepEqual(await readNumberSumProgress(storage), game.createEmptyProgress());
  });

  test(`${name}: a failed key lookup does not trigger a blind read`, async () => {
    const error = new Error('getStorageInfo failed');
    await assert.rejects(readNumberSumProgress({
      getStorageInfo() { throw error; },
      async getStorage() { assert.fail('must not read when storage metadata is unavailable'); },
    }), value => value === error);
  });

  test(`${name}: invalid storage metadata is reported rather than treated as an empty cache`, async () => {
    await assert.rejects(readNumberSumProgress({
      async getStorageInfo() { return { errMsg: 'getStorageInfo:ok' }; },
      async getStorage() { assert.fail('must not read without a valid key list'); },
    }), /invalid key list/);
  });
}
