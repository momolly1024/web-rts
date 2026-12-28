'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { RTS, arena, unit, runUntil } = require('./helpers');
require('../js/view/music.js');

test('背景音樂：兩首曲子的檔案存在', () => {
  for (const [mood, file] of Object.entries(RTS.music.TRACKS)) {
    assert.ok(fs.existsSync(path.join(__dirname, '..', file)), `${mood} ${file}`);
  }
});

function fakeMusic(store) {
  const made = {}, clock = { now: 100 };
  function Audio(src) {
    this.src = src; this.paused = true; this.currentTime = 0; made[src] = this;
    this.play = () => { this.paused = false; };
    this.pause = () => { this.paused = true; };
  }
  const music = RTS.music.create({
    storage: () => ({ getItem: k => store[k], setItem: (k, v) => { store[k] = v; } }),
    Audio, now: () => clock.now
  });
  const get = mood => made[RTS.music.TRACKS[mood]];
  return { music, clock, get, made };
}

test('背景音樂：操作後才出聲，開戰換曲、停戰後換回並接續，新局從頭', () => {
  const { music, clock, get, made } = fakeMusic({});
  const world = arena(10), app = { world, human: 0 };
  music.frame(app);
  assert.strictEqual(Object.keys(made).length, 0, '使用者操作前不建立播放器');
  music.unlock();
  assert.ok(!get('calm').paused && get('calm').loop && !get('battle'), '戰鬥曲開打前不下載');
  get('calm').currentTime = 12;
  world.players[0].attacked = { time: world.time, x: 1, y: 1 };
  music.frame(app);
  assert.ok(get('calm').paused && !get('battle').paused);
  world.time += 2;
  clock.now += 9;
  music.frame(app);
  assert.ok(!get('calm').paused && get('battle').paused);
  assert.strictEqual(get('calm').currentTime, 12);
  music.frame({ world: arena(10), human: 0 });
  assert.strictEqual(get('calm').currentTime, 0);
});

test('背景音樂：關閉或分頁在背景時暫停', () => {
  const { music, get } = fakeMusic({});
  music.unlock();
  music.setHidden(true);
  assert.ok(get('calm').paused);
  music.setHidden(false);
  assert.ok(!get('calm').paused);
  music.toggle();
  assert.ok(get('calm').paused);
  music.toggle();
  assert.ok(!get('calm').paused);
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
  const env = { storage: () => ({ getItem: k => store[k], setItem: (k, v) => { store[k] = v; } }), now: () => 0 };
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
