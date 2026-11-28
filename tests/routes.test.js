// AI 進攻路線：中路與兩翼隨機
'use strict';
const assert = require('assert');
const { RTS } = require('./helpers');

const AI_ID = 1;

test('進攻路線：普通第 3 波起、困難第 2 波起換路，簡單永遠中路', () => {
  for (const [key, from] of [['easy', 0], ['normal', 3], ['peaceful', 3], ['hard', 2]]) {
    const cfg = RTS.ai.config(key);
    assert.strictEqual(cfg.flank.fromWave, from, key);
    for (const seed of [0, 7, 2024]) {
      for (let wave = 1; wave <= 12; wave++) {
        const lane = RTS.ai.routes.pick(cfg, wave, seed);
        assert.strictEqual(lane, RTS.ai.routes.pick(cfg, wave, seed), '重跑結果相同');
        if (!from || wave < from) assert.strictEqual(lane, 'mid');
      }
    }
  }
});

test('進攻路線：隨機選三路，比例接近，也會連續走同一路', () => {
  const cfg = RTS.ai.config('hard'), count = { mid: 0, left: 0, right: 0 };
  let repeats = 0, total = 0;
  for (let seed = 1; seed <= 300; seed++) {
    let previous = null;
    for (let wave = 2; wave <= 11; wave++) {
      const lane = RTS.ai.routes.pick(cfg, wave, seed * 104729);
      count[lane]++;
      total++;
      if (lane === previous) repeats++;
      previous = lane;
    }
  }
  for (const lane in count) assert.ok(Math.abs(count[lane] / total - 1 / 3) < 0.04, JSON.stringify(count));
  assert.ok(repeats / total > 0.2 && repeats / total < 0.4, '連續相同 ' + repeats + '/' + total);
});

test('進攻路線：兩翼中繼點分在直線兩側且在地圖內，中路沒有中繼點', () => {
  const cfg = RTS.ai.config('normal'), map = { width: 64, height: 64 };
  const from = { x: 52, y: 52 }, to = { x: 12, y: 12 };
  assert.strictEqual(RTS.ai.routes.waypoint(cfg, map, from, to, 'mid'), null);
  const [l, r] = ['left', 'right'].map(lane => RTS.ai.routes.waypoint(cfg, map, from, to, lane));
  assert.ok((l.x - l.y) * (r.x - r.y) < 0, '分在兩側');
  for (const p of [l, r]) {
    assert.ok(Math.abs(p.x - p.y) > 20, '離中路夠遠');
    assert.ok(p.x >= 4 && p.x <= 60 && p.y >= 4 && p.y <= 60);
  }
});

slowTest('進攻路線：繞側翼的部隊真的走到側面，之後攻向玩家主堡', () => {
  let flankedGames = 0;
  for (const seed of [7, 2024, 31337, 5, 88, 404]) {
    const world = RTS.game.create(seed), ai = RTS.ai.create(AI_ID, 'hard');
    const tc = RTS.world.buildingsOf(world, 0, 'townCenter')[0];
    tc.hp = tc.maxHp = 1e9;
    const flanked = new Map();     // 單位 id → 中繼點
    const arrived = new Set(), lanes = [];
    for (let i = 0; i < 600 / RTS.data.TICK; i++) {
      ai.update(world, RTS.data.TICK);
      RTS.game.step(world);
      if (ai.state.waves > lanes.length) lanes.push(ai.state.lane);
      if (i % 20) continue;
      for (const [id, via] of Object.entries(ai.state.wave)) if (via !== true) flanked.set(+id, via);
      for (const [id, via] of flanked) {
        const u = RTS.world.get(world, id);
        if (u && RTS.util.dist(u.x, u.y, via.x, via.y) <= 6) arrived.add(id);
      }
    }
    const info = `seed ${seed} ${lanes.join(',')} 繞路 ${flanked.size} 抵達 ${arrived.size}`;
    console.log('      ' + info);
    assert.strictEqual(lanes[0], 'mid', info);
    if (flanked.size) flankedGames++;
    assert.ok(arrived.size >= flanked.size / 2, info);
    assert.ok(Object.values(ai.state.wave).every(v => v === true || v.until > world.time - 5), info);
  }
  assert.ok(flankedGames >= 2, '應有對局走側翼：' + flankedGames);
});

test('投降：立即落敗、對方獲勝，之後不能再下指令', () => {
  const world = RTS.game.create(7);
  assert.ok(RTS.commands.issue(world, 0, { type: 'surrender' }).ok);
  assert.strictEqual(world.over, true);
  assert.strictEqual(world.winner, AI_ID);
  assert.strictEqual(world.surrendered, 0);
  assert.strictEqual(RTS.commands.issue(world, 0, { type: 'surrender' }).reason, 'gameOver');
  assert.ok(RTS.achievements.summary(world, 0).some(a => a.id === 'sheep'));
});
