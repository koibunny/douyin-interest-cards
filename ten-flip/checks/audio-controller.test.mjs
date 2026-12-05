import test from 'node:test';
import assert from 'node:assert/strict';
import { createGameAudio } from '../src/utils/game-audio.ts';

function harness(saved) {
  let state;
  const items = [];
  const writes = [];
  const assets = Object.fromEntries(['music','flip','match','mismatch','win','timeout'].map(key => [key, `https://example.invalid/${key}.wav`]));
  const controller = createGameAudio(assets, value => { state = value; });
  controller.connect({
    getStorageSync: () => saved,
    setStorageSync: (key, value) => writes.push([key, value]),
    createInnerAudioContext() {
      const events = {};
      const item = {
        plays: 0, pauses: 0, stops: 0, destroyed: false, events,
        play() { this.plays++; },
        pause() { this.pauses++; events.pause?.(); },
        stop() { this.stops++; events.stop?.(); },
        destroy() { this.destroyed = true; },
        onPlay: cb => { events.play = cb; }, onPause: cb => { events.pause = cb; },
        onStop: cb => { events.stop = cb; }, onEnded: cb => { events.ended = cb; },
        onError: cb => { events.error = cb; },
      };
      items.push(item); return item;
    },
  });
  return { controller, items, writes, state: () => state };
}

test('first interaction requests playback; playing is shown only after the native event', () => {
  const h = harness();
  assert.equal(h.items.length, 0);
  h.controller.begin();
  assert.equal(h.items[0].plays, 1);
  assert.equal(h.state().musicPlaying, false);
  assert.equal(h.state().musicPending, true);
  h.items[0].events.play();
  assert.equal(h.state().musicPlaying, true);
});

test('a late play event cannot undo a mute action', () => {
  const h = harness();
  h.controller.begin();
  h.controller.toggleMusic();
  h.items[0].events.play();
  assert.equal(h.state().musicEnabled, false);
  assert.equal(h.state().musicPlaying, false);
  assert.ok(h.items[0].pauses >= 1);
  assert.equal(h.writes.at(-1)[1].musicEnabled, false);
});

test('saved mute survives visibility changes; disposal prevents subsequent playback', () => {
  const h = harness({ musicEnabled: false, effectsEnabled: false });
  h.controller.begin(); h.controller.setVisible(false); h.controller.setVisible(true);
  h.controller.cue('flip');
  assert.equal(h.items.length, 0);
  h.controller.toggleMusic();
  h.items[0].events.play();
  h.controller.setVisible(false);
  assert.equal(h.state().musicPlaying, false);
  h.controller.setVisible(true);
  assert.equal(h.items[0].plays, 2);
  h.controller.dispose();
  const plays = h.items[0].plays;
  h.controller.begin(); h.controller.setVisible(true); h.items[0].events.play();
  assert.equal(h.items[0].plays, plays);
  assert.equal(h.items[0].destroyed, true);
});

test('retry replaces a failed player and ignores callbacks from the old instance', () => {
  const h = harness(); h.controller.begin();
  const old = h.items[0]; old.events.error({ errMsg: 'test decoding failure' });
  assert.equal(h.state().musicError, true);
  assert.equal(h.state().musicPlaying, false);
  h.controller.retry();
  assert.equal(old.destroyed, true);
  assert.equal(h.items.length, 2);
  old.events.play();
  assert.equal(h.state().musicPlaying, false);
  h.items[1].events.play();
  assert.equal(h.state().musicPlaying, true);
});

test('effects can be muted independently without stopping the background music', () => {
  const h = harness(); h.controller.begin(); h.items[0].events.play();
  h.controller.cue('flip');
  const effect = h.items[1]; assert.equal(effect.plays, 1);
  h.controller.toggleEffects(); h.controller.cue('match');
  assert.equal(h.items.length, 2);
  assert.ok(effect.stops >= 2);
  assert.equal(h.state().musicPlaying, true);
  assert.equal(h.items[0].pauses, 0);
});
