'use strict';
const assert = require('assert');
const { RTS, arena, runUntil, unit } = require('./helpers');

const def = RTS.data.units.catapult;
const secs = s => Math.round(s / RTS.data.TICK);

function field() {
  const w = arena(40, { food: 5000, wood: 5000, gold: 5000, stone: 5000 });
  RTS.world.addBuilding(w, 'townCenter', 0, 0, 0, true);
  RTS.world.addBuilding(w, 'townCenter', 1, 36, 36, true);
  return w;
}

// 直接放一台已架好的投石器（省掉 3 秒架設）
function readyCatapult(w, owner, tx, ty) {
  const c = unit(w, 'catapult', owner, tx, ty);
  c.deploy = 1;
  return c;
}

test('投石器：城堡時代在攻城工坊訓練，快捷鍵不與攻城槌重複', () => {
  const w = field();
  for (let i = 0; i < 3; i++) RTS.world.addBuilding(w, 'house', 0, 5 + i * 2, 0, true);
  const shop = RTS.world.addBuilding(w, 'siegeWorkshop', 0, 10, 10, true);
  assert.ok(RTS.data.buildings.siegeWorkshop.trains.includes('catapult'));
  assert.notStrictEqual(def.hotkey, RTS.data.units.ram.hotkey);
  w.players[0].upgrades.age = 1;
  assert.strictEqual(RTS.production.check(w, shop, 'catapult').reason, 'needsCastle');
  w.players[0].upgrades.age = 2;
  assert.ok(RTS.commands.issue(w, 0, { type: 'train', buildingId: shop.id, unit: 'catapult' }).ok);
  assert.ok(runUntil(w, () => RTS.world.unitsOf(w, 0).some(u => u.type === 'catapult'), secs(def.trainTime + 2)));
  const made = RTS.world.unitsOf(w, 0).find(u => u.type === 'catapult');
  assert.strictEqual(made.deploy, 0, '出場時是收起的');
  assert.strictEqual(def.armorType, 'siege');
  assert.ok(def.noHeal, '治療者不能治療投石器');
});

test('投石器：進射程後先架設才發射，移動前要先收起', () => {
  const w = field();
  const cat = unit(w, 'catapult', 0, 10, 10);
  const house = RTS.world.addBuilding(w, 'house', 1, 18, 10, true);
  assert.ok(RTS.commands.issue(w, 0, { type: 'attack', unitIds: [cat.id], targetId: house.id }).ok);
  const start = { x: cat.x, y: cat.y };
  runUntil(w, () => false, secs(def.deploy.setup - 0.5));
  assert.deepStrictEqual({ x: cat.x, y: cat.y }, start, '已在射程內，不必移動');
  assert.ok(cat.deploy > 0 && cat.deploy < 1, '架設中');
  assert.strictEqual(w.shots.length, 0, '架好之前不能發射');
  assert.ok(runUntil(w, () => w.shots.length > 0, secs(1)), '架好就發射');
  assert.strictEqual(cat.deploy, 1);
  const hp = house.hp;
  assert.ok(runUntil(w, () => house.hp < hp, secs(4)), '石彈落地後房屋受傷');
  assert.ok(hp - house.hp >= RTS.combat.damageOf('catapult', RTS.data.buildings.house));
  assert.ok(RTS.combat.damageOf('catapult', RTS.data.buildings.house) > 4 * RTS.combat.damageOf('catapult', RTS.data.units.swordsman),
    '對建築有加成');

  // 下令移動：先收起，收起期間不動
  assert.ok(RTS.commands.issue(w, 0, { type: 'move', unitIds: [cat.id], x: 4, y: 10 }).ok);
  const at = { x: cat.x, y: cat.y };
  runUntil(w, () => false, secs(def.deploy.pack - 0.3));
  assert.deepStrictEqual({ x: cat.x, y: cat.y }, at, '收起前不能移動');
  assert.ok(cat.deploy > 0 && cat.deploy < 1, '收起中');
  assert.ok(runUntil(w, () => cat.x < at.x - 0.5, secs(2)), '收好就出發');
  assert.strictEqual(cat.deploy, 0);
});

test('投石器：射程外的目標會先走過去再架設', () => {
  const w = field();
  const cat = unit(w, 'catapult', 0, 4, 20);
  const house = RTS.world.addBuilding(w, 'house', 1, 22, 20, true);
  RTS.commands.issue(w, 0, { type: 'attack', unitIds: [cat.id], targetId: house.id });
  assert.ok(runUntil(w, () => w.shots.length > 0, secs(30)), '應走進射程、架設、發射');
  const d = RTS.world.distTo(cat.x, cat.y, house);
  assert.ok(d <= def.attack.range + 0.3 && d >= def.attack.range - 1.5, '停在射程邊緣 ' + d);
});

