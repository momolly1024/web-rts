'use strict';
const assert = require('assert');
const { RTS, arena, runUntil, unit } = require('./helpers');

const S = (world, pid = 0) => RTS.stats.summary(world, pid);
// 雙方各放一座主堡，推進模擬時才不會立刻分出勝負
const keep = world => [0, 1].forEach(p => RTS.world.addBuilding(world, 'townCenter', p, 20, 1 + p * 6, true));
const every = () => Math.round(RTS.data.stats.sampleEvery / RTS.data.TICK);

test('統計：村民交貨記入採集量，市場交易不算', () => {
  const world = arena(24, { food: 0, wood: 1000, gold: 1000, stone: 0 });
  keep(world);
  const node = RTS.world.addNode(world, 'tree', 15, 3);
  const v = unit(world, 'villager', 0, 17, 3);
  assert.ok(RTS.commands.issue(world, 0, { type: 'gather', unitIds: [v.id], targetId: node.id }).ok);
  assert.ok(runUntil(world, () => S(world).gathered.wood >= 10, 3000));
  assert.strictEqual(S(world).gathered.wood, world.players[0].res.wood - 1000, '採集量等於入庫增加量');
  const before = S(world).gathered;
  const market = RTS.world.addBuilding(world, 'market', 0, 2, 12, true);
  assert.ok(RTS.market.trade(world, market, 'food', 'buy').ok);
  assert.ok(RTS.market.trade(world, market, 'wood', 'sell').ok);
  const after = S(world).gathered;
  assert.deepStrictEqual(after, before);
  assert.strictEqual(S(world, 1).gathered.wood, 0, '對手不受影響');
});

test('統計：訓練完成計數，開局單位不算', () => {
  const world = arena(24, { food: 2000, wood: 2000, gold: 2000, stone: 0 });
  keep(world);
  unit(world, 'villager', 0, 2, 2);
  assert.strictEqual(S(world).trained, 0);
  RTS.world.addBuilding(world, 'house', 0, 18, 18, true);
  const barracks = RTS.world.addBuilding(world, 'barracks', 0, 8, 10, true);
  assert.ok(RTS.production.enqueue(world, barracks, 'swordsman').ok);
  assert.ok(RTS.production.enqueue(world, barracks, 'swordsman').ok);
  assert.ok(runUntil(world, () => !barracks.queue.length, 1600));
  assert.strictEqual(S(world).trained, 2);
  assert.strictEqual(S(world, 1).trained, 0);
});

test('統計：施工完成才算建造，開局完工的主堡與工地都不算', () => {
  const world = arena(24, { food: 1000, wood: 1000, gold: 1000, stone: 0 });
  keep(world);
  assert.strictEqual(S(world).built, 0);
  const a = unit(world, 'villager', 0, 8, 8), b = unit(world, 'villager', 0, 9, 8);
  assert.ok(RTS.commands.issue(world, 0, { type: 'build', unitIds: [a.id, b.id], building: 'house', tx: 11, ty: 11 }).ok);
  runUntil(world, () => false, 5);
  assert.strictEqual(S(world).built, 0, '工地不算');
  const house = RTS.world.buildingsOf(world, 0, 'house')[0];
  assert.ok(runUntil(world, () => house.complete, 3000));
  runUntil(world, () => false, 20);
  assert.strictEqual(S(world).built, 1, '兩人同時施工也只算一次');
});

test('統計：摧毀建築記在攻擊方，損失建築記在受害方；單位擊倒與陣亡沿用成就計數', () => {
  const world = arena();
  const soldier = unit(world, 'swordsman', 0, 2, 2);
  const hitBy = target => {
    target.hp = 0.5;
    RTS.combat.hit(world, soldier, RTS.data.units.swordsman.attack, 0, target);
  };
  hitBy(RTS.world.addBuilding(world, 'house', 1, 5, 5, true));
  hitBy(unit(world, 'archer', 1, 3, 2));
  assert.strictEqual(S(world).razed, 1);
  assert.strictEqual(S(world).buildingsLost, 0);
  assert.strictEqual(S(world, 1).buildingsLost, 1);
  assert.strictEqual(S(world, 1).razed, 0);
  assert.strictEqual(S(world).kills, 1);
  assert.strictEqual(S(world, 1).lost, 1);
});

