'use strict';
const assert = require('assert');
const { RTS, arena, runUntil, unit } = require('./helpers');

const CAP = RTS.data.buildings.townCenter.garrison.capacity;

function base() {
  const w = arena(48);
  const tc = RTS.world.addBuilding(w, 'townCenter', 0, 6, 6, true);
  RTS.world.addBuilding(w, 'townCenter', 1, 42, 42, true);
  const alarm = () => RTS.commands.issue(w, 0, { type: 'shelterVillagers' });
  const villagers = (n, x, y) => Array.from({ length: n }, (_, i) =>
    unit(w, 'villager', 0, x + i % 5, y + Math.floor(i / 5)));
  return { w, tc, alarm, villagers };
}

test('全部村民避難：忙碌的村民也進駐，士兵與敵方不動，出來後回去採集', () => {
  const { w, tc, alarm, villagers } = base();
  const [a, b] = villagers(2, 14, 8);
  const tree = RTS.world.addNode(w, 'tree', 18, 12);
  RTS.commands.issue(w, 0, { type: 'gather', unitIds: [a.id], targetId: tree.id });
  const soldier = unit(w, 'swordsman', 0, 20, 20);
  const enemy = unit(w, 'villager', 1, 30, 30);
  const result = alarm();
  assert.ok(result.ok);
  assert.strictEqual(result.outside, 0);
  assert.strictEqual(soldier.order.type, 'idle');
  assert.strictEqual(enemy.order.type, 'idle');
  assert.ok(runUntil(w, () => RTS.garrison.count(tc) === 2, 1000));
  RTS.commands.issue(w, 0, { type: 'ungarrison', buildingId: tc.id });
  assert.strictEqual(a.order.type, 'gather');
  assert.strictEqual(b.order.type, 'idle');
});

test('裝不下時近的先進，其餘跑到主堡旁', () => {
  const { w, tc, alarm, villagers } = base();
  const near = villagers(CAP, 12, 6);
  const far = villagers(3, 30, 6);
  assert.strictEqual(alarm().outside, 3);
  far.forEach(u => assert.strictEqual(u.order.type, 'move'));
  assert.ok(runUntil(w, () => RTS.garrison.count(tc) === CAP && far.every(u => u.order.type === 'idle'), 2000));
  near.forEach(u => assert.ok(!w.entities.has(u.id)));
  far.forEach(u => assert.ok(RTS.world.distTo(u.x, u.y, tc) < 5, '停在主堡旁'));
});

test('兩座主堡：進最近的，近的滿了改去另一座；未完工的不算', () => {
  const { w, tc, alarm, villagers } = base();
  const second = RTS.world.addBuilding(w, 'townCenter', 0, 30, 6, true);
  const site = RTS.world.addBuilding(w, 'townCenter', 0, 18, 30, false);
  villagers(CAP + 2, 12, 6);
  const byBuilder = unit(w, 'villager', 0, 18, 28);
  assert.strictEqual(alarm().outside, 0);
  assert.notStrictEqual(byBuilder.order.targetId, site.id);
  assert.ok(runUntil(w, () => RTS.garrison.count(tc) + RTS.garrison.count(second) === CAP + 3, 3000));
  assert.strictEqual(RTS.garrison.count(tc), CAP);
});

test('沒有村民或沒有主堡時回報原因', () => {
  const { w, tc, alarm, villagers } = base();
  assert.strictEqual(alarm().reason, 'noUnits');
  villagers(1, 12, 6);
  RTS.world.remove(w, tc);
  assert.strictEqual(alarm().reason, 'noShelter');
});
