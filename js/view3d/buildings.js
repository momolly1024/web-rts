// 建築的 3D 外觀。group 的原點在占地中心的地面；正門朝 +z（朝向 0），再依 dir 旋轉。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var TEAM = ['blue', 'red'];
  // 民族風格：整體染色加上小裝飾
  var CIV_TINT = { greenwood: 0xd6f2c8, ironrock: 0xc3c9d4, goldplain: 0xffe7b0 };
  var CIV_STONE = { greenwood: 0x8d8a6f, ironrock: 0x7a7f88, goldplain: 0xbfa77a };
  var STONE = 0x9a958a, WOOD = 0x7a5334, DIRT = 0x8a6a45, IRON = 0x44474d;

  // [模型名稱, 佔地比例, 最高高度]
  var SIMPLE = {
    blacksmith: ['blacksmith', 0.95, 1.4],
    barracks: ['barracks', 0.97, 1.8],
    lumberCamp: ['lumbermill', 0.97, 1.3],
    miningCamp: ['mine', 0.97, 1.35],
    mill: ['windmill', 0.95, 1.95],
    market: ['market', 0.97, 1.4],
    archeryRange: ['archeryrange', 0.97, 1.55],
    temple: ['church', 0.95, 2.9],
    stable: ['tavern', 0.75, 1.7],
    siegeWorkshop: ['tower_catapult', 0.72, 1.55]
  };

  function hex(css) { return parseInt(css.slice(1), 16); }

  // 放一個模型進 group：name 不含前後綴時自動加上隊色
  function place(group, name, look, width, height, x, z, turn) {
    var full = RTS.assets3d.store.models[name] ? name : 'building_' + name + '_' + TEAM[look.owner];
    var isTeam = full.indexOf('building_') === 0;
    var object = RTS.shapes.fit(full, RTS.assets3d.prop(full, isTeam ? look.tint : 0xffffff), width, height);
    object.position.set(x || 0, 0, z || 0);
    object.rotation.y = turn || 0;
    group.add(object);
    return object;
  }

  // 木柵欄：四邊立柱加兩道橫桿圍成一圈，正面（+z）中間留入口
  function fences(group, size) {
    var S = RTS.shapes, half = size / 2 - 0.1, n = Math.round(half * 2 / 0.55), step = half * 2 / n;
    var door = Math.floor(n / 2);                    // 入口是正面的哪一段
    function post(x, z) {
      S.box(group, 0.09, 0.36, 0.09, WOOD, x, 0, z);
      S.box(group, 0.11, 0.04, 0.11, DIRT, x, 0.36, z);
    }
    function rails(x, z, alongX) {
      [0.12, 0.25].forEach(function (y) {
        S.box(group, alongX ? step : 0.045, 0.055, alongX ? 0.045 : step, DIRT, x, y, z);
      });
    }
    for (var i = 0; i < n; i++) {
      var at = -half + step * i, mid = at + step / 2;
      post(at, -half);
      post(half, at);
      post(-at, half);
      post(-half, -at);
      rails(mid, -half, true);
      rails(half, mid, false);
      rails(-half, mid, false);
      if (i !== door) rails(mid, half, true);
    }
  }

  function flag(group, look, x, z, height) {
    var name = 'flag_' + TEAM[look.owner];
    place(group, name, look, 0.5, height, x, z);
  }

  function townCenter(group, look, w) {
    var age = look.age;
    var stone = CIV_STONE[look.civ] || STONE;
    if (age === 0) {
      place(group, 'home_B', look, w * 0.7, 2.0, -0.25, -0.35);
      place(group, 'tower_base', look, w * 0.34, 1.9, w * 0.3, -w * 0.22);
      place(group, 'tent', look, w * 0.28, 0.8, -w * 0.3, w * 0.28);
    } else if (age === 1) {
      place(group, 'castle', look, w * 0.88, 2.6, 0, -0.15);
    } else {
      RTS.shapes.box(group, w * 0.98, 0.1, w * 0.98, stone);
      place(group, 'castle', look, w * 0.82, 3.6, 0, -0.1);
      place(group, 'tower_A', look, w * 0.22, 2.6, -w * 0.38, w * 0.3);
      place(group, 'tower_A', look, w * 0.22, 2.6, w * 0.38, w * 0.3);
    }
    flag(group, look, -w * 0.12, w * 0.42, 0.9);
    place(group, 'barrel', look, 0.3, 0.4, w * 0.22, w * 0.4);
  }

  function extras(group, type, look, w) {
    var h = w / 2;
    if (type === 'stable') {
      fences(group, w);
      var horse = RTS.actors.animal('horse', 0.85);
      horse.position.set(h * 0.35, 0, h * 0.4);
      horse.rotation.y = -0.8;
      group.add(horse);
      place(group, 'sack', look, 0.35, 0.35, -h * 0.55, h * 0.55);
    } else if (type === 'siegeWorkshop') {
      place(group, 'wheelbarrow', look, 0.6, 0.5, h * 0.55, h * 0.55);
      place(group, 'resource_lumber', look, 0.6, 0.45, -h * 0.55, h * 0.55);
      place(group, 'projectile_catapult', look, 0.3, 0.3, 0.1, h * 0.72);
    } else if (type === 'lumberCamp') {
      place(group, 'resource_lumber', look, 0.55, 0.4, h * 0.55, h * 0.6);
    } else if (type === 'miningCamp') {
      place(group, 'resource_stone', look, 0.5, 0.4, h * 0.6, h * 0.6);
    } else if (type === 'blacksmith') {
      RTS.shapes.box(group, 0.28, 0.16, 0.18, IRON, h * 0.55, 0, h * 0.7);
    } else if (type === 'barracks') {
      place(group, 'weaponrack', look, 0.6, 0.55, h * 0.6, h * 0.72);
    } else if (type === 'archeryRange') {
      place(group, 'target', look, 0.45, 0.6, h * 0.65, h * 0.65);
    } else if (type === 'market') {
      place(group, 'crate_A_big', look, 0.4, 0.4, -h * 0.65, h * 0.65);
    }
  }

  // 民族特徵：蒼林在角落種小松、鐵岩堆石塊、牧原放草垛
  function civMark(group, civ, w) {
    var x = -w / 2 + 0.14, z = w / 2 - 0.14;
    if (civ === 'greenwood') {
      RTS.shapes.cylinder(group, 0, 0.16, 0.45, 0x2f6b3a, x, 0.05, z, 6);
      RTS.shapes.cylinder(group, 0.03, 0.03, 0.08, WOOD, x, 0, z, 5);
    } else if (civ === 'ironrock') {
      RTS.shapes.box(group, 0.22, 0.2, 0.2, 0x6d727a, x, 0, z);
      RTS.shapes.box(group, 0.14, 0.13, 0.14, 0x8b9098, x + 0.05, 0.2, z);
    } else if (civ === 'goldplain') {
      RTS.shapes.cylinder(group, 0.1, 0.19, 0.18, 0xd9b23f, x, 0, z, 9);
      RTS.shapes.cylinder(group, 0, 0.11, 0.14, 0xe8c757, x, 0.18, z, 9);
    }
  }

  function farm(group, look, w) {
    RTS.shapes.box(group, w * 0.96, 0.03, w * 0.96, DIRT);
    var crops = new THREE.Group(), n = 5, step = (w * 0.84) / n;
    for (var i = 0; i < n; i++) {
      var z = -w * 0.42 + step * (i + 0.5);
      RTS.shapes.box(group, w * 0.84, 0.05, step * 0.45, 0x6f5232, 0, 0.02, z);
      for (var k = 0; k < 7; k++) {
        RTS.shapes.cylinder(crops, 0, 0.07, 0.2, (i + k) % 2 ? 0xd9c04a : 0xc4b23c, -w * 0.38 + k * w * 0.127, 0.05, z, 5);
      }
    }
    group.add(crops);
    group.userData.crops = crops;       // 依剩餘食物調整高度
  }

  function tower(group, look, w) {
    // 遠射塔較高、重弩塔較粗並在頂部架弩
    if (look.variant === 'range') place(group, 'tower_B', look, w * 0.9, 2.85);
    else place(group, 'tower_A', look, w * (look.variant ? 1 : 0.9), 2.45);
    if (look.variant === 'damage') {
      RTS.shapes.box(group, 0.7, 0.08, 0.1, WOOD, 0, 2.3);
      RTS.shapes.box(group, 0.08, 0.08, 0.7, IRON, 0, 2.34);
    }
  }

  function construction(group, look, w) {
    var stage = look.stage === 0 ? 'building_stage_A' : look.stage === 1 ? 'building_stage_B' : 'building_stage_C';
    var height = 0.35 + look.stage * 0.35;
    place(group, stage, look, w * 0.92, height);
    place(group, 'building_scaffolding', look, w * 0.9, 0.5 + look.stage * 0.4);
  }

  // 城門是 1×4 的長條：工地逐格各畫一份，才看得出占哪幾格
  function gateSite(group, look, w, h) {
    var n = Math.max(w, h), alongX = w >= h;
    for (var i = 0; i < n; i++) {
      var part = new THREE.Group(), at = i - (n - 1) / 2;
      construction(part, look, 1);
      part.position.set(alongX ? at : 0, 0, alongX ? 0 : at);
      group.add(part);
    }
  }

  // look：{ owner, civ, age, dir, h（占地深度）, stage（工地階段，完工為 -1）, variant（箭塔改建） }
  function create(type, w, look) {
    look.tint = CIV_TINT[look.civ] || 0xffffff;
    var group = new THREE.Group(), body = new THREE.Group();
    var site = look.stage >= 0 && type === 'gate';
    if (site) {
      gateSite(body, look, w, look.h);
    } else if (look.stage >= 0) {
      construction(body, look, w);
    } else if (type === 'townCenter') {
      townCenter(body, look, w);
    } else if (type === 'farm') {
      farm(body, look, w);
      group.userData.crops = body.userData.crops;
    } else if (type === 'pen') {
      fences(body, w);
      flag(body, look, -w / 2 + 0.15, -w / 2 + 0.15, 0.7);
    } else if (type === 'tower') {
      tower(body, look, w);
    } else if (type === 'house') {
      body.add(RTS.houses3d.create(look));
    } else if (SIMPLE[type]) {
      var s = SIMPLE[type];
      place(body, s[0], look, w * s[1], s[2], type === 'stable' ? -w * 0.1 : 0, type === 'stable' || type === 'siegeWorkshop' ? -w * 0.12 : 0);
      extras(body, type, look, w);
    } else {
      RTS.shapes.box(body, w * 0.8, 0.8, w * 0.8, hex(RTS.data.players[look.owner].color));
    }
    if (look.stage < 0 && type !== 'farm' && type !== 'pen' && type !== 'tower' && type !== 'house') civMark(body, look.civ, w);
    body.rotation.y = site ? 0 : (look.dir || 0) * Math.PI / 2;     // 城門工地已照占地排好
    group.add(body);
    return group;
  }

  RTS.buildings3d = { create: create, stoneColor: function (civ) { return CIV_STONE[civ] || STONE; } };
})();