test('統計：升時代完成時記下當時的秒數，未到達的時代沒有紀錄', () => {
  const world = arena(30, { food: 3000, wood: 3000, gold: 3000, stone: 0 });
  const tc = RTS.world.addBuilding(world, 'townCenter', 0, 1, 1, true);
  RTS.world.addBuilding(world, 'townCenter', 1, 26, 26, true);
  RTS.world.addBuilding(world, 'barracks', 0, 10, 10, true);
  RTS.world.addBuilding(world, 'lumberCamp', 0, 15, 14, true);
  assert.ok(RTS.commands.issue(world, 0, { type: 'research', buildingId: tc.id, track: 'age' }).ok);
  assert.ok(runUntil(world, () => RTS.research.age(world, 0) === 1, 4000));
  const ages = S(world).ages;
  assert.strictEqual(ages[1], world.time);
  assert.strictEqual(ages[2], undefined);
  assert.deepStrictEqual(S(world, 1).ages, {});
});

test('統計：軍隊人數依間隔取樣（不含村民），結束時補一筆', () => {
  const world = arena();
  keep(world);
  unit(world, 'villager', 0, 2, 2);
  unit(world, 'swordsman', 0, 3, 3);
  unit(world, 'archer', 0, 4, 3);
  unit(world, 'archer', 1, 4, 12);
  const n = every();
  runUntil(world, () => false, n * 2 + 7);
  const army = S(world).army;
  assert.deepStrictEqual(army.map(p => p[1]), [2, 2], '兩次取樣，村民不算');
  army.forEach((p, i) => assert.ok(Math.abs(p[0] - RTS.data.stats.sampleEvery * (i + 1)) < 1e-6, '取樣時間 ' + p[0]));
  assert.deepStrictEqual(S(world, 1).army.map(p => p[1]), [1, 1]);
  RTS.game.surrender(world, 0);
  assert.strictEqual(S(world).army.length, 3);
  assert.strictEqual(S(world).army[2][0], world.time);
  RTS.game.surrender(world, 0);
  assert.strictEqual(S(world).army.length, 3, '同一時間點不重複取樣');
});

test('統計：主堡被摧毀結束對局時也補一筆最後取樣', () => {
  const world = arena();
  RTS.world.addBuilding(world, 'townCenter', 0, 20, 1, true);
  const enemy = RTS.world.addBuilding(world, 'townCenter', 1, 20, 7, true);
  unit(world, 'swordsman', 0, 3, 3);
  runUntil(world, () => false, 3);
  RTS.world.remove(world, enemy);
  RTS.game.step(world);
  assert.ok(world.over);
  const army = S(world).army;
  assert.strictEqual(army.length, 1);
  assert.deepStrictEqual(army[0], [world.time, 1]);
});

// 同一個種子跑兩次，一次停用統計，雙方的實體與資源要完全相同
function snapshot(seed, steps, disable) {
  const saved = RTS.stats;
  if (disable) {
    RTS.stats = {};
    Object.keys(saved).forEach(k => { RTS.stats[k] = () => {}; });
  }
  try {
    const world = RTS.game.create(seed);
    const ai = RTS.ai.create(1);
    for (let i = 0; i < steps && !world.over; i++) {
      ai.update(world, RTS.data.TICK);
      RTS.game.step(world);
    }
    const ents = [];
    world.entities.forEach(e => ents.push([e.id, e.type, e.owner, e.x.toFixed(4), e.y.toFixed(4), e.hp]));
    return JSON.stringify({ ents, res: world.players.map(p => p.res), upgrades: world.players.map(p => p.upgrades) });
  } finally {
    RTS.stats = saved;
  }
}

test('統計：記錄不影響模擬結果', () => {
  assert.strictEqual(snapshot(7, 1000, false), snapshot(7, 1000, true));
});

test('統計：時間格式 m:ss', () => {
  require('../js/view/stats-panel.js');
  assert.strictEqual(RTS.statsPanel.clock(0), '0:00');
  assert.strictEqual(RTS.statsPanel.clock(65.9), '1:05');
  assert.strictEqual(RTS.statsPanel.clock(754), '12:34');
});
