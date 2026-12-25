'use strict';
const assert = require('assert');
const { RTS, arena, unit } = require('./helpers');

test('蓋房屋加人口，但不超過本時代的總上限；升時代後上限提高', () => {
  const w = arena(64);
  const tc = RTS.world.addBuilding(w, 'townCenter', 0, 3, 3, true);
  for (let i = 0; i < 5; i++) unit(w, 'villager', 0, 10 + i, 10);
  const train = () => RTS.commands.issue(w, 0, { type: 'train', buildingId: tc.id, unit: 'villager' });
  assert.strictEqual(train().reason, 'popCap');
  for (let i = 0; i < 30; i++) {
    RTS.world.addBuilding(w, 'house', 0, 3 + (i % 15) * 3, 30 + Math.floor(i / 15) * 3, true);
  }
  const cap = () => RTS.world.population(w, 0).cap;
  assert.strictEqual(cap(), 30);
  for (let i = 0; i < 25; i++) unit(w, 'villager', 0, 10 + i % 20, 12 + Math.floor(i / 20));
  assert.strictEqual(train().reason, 'popMax');
  w.players[0].upgrades.age = 1;
  assert.strictEqual(cap(), 40);
  assert.ok(train().ok);
  w.players[0].upgrades.age = 2;
  assert.strictEqual(cap(), 50);
});

test('兩種語言的人口提示都寫明做法', () => {
  for (const lang of ['zh-TW', 'en']) {
    const text = RTS.locales[lang]['error.popCap'];
    assert.ok(/H/.test(text) && /(房屋|House)/.test(text), text);
    assert.ok(/50/.test(RTS.locales[lang]['error.popMax']));
  }
});
