// 3D 的一次性演出：釣上岸的魚（或破靴子）與水花，以及主堡倒塌的落石與塵浪。只讀取世界狀態。
// view 是 stage.js 的場景狀態（用到 scene、catches、wreck）。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var CHUNKS = 36, PUFFS = 22, DROPS = 5, GRAVITY = 9;

  // 固定亂數：同一編號每幀結果相同
  function rnd(i, k) {
    var s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
    return s - Math.floor(s);
  }

  // 過場開始 t 秒時第 i 塊落石的位置（相對主堡中心，單位為格）；還沒掉下來回傳 null。
  // 由屋頂高度往外拋，落地彈一次後留在原地成為瓦礫堆。
  function chunk(i, t, size) {
    var age = t - (0.4 + rnd(i, 21) * 1.5);
    if (age < 0) return null;
    var h0 = 0.8 + rnd(i, 22) * 1.8, fall = Math.sqrt(2 * h0 / GRAVITY), bounce = 0.3 * GRAVITY * fall;
    var after = age - fall, settle = fall + 2 * bounce / GRAVITY;
    var y = after < 0 ? h0 - GRAVITY * age * age / 2 : Math.max(0, bounce * after - GRAVITY * after * after / 2);
    var moving = Math.min(age, settle), angle = rnd(i, 23) * Math.PI * 2;
    var reach = size * (0.15 + rnd(i, 24) * 0.3) + rnd(i, 25) * 0.6 * moving;
    return {
      x: Math.cos(angle) * reach, y: y, z: Math.sin(angle) * reach,
      spin: rnd(i, 28) * 6 + moving * (rnd(i, 29) - 0.5) * 14
    };
  }

  function fishModel(kind) {
    var S = RTS.shapes, g = new THREE.Group();
    if (kind === 'boot') {
      S.box(g, 0.16, 0.3, 0.16, 0x6f4b2f, -0.04, -0.12, 0);
      S.box(g, 0.3, 0.12, 0.17, 0x6f4b2f, 0.03, -0.18, 0);
      return g;
    }
    var look = RTS.fishingView.FISH[kind], color = parseInt(look.body.slice(1), 16), r = look.size * 1.2;
    S.ball(g, r, color, 0, 0, 0).scale.set(1.25, 0.7, 0.45);
    var tail = S.cylinder(g, 0, r * 0.6, r * 0.85, color, 0, 0, 0, 4);
    tail.rotation.z = -Math.PI / 2;
    tail.position.set(-r * 1.55, 0, 0);
    tail.scale.z = 0.3;
    [-1, 1].forEach(function (side) { S.ball(g, r * 0.11, 0x1c1a17, r * 0.85, r * 0.14, side * r * 0.36); });
    g.userData.tail = tail;
    return g;
  }

  function catchModel(fx) {
    var g = new THREE.Group(), body = fishModel(fx.fish), drops = [];
    g.add(body);
    for (var i = 0; i < DROPS; i++) drops.push(RTS.shapes.ball(g, 0.05, 0xe1f4ff, 0, 0, 0));
    g.userData = { body: body, drops: drops };
    return g;
  }

  function poseCatch(g, fx) {
    var t = fx.age / fx.life, fly = Math.min(1, t / 0.55), body = g.userData.body;
    var dx = fx.x2 - fx.x1, dz = fx.y2 - fx.y1;
    body.visible = fly < 1;
    body.position.set(fx.x1 + dx * fly, Math.sin(fly * Math.PI) * 1.1 + 0.4 * fly, fx.y1 + dz * fly);
    // 頭朝村民、在空中翻滾
    body.rotation.set(0, -Math.atan2(dz, dx), fly * Math.PI * (fx.fish === 'boot' ? 4 : 2), 'YZX');
    if (body.children[0] && body.children[0].userData.tail) {
      body.children[0].userData.tail.rotation.y = Math.sin(fx.age * 30) * 0.5;
    }
    var s = t / 0.35;
    g.userData.drops.forEach(function (d, i) {
      var k = i - (DROPS - 1) / 2;
      d.visible = s < 1;
      d.position.set(fx.x1 + k * 0.18 * s, (0.5 - Math.abs(k) * 0.1) * Math.sin(s * Math.PI), fx.y1 - k * 0.12 * s);
    });
  }

  function catches(view, app) {
    var world = app.world, seen = new Set();
    world.effects.forEach(function (fx) {
      if (fx.type !== 'catch') return;
      if (RTS.fog.tile(world, app.human, Math.floor(fx.x2), Math.floor(fx.y2)) !== RTS.fog.VISIBLE) return;
      var g = view.catches.get(fx);
      if (!g) {
        g = catchModel(fx);
        view.scene.add(g);
        view.catches.set(fx, g);
      }
      poseCatch(g, fx);
      seen.add(fx);
    });
    view.catches.forEach(function (g, fx) {
      if (seen.has(fx)) return;
      view.scene.remove(g);
      view.catches.delete(fx);
    });
  }

  function wreckModel(ruin) {
    var S = RTS.shapes, group = new THREE.Group(), chunks = [], puffs = [];
    var roof = parseInt(RTS.data.players[ruin.owner].color.slice(1), 16);
    var geometry = new THREE.IcosahedronGeometry(1, 1);
    for (var i = 0; i < CHUNKS; i++) {
      var w = 0.16 + rnd(i, 26) * 0.2;
      var box = S.box(group, w, w * (0.5 + rnd(i, 27) * 0.5), w * 0.8, i % 3 === 0 ? roof : i % 2 ? 0x9a958a : 0x5b4a38);
      chunks.push(box);
    }
    for (var k = 0; k < PUFFS; k++) {
      // 每團塵土各自淡出，材質不能共用
      var puff = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ color: 0xc8b99b, transparent: true, depthWrite: false }));
      group.add(puff);
      puffs.push(puff);
    }
    group.userData = { chunks: chunks, puffs: puffs, geometry: geometry };
    return group;
  }

  function dropWreck(view) {
    if (!view.wreck) return;
    view.scene.remove(view.wreck.group);
    view.wreck.group.userData.puffs.forEach(function (p) { p.material.dispose(); });
    view.wreck.group.userData.geometry.dispose();
    view.wreck = null;
  }

  function poseWreck(group, t, size) {
    group.userData.chunks.forEach(function (m, i) {
      var at = chunk(i, t, size);
      m.visible = !!at;
      if (!at) return;
      m.position.set(at.x, at.y + 0.08, at.z);
      m.rotation.set(at.spin, at.spin * 0.7, at.spin * 0.4);
    });
    group.userData.puffs.forEach(function (p, i) {
      var age = (t - (0.5 + rnd(i, 31) * 1.6)) / 1.2;
      p.visible = age > 0 && age < 1;
      if (!p.visible) return;
      var angle = rnd(i, 32) * Math.PI * 2, reach = size * (0.3 + 0.55 * age);
      p.position.set(Math.cos(angle) * reach, 0.2 + age * (0.4 + rnd(i, 33)), Math.sin(angle) * reach);
      p.scale.setScalar(0.25 + 0.5 * age);
      p.material.opacity = 0.55 * (1 - age);
    });
  }

  // 過場播完後瓦礫堆留在原地，直到換一局
  function wreck(view, app) {
    var f = app.finale;
    if (!f) return;
    if (!view.wreck || view.wreck.finale !== f) {
      dropWreck(view);
      view.wreck = { finale: f, group: wreckModel(f.ruin) };
      view.wreck.group.position.set(f.center.x, 0, f.center.y);
      view.scene.add(view.wreck.group);
    }
    poseWreck(view.wreck.group, f.t, f.ruin.w);
  }

  function reset(view) {
    view.catches.forEach(function (g) { view.scene.remove(g); });
    view.catches.clear();
    dropWreck(view);
  }

  function update(view, app) {
    catches(view, app);
    wreck(view, app);
  }

  RTS.effects3d = { update: update, reset: reset, chunk: chunk };
})();
