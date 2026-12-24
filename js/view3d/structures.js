// 城牆、城門、天然物件與攻城器械：用幾何圖形拼成（石頭與樹用素材）。原點在地面中心。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var WOOD = 0x8a5f36, WOOD_DARK = 0x5f4126, IRON = 0x50545b, STONE = 0x9aa0a6;

  function merlons(group, stone, length, y, alongX) {
    var S = RTS.shapes, n = Math.max(1, Math.round(length / 0.34));
    for (var i = 0; i < n; i++) {
      var at = -length / 2 + (i + 0.5) * length / n;
      S.box(group, 0.17, 0.14, 0.17, stone, alongX ? at : 0, y, alongX ? 0 : at);
    }
  }

  // links：四個方向是否接著牆或城門 { e, w, s, n }
  function wall(look, links) {
    var S = RTS.shapes, g = new THREE.Group(), stone = RTS.buildings3d.stoneColor(look.civ);
    var team = parseInt(RTS.data.players[look.owner].color.slice(1), 16);
    S.box(g, 0.56, 0.78, 0.56, stone);
    S.box(g, 0.64, 0.08, 0.64, stone, 0, 0.78);
    S.box(g, 0.18, 0.16, 0.18, stone, 0, 0.86);
    S.box(g, 0.2, 0.05, 0.2, team, 0, 1.02);
    [['e', 1, 0], ['w', -1, 0], ['s', 0, 1], ['n', 0, -1]].forEach(function (d) {
      if (!links[d[0]]) return;
      var arm = new THREE.Group(), alongX = d[2] === 0;
      S.box(arm, alongX ? 0.52 : 0.34, 0.6, alongX ? 0.34 : 0.52, stone);
      merlons(arm, stone, 0.5, 0.6, alongX);
      arm.position.set(d[1] * 0.26, 0, d[2] * 0.26);
      g.add(arm);
    });
    return g;
  }

  // 4 格長的城門：兩端石塔、中間拱樑與木門。先沿 x 組好，直向時轉 90 度
  function gate(look, w, h) {
    var S = RTS.shapes, g = new THREE.Group(), stone = RTS.buildings3d.stoneColor(look.civ);
    var team = parseInt(RTS.data.players[look.owner].color.slice(1), 16);
    var length = Math.max(w, h), end = length / 2 - 0.45;
    [-1, 1].forEach(function (side) {
      S.box(g, 0.82, 1.15, 0.82, stone, side * end);
      S.box(g, 0.92, 0.1, 0.92, stone, side * end, 1.15);
      S.cylinder(g, 0, 0.6, 0.5, team, side * end, 1.25, 0, 4).rotation.y = Math.PI / 4;
    });
    S.box(g, length - 1.6, 0.28, 0.5, stone, 0, 0.85);
    merlons(g, stone, length - 1.7, 1.13, true);
    // 兩扇敞開的木門，自己人走得過去
    [-1, 1].forEach(function (side) {
      var door = S.box(g, 0.08, 0.8, 0.55, WOOD, side * (end - 0.48), 0, 0.3);
      door.rotation.y = side * 0.25;
    });
    S.box(g, length - 1.6, 0.02, 0.6, 0xb59a6b);
    if (h > w) g.rotation.y = Math.PI / 2;
    var holder = new THREE.Group();
    holder.add(g);
    return holder;
  }

  function scenic(name, width, height, turn) {
    var object = RTS.shapes.fit(name, RTS.assets3d.prop(name), width, height);
    object.rotation.y = turn;
    return object;
  }

  // 天然物件；seed 決定外觀變化
  function node(type, seed) {
    var S = RTS.shapes, g = new THREE.Group(), turn = (seed * 2.4) % (Math.PI * 2);
    if (type === 'tree') {
      var tall = 1.15 + (seed % 3) * 0.1;
      g.add(scenic(seed % 2 ? 'tree_single_A' : 'tree_single_B', 0.95, tall, turn));
    } else if (type === 'rock') {
      g.add(scenic(seed % 2 ? 'rock_single_A' : 'rock_single_C', 0.92, 0.55, turn));
    } else if (type === 'gold') {
      g.add(scenic('rock_single_E', 0.9, 0.45, turn));
      [[-0.18, 0.34, 0.1, 0.15], [0.16, 0.36, -0.08, 0.18], [0.05, 0.26, 0.24, 0.12], [-0.05, 0.42, -0.18, 0.11]].forEach(function (p) {
        S.gem(g, p[3], 0xf7c531, p[0], p[1], p[2]).rotation.y = turn + p[0] * 5;
      });
    } else if (type === 'berry') {
      [[-0.18, 0.2, 0.05, 0.24], [0.18, 0.2, 0.08, 0.22], [0, 0.32, -0.08, 0.27]].forEach(function (p) {
        S.ball(g, p[3], 0x4f8a42, p[0], p[1], p[2]);
      });
      [[-0.3, 0.3, 0.2], [0.05, 0.58, 0], [0.3, 0.3, 0.2], [0, 0.36, 0.2], [0.18, 0.46, 0.05], [-0.16, 0.45, 0.1]].forEach(function (p) {
        S.ball(g, 0.06, 0xc22a5e, p[0], p[1], p[2]);
      });
    } else {
      // 獸肉：倒下的肉塊與骨頭
      S.ball(g, 0.22, 0xa8483c, -0.05, 0.1, 0).scale.set(1.3, 0.55, 0.9);
      S.box(g, 0.36, 0.05, 0.05, 0xf1ead8, 0.14, 0.08, 0.1).rotation.y = 0.5;
      S.ball(g, 0.05, 0xf1ead8, 0.3, 0.11, 0.02);
    }
    return g;
  }

  function wheel(group, x, z, r) {
    var w = RTS.shapes.cylinder(group, r, r, 0.08, WOOD_DARK, 0, 0, 0, 10);
    w.rotation.x = Math.PI / 2;
    w.position.set(x, r, z);
    var hub = RTS.shapes.cylinder(group, r * 0.25, r * 0.25, 0.11, IRON, 0, 0, 0, 6);
    hub.rotation.x = Math.PI / 2;
    hub.position.set(x, r, z);
  }

  // 攻城器械的車頭朝 +z。回傳的 update(u, t) 由 actors.js 每幀呼叫
  function ram(team) {
    var S = RTS.shapes, g = new THREE.Group(), body = new THREE.Group();
    [-0.34, 0.34].forEach(function (x) {
      [-0.3, 0.3].forEach(function (z) {
        var axle = new THREE.Group();
        wheel(axle, 0, 0, 0.15);
        axle.rotation.y = Math.PI / 2;
        axle.position.set(x, 0, z);
        g.add(axle);
      });
      [-0.36, 0.36].forEach(function (z) { S.box(body, 0.07, 0.42, 0.07, WOOD_DARK, x * 0.85, 0.18, z); });
      var roof = S.box(body, 0.46, 0.06, 0.92, team, x * 0.58, 0.62);
      roof.rotation.z = -Math.sign(x) * 0.55;
    });
    S.box(body, 0.66, 0.08, 0.84, WOOD, 0, 0.18);
    var log = new THREE.Group();
    S.cylinder(log, 0.11, 0.11, 0.95, WOOD, 0, -0.47, 0, 8);
    S.cylinder(log, 0.13, 0.13, 0.14, IRON, 0, 0.42, 0, 8);
    log.rotation.x = Math.PI / 2;
    log.position.set(0, 0.42, 0.1);
    body.add(log);
    g.add(body);
    g.userData.update = function (u) {
      log.position.z = 0.1 + (u.swing > 0 ? Math.sin(u.swing / 0.6 * Math.PI) * 0.28 : 0);
    };
    return g;
  }

  function catapult(team) {
    var S = RTS.shapes, g = new THREE.Group(), legs = [];
    [-0.3, 0.3].forEach(function (x) {
      S.box(g, 0.1, 0.1, 1.0, WOOD, x, 0.18);
      [-0.36, 0.36].forEach(function (z) {
        var axle = new THREE.Group();
        wheel(axle, 0, 0, 0.16);
        axle.rotation.y = Math.PI / 2;
        axle.position.set(x * 1.3, 0, z);
        g.add(axle);
      });
      [-1, 1].forEach(function (s) {
        var strut = S.box(g, 0.07, 0.68, 0.07, WOOD_DARK, x * 0.8, 0.22, s * 0.16);
        strut.rotation.x = -s * 0.42;
      });
      var leg = S.box(g, 0.06, 0.3, 0.06, WOOD_DARK, x * 1.75, 0, 0);
      legs.push(leg);
    });
    S.box(g, 0.7, 0.08, 0.1, IRON, 0, 0.8);
    // 投臂：樞紐在 A 字架頂，長端（-z）掛投索、短端吊配重箱
    var arm = new THREE.Group();
    S.box(arm, 0.08, 0.08, 1.15, WOOD, 0, -0.04, -0.3);
    var weight = S.box(arm, 0.28, 0.24, 0.24, team, 0, -0.3, 0.3);
    var stone = S.ball(arm, 0.08, STONE, 0, 0.02, -0.9);
    arm.position.set(0, 0.86, 0);
    g.add(arm);
    g.userData.update = function (u) {
      var d = u.deploy || 0;
      var f = u.swing > 0 ? Math.min(1, u.swing / 0.6) : 0, since = 1 - f;
      var throwT = f > 0 ? (since < 0.25 ? since / 0.25 : 1 - (since - 0.25) / 0.75) : 0;
      var rest = d >= 1 ? -0.55 : -0.05;           // 正值代表長端往上
      arm.rotation.x = rest + (1.45 - rest) * throwT;
      weight.rotation.x = -arm.rotation.x;
      stone.visible = d >= 1 && !f;
      legs.forEach(function (leg) { leg.visible = d > 0.05; leg.scale.y = Math.max(0.05, d); leg.position.y = 0.15 * d; });
    };
    return g;
  }

  RTS.structures3d = { wall: wall, gate: gate, node: node, ram: ram, catapult: catapult };
})();
