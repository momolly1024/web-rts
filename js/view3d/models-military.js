// 軍事與防禦建築的模型：兵營、靶場、馬廄、攻城工坊、鐵匠鋪、箭塔、城牆、城門、工地。
// 馬與投石器是會動或帶骨架的物件，不能併進網格，由 buildings.js 每棟另外放。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  function barracks(g, s) {
    var K = RTS.kit3d;
    K.hall(g, s, 2.2, 1.05, 0.8, 0, -0.65);
    K.hall(g, s, 0.85, 1.0, 0.62, -0.72, 0.48, s.rise * 0.8);
    var head = new THREE.ConeGeometry(0.06, 0.17, 5), steel = RTS.textures3d.solid(0x9aa0a8);
    for (var i = 0; i < 5; i++) {
      K.box(g, 0.04, 0.72, 0.04, s.post, 0.28 + i * 0.19, 0, 0.66);
      K.add(g, head, steel, 0.28 + i * 0.19, 0.8, 0.66);
    }
    K.box(g, 0.95, 0.05, 0.05, s.post, 0.66, 0.45, 0.66);
    K.flag(g, s, 1.25, 1.05);
  }

  function target(g, s, x, z) {
    var K = RTS.kit3d, T = RTS.textures3d;
    K.box(g, 0.07, 0.5, 0.07, s.plank, x, 0, z - 0.03);
    [[0.26, 0xe8dcc0], [0.17, 0xa23b2a], [0.08, 0xe8dcc0]].forEach(function (p, i) {
      var disc = new THREE.CylinderGeometry(p[0], p[0], 0.06 + i * 0.02, 14);
      K.add(g, disc, T.solid(p[1]), x, 0.6, z).rotation.x = Math.PI / 2;
    });
  }

  function archeryRange(g, s) {
    var K = RTS.kit3d;
    K.hall(g, s, 1.3, 0.9, 0.7, -0.65, -0.75, s.rise * 0.8);
    K.shed(g, s, 1.05, 0.7, 0.6, 0.75, -0.75, s.rise * 0.45);
    target(g, s, 1.0, 0.4);
    target(g, s, 0.4, 0.9);
    [0.14, 0.32].forEach(function (y) { K.box(g, 1.2, 0.05, 0.05, s.post, -0.6, y, 0.75); });
    [-1.18, -0.6, -0.02].forEach(function (x) { K.box(g, 0.08, 0.42, 0.08, s.post, x, 0, 0.75); });
    K.flag(g, s, -1.3, 1.1);
  }

  function stable(g, s) {
    var K = RTS.kit3d, T = RTS.textures3d, hay = T.solid(0xc9a447), shadow = T.solid(0x15100b);
    K.hall(g, s, 2.45, 0.95, 0.75, -0.1, -0.78, s.rise * 0.9);
    [-0.75, 0.55].forEach(function (x) {
      K.box(g, 0.55, 0.55, 0.05, shadow, x, 0.12, -0.27);
      K.box(g, 0.57, 0.22, 0.08, s.plank, x, 0.12, -0.26);
    });
    var bale = new THREE.CylinderGeometry(0.18, 0.18, 0.3, 10);
    [[1.0, 0.18, 0.45], [1.12, 0.18, 0.83], [1.05, 0.5, 0.62]].forEach(function (p) {
      K.add(g, bale, hay, p[0], p[1], p[2]).rotation.z = Math.PI / 2;
    });
    [0.14, 0.32].forEach(function (y) { K.box(g, 1.6, 0.05, 0.05, s.post, -0.55, y, 1.15); });
    [-1.33, -0.81, -0.29, 0.23].forEach(function (x) { K.box(g, 0.09, 0.44, 0.09, s.post, x, 0, 1.15); });
    K.flag(g, s, 1.3, 1.2);
  }

  function siegeWorkshop(g, s) {
    var K = RTS.kit3d;
    K.shed(g, s, 1.75, 1.15, 1.15, -0.3, -0.65, s.rise * 0.8);
    K.box(g, 1.65, 1.1, 0.09, s.wall, -0.3, 0, -1.18);
    K.box(g, 0.8, 0.3, 0.32, s.plank, -0.65, 0, -0.85);
    K.box(g, 0.3, 0.3, 0.05, s.iron, -0.65, 0.55, -1.11);
    K.logPile(g, -1.3, 0.75);
    K.barrels(g, s, 1.05, -0.4);
    K.flag(g, s, 1.25, 1.1);
  }

  function blacksmith(g, s) {
    var K = RTS.kit3d, fire = RTS.assets3d.material('forge', function () { return new THREE.MeshBasicMaterial({ color: 0xff8a2a }); });
    K.hall(g, s, 0.9, 0.8, 0.6, -0.45, -0.35, s.rise * 0.85);
    K.shed(g, s, 0.75, 0.7, 0.55, 0.45, 0.2, s.rise * 0.5);
    K.box(g, 0.34, 0.3, 0.34, s.base, 0.45, 0, 0.05);
    K.box(g, 0.2, 0.08, 0.2, fire, 0.45, 0.3, 0.05);
    K.box(g, 0.28, 1.45, 0.28, s.base, 0.35, 0, -0.45);
    K.box(g, 0.1, 0.14, 0.1, s.iron, 0.45, 0, 0.72);
    K.box(g, 0.28, 0.09, 0.13, s.iron, 0.45, 0.14, 0.72);
    K.barrels(g, s, -0.75, 0.45);
    K.flag(g, s, -0.85, 0.85);
  }

  // 遠射塔較高；重弩塔是平台架弩
  function tower(g, s, look) {
    var K = RTS.kit3d;
    if (look.variant === 'damage') {
      K.cyl(g, 0.4, 0.46, 1.8, s.stone, 0, 0, 0, s.sides === 4 ? 8 : s.sides);
      K.box(g, 1.0, 0.14, 1.0, s.plank, 0, 1.8, 0);
      [-0.44, 0.44].forEach(function (x) {
        [-0.44, 0.44].forEach(function (z) { K.box(g, 0.1, 0.24, 0.1, s.team, x, 1.94, z); });
      });
      K.box(g, 0.1, 0.18, 0.1, s.post, 0, 1.94, 0);
      K.box(g, 0.1, 0.09, 0.8, s.iron, 0, 2.12, 0.05);
      K.box(g, 0.85, 0.08, 0.09, s.plank, 0, 2.13, 0.3);
    } else {
      K.turret(g, s, 0, 0, s.tiers ? 0.36 : 0.34, look.variant === 'range' ? 2.25 : 1.75);
    }
    if (!s.tiers) K.door(g, s, 0, 0, 0.4, 0.18, 0.32);
    K.flag(g, s, 0.34, 0.36);
  }

  // links：四個方向是否接著牆或城門 { e, w, s, n }
  function wall(g, s, look) {
    var K = RTS.kit3d, links = look.links || {};
    function cap(w, d, x, z, y, alongX) {
      if (s.battlement) {
        var along = alongX ? w : d, n = Math.max(1, Math.round(along / 0.28));
        for (var i = 0; i < n; i++) {
          var at = -along / 2 + (i + 0.5) * along / n;
          K.box(g, 0.15, 0.15, 0.15, s.stone, x + (alongX ? at : 0), y, z + (alongX ? 0 : at));
        }
      } else {
        K.box(g, w + (alongX ? 0 : 0.14), 0.1, d + (alongX ? 0.14 : 0), s.roof, x, y, z);
      }
    }
    var body = s.battlement ? s.stone : s.wall;
    // 直線段是連續的矮牆；轉角、端點與丁字口才立柱
    var across = links.e && links.w && !links.n && !links.s, along = links.n && links.s && !links.e && !links.w;
    if (across || along) {
      K.box(g, across ? 0.5 : 0.14, 0.07, across ? 0.14 : 0.5, s.team, 0, 0.74, 0);
    } else {
      K.box(g, 0.5, 0.85, 0.5, s.stone, 0, 0, 0);
      K.box(g, 0.62, 0.09, 0.62, s.battlement ? s.stone : s.roof, 0, 0.85, 0);
      K.box(g, 0.22, 0.14, 0.22, s.team, 0, 0.94, 0);
    }
    [['e', 1, 0], ['w', -1, 0], ['s', 0, 1], ['n', 0, -1]].forEach(function (d) {
      if (!links[d[0]]) return;
      var alongX = d[2] === 0, w = alongX ? 0.5 : 0.32, deep = alongX ? 0.32 : 0.5, x = d[1] * 0.25, z = d[2] * 0.25;
      K.box(g, w + (alongX ? 0 : 0.06), 0.14, deep + (alongX ? 0.06 : 0), s.base, x, 0, z);
      K.box(g, w, 0.5, deep, body, x, 0.14, z);
      cap(w, deep, x, z, 0.64, alongX);
    });
  }

  // 沿 x 排開的 4 格城門：兩端的塔、中間門樓、兩扇敞開的木門
  function gate(g, s) {
    var K = RTS.kit3d;
    [-1.55, 1.55].forEach(function (x) { K.turret(g, s, x, 0, 0.36, 1.25); });
    K.box(g, 2.4, 0.28, 0.5, s.battlement || s.tiers ? s.stone : s.wall, 0, 0.84, 0);
    K.roof(g, s, 1.9, 0.42, 0.32, 0, 1.12, 0);
    [-1, 1].forEach(function (a) {
      var leaf = new THREE.Group();
      leaf.position.set(a * 1.12, 0, 0.12);
      leaf.rotation.y = a * 0.9;
      g.add(leaf);
      K.box(leaf, 0.66, 0.8, 0.07, s.door, -a * 0.33, 0, 0);
      K.box(leaf, 0.66, 0.05, 0.09, s.iron, -a * 0.33, 0.5, 0);
    });
    K.box(g, 2.4, 0.02, 0.6, s.ground, 0, 0, 0);
    K.box(g, 0.5, 0.3, 0.04, s.team, 0, 0.6, 0.27);
  }

  // look.stage 0..2 越蓋越高；w 是占地邊長
  function construction(g, s, look) {
    var K = RTS.kit3d, w = look.w * 0.8, half = w / 2, k = look.stage;
    K.box(g, w, 0.1, w, s.base, 0, 0, 0);
    var h = 0.18 + k * 0.24;
    K.box(g, w * 0.86, h, 0.1, s.wall, 0, 0.1, -half * 0.75);
    K.box(g, 0.1, h * 0.75, w * 0.6, s.wall, -half * 0.8, 0.1, 0);
    K.box(g, 0.1, h * 0.45, w * 0.6, s.wall, half * 0.8, 0.1, 0);
    var tall = 0.5 + k * 0.35;
    [-half, 0, half].forEach(function (x) {
      K.box(g, 0.05, tall, 0.05, s.post, x, 0, -half);
      K.box(g, 0.05, tall * 0.8, 0.05, s.post, x, 0, half);
    });
    K.box(g, w + 0.05, 0.04, 0.05, s.post, 0, tall * 0.55, -half);
    K.box(g, w + 0.05, 0.04, 0.2, s.plank, 0, tall - 0.08, -half + 0.08);
    K.box(g, w + 0.05, 0.04, 0.05, s.post, 0, tall * 0.5, half);
    if (look.w > 1) K.logPile(g, half * 0.2, half * 0.7);
    K.flag(g, s, -half, half);
  }

  RTS.modelsMilitary = {
    barracks: barracks, archeryRange: archeryRange, stable: stable, siegeWorkshop: siegeWorkshop, blacksmith: blacksmith,
    tower: tower, wall: wall, gate: gate, construction: construction
  };
})();
