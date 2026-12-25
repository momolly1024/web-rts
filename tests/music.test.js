'use strict';
const assert = require('assert');
const { RTS, arena, unit, runUntil } = require('./helpers');
require('../js/view/music.js');

test('背景音樂：每小節 8 個音位，音高在合理範圍', () => {
  for (const [mood, tune] of Object.entries(RTS.music.TUNES)) {
    for (const bar of tune.bars) assert.strictEqual(bar.melody.length, 8, mood);
    for (let step = 0; step < tune.bars.length * 8; step++) {
      for (const n of RTS.music.notes(mood, step)) {
        assert.ok(n.time > 0, mood);
        if (n.midi !== undefined) assert.ok(n.midi >= 30 && n.midi <= 90, `${mood} ${n.midi}`);
      }
    }
  }
});

test('背景音樂：採集與打獵維持和平曲，攻擊對方才換戰鬥曲', () => {
  const w = arena(30), app = { world: w, human: 0 };
  RTS.world.addBuilding(w, 'townCenter', 0, 1, 1, true);
  RTS.world.addBuilding(w, 'townCenter', 1, 26, 26, true);
  const deer = RTS.world.addAnimal(w, 'deer', 12.5, 12.5), v = unit(w, 'villager', 0, 11, 12);
  RTS.commands.issue(w, 0, { type: 'gather', unitIds: [v.id], targetId: deer.id });
  for (let i = 0; i < 60; i++) { RTS.game.step(w); assert.ok(!RTS.music.fighting(app)); }
  const s = unit(w, 'swordsman', 0, 18, 18), foe = unit(w, 'villager', 1, 19, 18);
  RTS.commands.issue(w, 0, { type: 'attack', unitIds: [s.id], targetId: foe.id });
  assert.ok(runUntil(w, () => RTS.music.fighting(app), 200));

  const quiet = arena(10);
  quiet.players[0].attacked = { time: quiet.time, x: 1, y: 1 };
  assert.ok(RTS.music.fighting({ world: quiet, human: 0 }));
  quiet.time += 2;
  assert.ok(!RTS.music.fighting({ world: quiet, human: 0 }), '挨打停止後交給 HOLD 倒數');
});

test('背景音樂：開關獨立記住；沒有音訊功能時不出錯', () => {
  const store = {};
  const env = { storage: () => ({ getItem: k => store[k], setItem: (k, v) => { store[k] = v; } }) };
  const music = RTS.music.create(env);
  assert.ok(music.enabled());
  assert.strictEqual(music.toggle(), false);
  assert.strictEqual(RTS.music.create(env).enabled(), false);
  music.unlock();
  music.frame({ world: arena(10), human: 0 });
  assert.ok(!(RTS.sound.STORAGE_KEY === RTS.music.STORAGE_KEY));
});

test('背景音樂：主堡倒下後維持戰鬥曲，不切回和平曲', () => {
  const mood = RTS.music.moodFor;
  assert.strictEqual(mood({ over: true, lastRuin: {} }, 100, 0), 'battle');
  assert.strictEqual(mood({ over: false }, 100, 0), 'calm');
  assert.strictEqual(mood({ over: false }, 100, 105), 'battle');
});
