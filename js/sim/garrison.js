// 進駐避難：單位進入建築後從地圖上移除（暫存在 building.garrison），緩慢回血，可全部放出。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  function capacity(b) {
    var def = b && b.kind === 'building' && RTS.data.buildings[b.type].garrison;
    return def ? def.capacity : 0;
  }

  function count(b) {
    return b.garrison ? b.garrison.length : 0;
  }

  function hasRoom(b) {
    return !!b && b.complete && count(b) < capacity(b);
  }

  function enter(world, b, u) {
    var resume = u.order.resume || null;      // 出來後回去做原本的工作
    world.entities.delete(u.id);
    RTS.orders.set(u, { type: 'idle' });
    u.saved = resume;
    (b.garrison || (b.garrison = [])).push(u);
  }

  function update(world, u, dt) {
    var o = u.order;
    var b = RTS.world.get(world, o.targetId);
    if (!b || b.owner !== u.owner || !hasRoom(b)) { RTS.orders.set(u, { type: 'idle' }); return; }
    if (u.wait > 0) { u.wait -= dt; return; }
    var status = RTS.move.approach(world, u, RTS.move.entityGoal(b, 0.75), dt);
    if (status === 'blocked') {
      o.fails = (o.fails || 0) + 1;
      u.wait = 1.0;
      if (o.fails >= 3) RTS.orders.set(u, { type: 'idle' });
    } else if (status === 'arrived') {
      enter(world, b, u);
    }
  }

  // 把單位放回以 from 為起點的相連空格；放不下的留在回傳清單
  function place(world, units, from) {
    var tiles = from ? RTS.map.spreadTiles(world.map, from.x, from.y, units.length) : [];
    tiles.forEach(function (t, i) {
      var u = units[i];
      u.x = t.x + 0.5;
      u.y = t.y + 0.5;
      var job = u.saved;
      u.saved = null;
      if (job) job.returning = u.carry.amount > 0;
      RTS.orders.set(u, job || { type: 'idle' });
      world.entities.set(u.id, u);
    });
    return units.slice(tiles.length);
  }

  // 全部放出；周圍沒有空位的單位繼續留在裡面。回傳放出人數
  function release(world, b) {
    var inside = b.garrison || [];
    if (!inside.length) return 0;
    b.garrison = place(world, inside, RTS.production.spawnTile(world, b));
    return inside.length - b.garrison.length;
  }

  // 建築被毀：占地已清空，單位原地逃出並保留目前生命
  function onDestroyed(world, b) {
    if (!count(b)) return;
    var from = { x: b.x + Math.floor(b.w / 2), y: b.y + Math.floor(b.h / 2) };
    b.garrison = place(world, b.garrison, from);
  }

  function heal(b, dt) {
    if (!count(b)) return;
    var rate = RTS.data.buildings[b.type].garrison.healRate;
    b.garrison.forEach(function (u) { u.hp = Math.min(u.maxHp, u.hp + rate * dt); });
  }

  // 全部村民避難：依距離由近到遠填滿各座避難建築的空位。
  // towns 是己方完工的避難建築；回傳 entering（依建築分組）與裝不下的 overflow（附最近的建築）
  function allot(units, towns) {
    var pairs = [];
    units.forEach(function (u) {
      towns.forEach(function (b) { pairs.push({ u: u, b: b, d: RTS.world.distTo(u.x, u.y, b) }); });
    });
    pairs.sort(function (a, c) { return a.d - c.d || a.u.id - c.u.id || a.b.id - c.b.id; });
    var entering = towns.map(function (b) { return { building: b, units: [] }; });
    var overflow = towns.map(function (b) { return { building: b, units: [] }; });
    var placed = {};
    pairs.forEach(function (p) {
      var group = entering[towns.indexOf(p.b)];
      if (placed[p.u.id] || count(p.b) + group.units.length >= capacity(p.b)) return;
      placed[p.u.id] = true;
      group.units.push(p.u);
    });
    pairs.forEach(function (p) {
      if (placed[p.u.id]) return;
      placed[p.u.id] = true;       // pairs 由近到遠，第一次遇到的就是最近的建築
      overflow[towns.indexOf(p.b)].units.push(p.u);
    });
    function used(g) { return g.units.length > 0; }
    return { entering: entering.filter(used), overflow: overflow.filter(used) };
  }

  RTS.garrison = {
    allot: allot,
    capacity: capacity, count: count, hasRoom: hasRoom, update: update,
    release: release, onDestroyed: onDestroyed, heal: heal
  };
})();
