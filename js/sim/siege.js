// 投石器：自動架設／收起、拋射石彈、落地範圍傷害（不分敵我）。數值見 data.js 的 units.catapult。
// 單位的 deploy 為 0（收起）～1（架好），deployDir 為 1 架設中、-1 收起中、0 不變。
// 石彈放在 world.shots，以發射當下目標的位置為落點，移動中的單位躲得掉。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var NEAR = 0.8;        // 收不收起都不必走的距離（格）：目的地就在腳下時不收起
  var SLACK = 0.3;       // 判定在射程內的容許誤差，與 movement 的靠近目標一致
  var SWING = 0.6;       // 發射時投臂甩動的秒數（只給畫面用）

  function deployDef(u) {
    return RTS.data.units[u.type].deploy || null;
  }

  // 每步推進架設或收起
  function tick(u, dt) {
    var d = deployDef(u);
    if (!d || !u.deployDir) return;
    if (u.deployDir > 0) {
      u.deploy = Math.min(1, u.deploy + dt / d.setup);
      if (u.deploy >= 1) u.deployDir = 0;
    } else {
      u.deploy = Math.max(0, u.deploy - dt / d.pack);
      if (u.deploy <= 0) u.deployDir = 0;
    }
  }

  function deployed(u) { return u.deploy >= 1; }

  // 移動前的檢查：還沒收好就先收起、這一步不動。回傳 null 表示可以走，否則回傳 approach 的狀態
  function hold(u, goal) {
    if (!u.deploy) { u.deployDir = 0; return null; }
    if (goal.center && RTS.util.dist(u.x, u.y, goal.x + 0.5, goal.y + 0.5) < NEAR) return 'arrived';
    u.deployDir = -1;
    u.nav = null;
    return 'moving';
  }

  // 這個目標是否在最小射程內（太近打不到）
  function tooClose(u, target) {
    var min = RTS.data.units[u.type].attack.minRange || 0;
    return min > 0 && RTS.world.distTo(u.x, u.y, target) < min;
  }

  // 攻擊指令的每一步：太近回傳 'tooClose'；射程外照常靠近（會先收起）；
  // 射程內停下架設，架好且冷卻完才發射。其餘回傳 approach 的狀態
  function engage(world, u, target, dt) {
    if (tooClose(u, target)) return 'tooClose';
    var range = RTS.combat.rangeOf(world, u);
    if (RTS.world.distTo(u.x, u.y, target) > range + SLACK) {
      return RTS.move.approach(world, u, RTS.move.entityGoal(target, range), dt, { eager: true });
    }
    u.nav = null;
    var to = RTS.world.center(target);
    if (Math.abs(to.x - u.x) > 0.01) u.facing = to.x >= u.x ? 1 : -1;
    if (!deployed(u)) { u.deployDir = 1; return 'arrived'; }
    if (u.cooldown <= 0) launch(world, u, to);
    return 'arrived';
  }

  function launch(world, u, to) {
    var atk = RTS.data.units[u.type].attack, s = atk.splash;
    u.cooldown = atk.cooldown;
    u.swing = SWING;
    world.shots.push({
      from: u.id, owner: u.owner, type: u.type, x1: u.x, y1: u.y, x2: to.x, y2: to.y, age: 0,
      flight: s.minFlight + RTS.util.dist(u.x, u.y, to.x, to.y) / s.speed,
      bonus: RTS.research.bonus(world, u.owner, u.type, 'attack')
    });
    world.effects.push({ type: 'launch', x1: u.x, y1: u.y, x2: u.x, y2: u.y, age: 0, life: 0.3 });
  }

  // 落地：半徑內的單位、動物、建築全部受傷，自己人也一樣
  function impact(world, s) {
    var atk = RTS.data.units[s.type].attack;
    // 投石器已被摧毀時仍以它的身分計算（擊倒歸屬、受害者反擊的對象）
    var attacker = RTS.world.get(world, s.from) ||
      { id: s.from, kind: 'unit', type: s.type, owner: s.owner, x: s.x1, y: s.y1 };
    var victims = RTS.world.list(world, function (e) {
      return (e.kind === 'unit' || e.kind === 'animal' || e.kind === 'building') &&
        RTS.world.distTo(s.x2, s.y2, e) <= atk.splash.radius;
    });
    world.effects.push({ type: 'boom', x1: s.x2, y1: s.y2, x2: s.x2, y2: s.y2, age: 0, life: 0.6 });
    victims.forEach(function (e) {
      if (world.entities.has(e.id)) RTS.combat.hit(world, attacker, atk, s.bonus, e);
    });
  }

  // 每步推進飛行中的石彈
  function step(world, dt) {
    if (!world.shots.length) return;
    var landed = [];
    world.shots = world.shots.filter(function (s) {
      s.age += dt;
      if (s.age < s.flight) return true;
      landed.push(s);
      return false;
    });
    landed.forEach(function (s) { impact(world, s); });
  }

  RTS.siege = {
    tick: tick, deployed: deployed, hold: hold, tooClose: tooClose, engage: engage, step: step, NEAR: NEAR
  };
})();