test('投石器：打不到最小射程內的目標', () => {
  const w = field();
  const cat = readyCatapult(w, 0, 10, 10);
  const near = unit(w, 'villager', 1, 12, 10);
  assert.ok(RTS.world.distTo(cat.x, cat.y, near) < def.attack.minRange);
  assert.strictEqual(RTS.commands.issue(w, 0, { type: 'attack', unitIds: [cat.id], targetId: near.id }).reason, 'tooClose');
  assert.strictEqual(RTS.combat.acquire(w, cat, true), null, '不會自動鎖定太近的目標');
  const far = unit(w, 'villager', 1, 16, 10);
  assert.strictEqual(RTS.combat.acquire(w, cat, false), far, '改找射程內較遠的目標');
  // 混編時其他兵種照常攻擊太近的目標
  const sword = unit(w, 'swordsman', 0, 10, 11);
  assert.ok(RTS.commands.issue(w, 0, { type: 'attack', unitIds: [cat.id, sword.id], targetId: near.id }).ok);
  assert.strictEqual(sword.order.targetId, near.id);
  // 目標走進最小射程內：放棄它
  RTS.orders.set(cat, { type: 'attack', targetId: far.id, auto: false });
  far.x = 11.5;
  RTS.game.step(w);
  assert.notStrictEqual(cat.order.targetId, far.id);
});

test('投石器：落點範圍傷害，會誤傷自己人，不算擊倒', () => {
  const w = field();
  const cat = readyCatapult(w, 0, 6, 20);
  const target = unit(w, 'villager', 1, 14, 20);
  const friend = unit(w, 'villager', 0, 14, 21);           // 與目標相隔 1 格
  const myHouse = RTS.world.addBuilding(w, 'house', 0, 15, 19, true);
  const outside = unit(w, 'villager', 1, 14, 23);          // 半徑外
  RTS.commands.issue(w, 0, { type: 'attack', unitIds: [cat.id], targetId: target.id });
  assert.ok(runUntil(w, () => w.shots.length > 0, secs(1)));
  assert.ok(runUntil(w, () => w.shots.length === 0, secs(4)));
  const expected = RTS.combat.damageOf('catapult', RTS.data.units.villager);
  assert.strictEqual(target.maxHp - target.hp, expected);
  assert.strictEqual(friend.maxHp - friend.hp, expected, '自己人也受傷');
  assert.ok(myHouse.hp < myHouse.maxHp, '自己的建築也受傷');
  assert.strictEqual(outside.hp, outside.maxHp, '半徑外不受傷');
  // 誤傷致死：損失照算，但不算擊倒
  friend.hp = 1;
  target.hp = target.maxHp;
  assert.ok(runUntil(w, () => !RTS.world.get(w, friend.id), secs(8)));
  assert.strictEqual(RTS.achievements.stat(w, 0, 'kills'), 0);
  assert.strictEqual(RTS.achievements.stat(w, 0, 'lost'), 1);
});

test('投石器：石彈落在發射當下的位置，走開的單位躲得掉', () => {
  const w = field();
  const cat = readyCatapult(w, 0, 6, 20);
  const target = unit(w, 'villager', 1, 14, 20);
  RTS.commands.issue(w, 0, { type: 'attack', unitIds: [cat.id], targetId: target.id });
  assert.ok(runUntil(w, () => w.shots.length > 0, secs(1)));
  const shot = w.shots[0];
  assert.ok(shot.flight > 1.5, '石彈飛得慢 ' + shot.flight);
  assert.strictEqual(shot.x2, target.x);
  RTS.commands.issue(w, 1, { type: 'move', unitIds: [target.id], x: 14, y: 25 });
  assert.ok(runUntil(w, () => w.shots.length === 0, secs(4)));
  assert.strictEqual(target.hp, target.maxHp, '應落空');
});

test('投石器：電腦簡單難度不訓練，普通與困難城堡時代會帶 1～2 台', () => {
  const AI = 1;
  function trainedBy(difficulty) {
    const w = arena(48, { food: 9000, wood: 9000, gold: 9000, stone: 9000 });
    RTS.world.addBuilding(w, 'townCenter', AI, 4, 4, true);
    RTS.world.addBuilding(w, 'townCenter', 0, 40, 40, true);
    for (let i = 0; i < 8; i++) RTS.world.addBuilding(w, 'house', AI, 1 + i * 3, 14, true);
    for (let i = 0; i < 14; i++) unit(w, 'villager', AI, 2 + i % 10, 9 + Math.floor(i / 10));
    for (let i = 0; i < 8; i++) unit(w, 'swordsman', AI, 10 + i, 2);
    const shop = RTS.world.addBuilding(w, 'siegeWorkshop', AI, 20, 20, true);
    w.players[AI].upgrades.age = 2;
    const ai = RTS.ai.create(AI, difficulty);
    let most = 0;
    for (let i = 0; i < 4000; i++) {
      ai.update(w, RTS.data.TICK);
      RTS.game.step(w);
      if (i % 50) continue;
      const have = RTS.world.unitsOf(w, AI).filter(u => u.type === 'catapult').length +
        shop.queue.filter(q => q.type === 'catapult').length;
      most = Math.max(most, have);
    }
    return most;
  }
  assert.strictEqual(RTS.ai.config('easy').military.catapults, 0);
  const counts = {};
  ['easy', 'normal', 'hard'].forEach(key => { counts[key] = trainedBy(key); });
  console.log("      " + JSON.stringify(counts));
  assert.strictEqual(counts.easy, 0, JSON.stringify(counts));
  assert.ok(counts.normal >= 1 && counts.normal <= 2, JSON.stringify(counts));
  assert.ok(counts.hard >= 1 && counts.hard <= 2, JSON.stringify(counts));
});
