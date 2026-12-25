// 世界狀態：實體的建立/移除、玩家資源與人口、常用查詢。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  function create(opts) {
    opts = opts || {};
    var data = RTS.data;
    var players = data.players.map(function (p, id) {
      var res = {};
      var start = opts.resources || data.START_RESOURCES;
      data.resources.forEach(function (r) { res[r] = start[r] || 0; });
      // reseeds：磨坊預付的農田重種次數；prices：市場價格（見 market.js）
      return { id: id, civ: (opts.civs && opts.civs[id]) || null, res: res, upgrades: {}, reseeds: 0, prices: null };
    });
    return {
      map: RTS.map.create(opts.width || data.MAP_SIZE, opts.height || data.MAP_SIZE),
      players: players,
      entities: new Map(),
      nextId: 1,
      time: 0,
      tick: 0,
      effects: [],        // 繪圖用的短暫效果（箭矢、打擊）
      shots: [],          // 飛行中的投石器石彈（見 siege.js），落地才造成傷害
      fog: null,          // 戰爭迷霧（見 fog.js）；null 代表全部看得見
      pathBudget: 0,
      over: false,
      winner: null
    };
  }

  function add(world, e) {
    e.id = world.nextId++;
    world.entities.set(e.id, e);
    return e;
  }

  function addNode(world, type, tx, ty) {
    var def = RTS.data.nodes[type];
    var e = add(world, { kind: 'node', type: type, owner: null, x: tx, y: ty, w: 1, h: 1, amount: def.amount });
    RTS.map.setOccupant(world.map, e, e.id);
    return e;
  }

  // 建築占地。多數是 size 見方；有 length 的長條建築（城門）依朝向沿 x（偶數）或 y（奇數）延伸
  function footprint(type, dir) {
    var def = RTS.data.buildings[type];
    if (!def.length) return { w: def.size, h: def.size };
    return dir % 2 ? { w: def.size, h: def.length } : { w: def.length, h: def.size };
  }

  // complete=false 代表剛放下的工地
  function addBuilding(world, type, owner, tx, ty, complete, dir) {
    var def = RTS.data.buildings[type];
    var turn = ((dir | 0) % 4 + 4) % 4, area = footprint(type, turn);
    var e = add(world, {
      kind: 'building', type: type, owner: owner, x: tx, y: ty, w: area.w, h: area.h,
      maxHp: def.hp, hp: complete ? def.hp : def.hp * 0.1,
      progress: complete ? 1 : 0, complete: !!complete, queue: [], builders: 0, dir: turn
    });
    if (def.walkable) RTS.map.setFloor(world.map, e, e.id);
    else RTS.map.setOccupant(world.map, e, e.id);
    if (def.gate) RTS.map.setGate(world.map, e, owner);
    if (def.farm) {
      e.amount = complete ? RTS.farm.food(world, owner) : 0;
      e.farmer = 0;
    }
    return e;
  }

  // x, y 為連續座標（格中心是 n + 0.5）
  function addUnit(world, type, owner, x, y) {
    var def = RTS.data.units[type];
    var hp = def.hp + (RTS.research ? RTS.research.tierBonus(world, owner, type, 'hp') : 0);    // 含兵種升級
    var u = add(world, {
      kind: 'unit', type: type, owner: owner, x: x, y: y, hp: hp, maxHp: hp,
      order: { type: 'idle' }, nav: null, cooldown: 0, carry: { resource: null, amount: 0 },
      scanTimer: 0, facing: 1, swing: 0
    });
    if (def.deploy) { u.deploy = 0; u.deployDir = 0; }      // 需架設的攻城武器，出場時是收起的
    return u;
  }

  function addAnimal(world, type, x, y) {
    var def = RTS.data.animals[type];
    return add(world, {
      kind: 'animal', type: type, owner: null, x: x, y: y, hp: def.hp, maxHp: def.hp,
      home: { x: x, y: y }, order: { type: 'idle' }, nav: null, targetId: 0, threat: 0,
      cooldown: 0, timer: 0, rest: 0, fleeing: false, facing: 1, swing: 0,
      stroll: null, pause: 1, strolls: 0
    });
  }

  function remove(world, e) {
    if (!world.entities.has(e.id)) return;
    world.entities.delete(e.id);
    // 留下最後一座被移除的完工主堡外觀，供結束時的崩塌動畫使用（只是資料，模擬不讀它）
    if (e.kind === 'building' && e.type === 'townCenter' && e.complete) world.lastRuin = Object.assign({}, e);
    if (e.kind === 'building' && RTS.data.buildings[e.type].gate) RTS.map.setGate(world.map, e, null);
    if (e.kind === 'building' && RTS.data.buildings[e.type].walkable) RTS.map.setFloor(world.map, e, 0);
    else if (e.kind === 'node' || e.kind === 'building') RTS.map.setOccupant(world.map, e, 0);
    if (e.kind === 'building') RTS.garrison.onDestroyed(world, e);
  }

  function get(world, id) {
    return world.entities.get(id) || null;
  }

  function list(world, filter) {
    var out = [];
    world.entities.forEach(function (e) { if (!filter || filter(e)) out.push(e); });
    return out;
  }

  function unitsOf(world, owner) {
    return list(world, function (e) { return e.kind === 'unit' && e.owner === owner; });
  }

  function buildingsOf(world, owner, type) {
    return list(world, function (e) {
      return e.kind === 'building' && e.owner === owner && (!type || e.type === type);
    });
  }

  function defOf(e) {      // units / buildings / nodes / animals
    return RTS.data[e.kind + 's'][e.type];
  }

  // 沒有占地寬度者（單位、動物）以點座標表示
  function center(e) {
    return e.w === undefined ? { x: e.x, y: e.y } : { x: e.x + e.w / 2, y: e.y + e.h / 2 };
  }

  // 點到實體外緣的距離
  function distTo(x, y, e) {
    if (e.w === undefined) return RTS.util.dist(x, y, e.x, e.y);
    return RTS.util.distToRect(x, y, e);
  }

  function nearest(world, x, y, filter, maxDist) {
    var best = null, bestD = maxDist === undefined ? Infinity : maxDist;
    world.entities.forEach(function (e) {
      if (!filter(e)) return;
      var d = distTo(x, y, e);
      if (d <= bestD) { bestD = d; best = e; }
    });
    return best;
  }

  function canAfford(world, pid, cost) {
    var res = world.players[pid].res;
    return Object.keys(cost).every(function (k) { return res[k] >= cost[k]; });
  }

  function pay(world, pid, cost) {
    if (!canAfford(world, pid, cost)) return false;
    var res = world.players[pid].res;
    Object.keys(cost).forEach(function (k) { res[k] -= cost[k]; });
    return true;
  }

  function refund(world, pid, cost) {
    var res = world.players[pid].res;
    Object.keys(cost).forEach(function (k) { res[k] += cost[k]; });
  }

  // used：存活單位；queued：生產佇列中；cap：完工建築提供的上限
  function population(world, pid) {
    var used = 0, queued = 0, cap = 0;
    world.entities.forEach(function (e) {
      if (e.owner !== pid) return;
      if (e.kind === 'unit') used += RTS.data.units[e.type].pop;
      else if (e.kind === 'building') {
        if (e.complete) cap += RTS.data.buildings[e.type].pop;
        if (e.garrison) e.garrison.forEach(function (u) { used += RTS.data.units[u.type].pop; });
        e.queue.forEach(function (q) { if (q.type) queued += RTS.data.units[q.type].pop; });     // 研究與改建不佔人口
      }
    });
    // cap 是目前可用的人口：房屋與主堡的總和，但不超過本時代的總上限 limit
    var limit = RTS.data.POP_LIMIT[RTS.research.age(world, pid)];
    return { used: used, queued: queued, cap: Math.min(cap, limit), limit: limit };
  }

  RTS.world = {
    create: create, addNode: addNode, addBuilding: addBuilding, footprint: footprint, addUnit: addUnit, addAnimal: addAnimal,
    remove: remove, get: get, list: list, unitsOf: unitsOf, buildingsOf: buildingsOf,
    defOf: defOf, center: center, distTo: distTo, nearest: nearest,
    canAfford: canAfford, pay: pay, refund: refund, population: population
  };
})();
