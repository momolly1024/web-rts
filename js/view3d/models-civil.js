// 民生建築的模型：城鎮中心、房屋、農田、磨坊、伐木營、採礦營、市場、畜欄、神殿。
// 每個函式在群組 g 上組零件，s 是 kit3d.palette 的材質與風格；原點在占地中心，正門朝 +z。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  function townCenter(g, s, look) {
    var K = RTS.kit3d, age = look.age, keep = age >= 2 ? 1.55 : 1.05;
    K.box(g, 2.9, 0.08, 2.9, s.ground, 0, 0, 0);
    K.hall(g, s, 1.7, 1.15, keep, -0.15, -0.3, s.rise * 1.25);
    if (s.tiers) K.hip(g, s, 1.7, 1.15, 0.22, -0.15, 0.12 + keep * 0.55, -0.3);
    K.turret(g, s, 0.95, -0.65, 0.3, age >= 2 ? 2.35 : 1.8);
    if (age > 0) {
      K.turret(g, s, -1.1, 0.85, 0.22, 1.05);
      K.turret(g, s, 1.1, 0.85, 0.22, 1.05);
    }
    K.hall(g, s, 0.7, 0.6, 0.5, 0.55, 0.45, s.rise * 0.7);
    K.flag(g, s, -0.15, -0.3, 0.12 + keep + s.rise * 1.2);
    K.flag(g, s, -0.6, 1.2);
    K.barrels(g, s, -0.95, 0.35);
  }

  function house(g, s) {
    var K = RTS.kit3d;
    K.hall(g, s, 1.15, 0.85, 0.6, -0.05, -0.05);
    K.box(g, 0.17, 0.6, 0.17, s.base, 0.25, 0.77, -0.28);
    K.barrels(g, s, 0.68, 0.05);
    K.flag(g, s, -0.75, 0.6);
  }

  // 作物另外收在名為 crops 的群組，畫面依剩餘食物調整高度
  function farm(g, s) {
    var K = RTS.kit3d, soil = RTS.textures3d.textured('dirt'), hay = RTS.textures3d.solid(0xc9a447);
    K.box(g, 2.86, 0.03, 2.86, soil, 0, 0, 0);
    var crops = new THREE.Group();
    crops.name = 'crops';
    for (var i = 0; i < 6; i++) {
      for (var k = 0; k < 11; k++) K.cyl(crops, 0, 0.08, 0.2 + ((i * 7 + k * 3) % 5) * 0.015, hay, -1.25 + k * 0.25, 0.03, -0.5 + i * 0.36, 5);
    }
    g.add(crops);
    K.hall(g, s, 0.65, 0.5, 0.34, -0.85, -1.05, s.rise * 0.6);
    K.box(g, 0.05, 0.65, 0.05, s.post, 0.9, 0, -1.05);
    K.box(g, 0.5, 0.05, 0.05, s.post, 0.9, 0.44, -1.05);
    K.cyl(g, 0, 0.17, 0.15, hay, 0.9, 0.63, -1.05, 8);
    K.flag(g, s, 1.25, -1.25);
  }

  function mill(g, s) {
    var K = RTS.kit3d, h = 1.35, sides = s.tiers ? 8 : s.sides;
    K.cyl(g, 0.42, 0.55, h, s.tiers ? s.wall : s.stone, 0, 0, 0, sides);
    K.cyl(g, 0, 0.6, s.tiers ? 0.45 : 0.65, s.roof, 0, h, 0, sides);
    K.door(g, s, 0, 0, 0.55, 0.22, 0.38);
    var sails = new THREE.Group(), cloth = RTS.textures3d.solid(0xd9cfb4);
    sails.position.set(0.05, 1.15, 0.6);
    sails.rotation.z = 0.5;
    g.add(sails);
    for (var i = 0; i < 4; i++) {
      var arm = new THREE.Group();
      arm.rotation.z = i * Math.PI / 2;
      sails.add(arm);
      K.box(arm, 0.05, 0.85, 0.04, s.post, 0, 0, 0);
      K.box(arm, 0.24, 0.58, 0.02, cloth, 0.13, 0.24, -0.01);
    }
    K.box(sails, 0.13, 0.13, 0.1, s.team, 0, -0.065, 0.02);
    K.barrels(g, s, 0.65, 0.3);
  }

  function lumberCamp(g, s) {
    var K = RTS.kit3d;
    K.shed(g, s, 1.0, 0.75, 0.6, -0.35, -0.35, s.rise * 0.7);
    K.box(g, 0.7, 0.28, 0.4, s.plank, -0.35, 0, -0.45);
    K.logPile(g, 0.3, -0.15);
    K.logPile(g, -0.75, 0.55);
    K.cyl(g, 0.14, 0.17, 0.2, s.plank, 0.2, 0, 0.6);
    K.box(g, 0.05, 0.3, 0.05, s.plank, 0.2, 0.2, 0.6);
    K.box(g, 0.2, 0.11, 0.04, s.iron, 0.26, 0.36, 0.6);
    K.flag(g, s, 0.8, 0.6);
  }

  function miningCamp(g, s) {
    var K = RTS.kit3d, T = RTS.textures3d, rock = T.solid(0x77746c), ore = T.solid(0xc9a23c);
    [[-0.38, -0.45, 0.52], [0.15, -0.52, 0.42], [-0.66, -0.05, 0.3]].forEach(function (p) {
      K.add(g, new THREE.DodecahedronGeometry(p[2]), rock, p[0], p[2] * 0.6, p[1]);
    });
    [-0.6, -0.15].forEach(function (x) { K.box(g, 0.09, 0.55, 0.12, s.post, x, 0, 0.14); });
    K.box(g, 0.62, 0.1, 0.14, s.post, -0.375, 0.53, 0.14);
    K.box(g, 0.38, 0.5, 0.05, T.solid(0x14100c), -0.375, 0, 0.1);
    K.hall(g, s, 0.55, 0.5, 0.38, 0.55, 0, s.rise * 0.6);
    K.box(g, 0.36, 0.2, 0.26, s.plank, -0.1, 0.1, 0.65);
    [-0.2, 0, 0.1].forEach(function (x, i) { K.add(g, new THREE.OctahedronGeometry(0.08), ore, x, 0.34, 0.62 + i * 0.04); });
    var wheel = new THREE.CylinderGeometry(0.08, 0.08, 0.32, 10);
    [-0.23, 0.03].forEach(function (x) { K.add(g, wheel, s.iron, x, 0.08, 0.65).rotation.x = Math.PI / 2; });
    K.flag(g, s, 0.75, 0.55);
  }

  function market(g, s) {
    var K = RTS.kit3d, T = RTS.textures3d, cream = T.solid(0xe8dcc0);
    K.hall(g, s, 1.25, 0.8, 0.65, -0.3, -0.75, s.rise * 0.75);
    [[-0.75, 0.45, s.team], [0.65, 0.65, T.solid(0xa8742c)]].forEach(function (p) {
      var x = p[0], z = p[1];
      [-0.42, 0.42].forEach(function (dx) {
        K.box(g, 0.06, 0.62, 0.06, s.post, x + dx, 0, z - 0.28);
        K.box(g, 0.06, 0.46, 0.06, s.post, x + dx, 0, z + 0.28);
      });
      for (var i = 0; i < 6; i++) {
        var a = x - 0.5 + i / 6, b = a + 1 / 6;
        K.face(g, [[a, 0.48, z + 0.4], [b, 0.48, z + 0.4], [b, 0.76, z - 0.36], [a, 0.76, z - 0.36]], i % 2 ? cream : p[2]);
      }
      K.box(g, 0.82, 0.26, 0.34, s.plank, x, 0, z);
      [0xb8482c, 0xd9a43a, 0x6f8f3a].forEach(function (c, i) {
        K.add(g, new THREE.IcosahedronGeometry(0.09, 1), T.solid(c), x - 0.24 + i * 0.24, 0.33, z + 0.05);
      });
    });
    K.box(g, 0.28, 0.28, 0.28, s.plank, 0.9, 0, -0.5);
    K.box(g, 0.22, 0.22, 0.22, s.plank, 0.87, 0.28, -0.52);
    K.barrels(g, s, -1.2, -0.2);
    K.flag(g, s, 1.2, -1.0);
  }

  function pen(g, s) {
    var K = RTS.kit3d, hay = RTS.textures3d.solid(0xc9a447);
    K.box(g, 2.86, 0.02, 2.86, s.ground, 0, 0, 0);
    K.fence(g, s, 2.8);
    K.shed(g, s, 0.95, 0.65, 0.42, -0.75, -0.85, s.rise * 0.45);
    K.box(g, 0.65, 0.12, 0.2, s.plank, 0.75, 0, 0.35);
    K.box(g, 0.57, 0.05, 0.13, hay, 0.75, 0.1, 0.35);
    K.flag(g, s, -1.38, 1.38);
  }

  function temple(g, s) {
    var K = RTS.kit3d, gold = RTS.textures3d.solid(0xc9a23c);
    if (s.tiers) {
      K.box(g, 2.2, 0.18, 2.2, s.base, 0, 0, 0);
      var y = 0.18;
      [[1.55, 0.65], [1.12, 0.52], [0.74, 0.44]].forEach(function (p) {
        K.box(g, p[0], p[1], p[0], s.wall, 0, y, 0);
        [-1, 1].forEach(function (a) {
          [-1, 1].forEach(function (b) { K.box(g, 0.07, p[1], 0.07, s.frame, a * p[0] / 2, y, b * p[0] / 2); });
        });
        K.hip(g, s, p[0] * 1.02, p[0] * 1.02, 0.28, 0, y + p[1], 0);
        y += p[1] + 0.2;
      });
      K.cyl(g, 0.02, 0.07, 0.55, gold, 0, y, 0, 8);
      K.door(g, s, 0, 0.18, 0.8, 0.34, 0.45);
    } else {
      K.hall(g, s, 1.65, 1.1, 1.0, 0.3, 0, s.rise * 1.1);
      K.box(g, 0.75, 2.05, 0.75, s.stone, -0.85, 0, 0.05);
      K.cyl(g, 0, 0.64, 1.15, s.roof, -0.85, 2.05, 0.05, 4).rotation.y = Math.PI / 4;
      K.box(g, 0.28, 0.36, 0.05, s.glass, -0.85, 1.45, 0.45);
      K.door(g, s, -0.85, 0, 0.47, 0.3, 0.55);
      K.box(g, 0.04, 0.36, 0.04, gold, -0.85, 3.15, 0.05);
      K.box(g, 0.2, 0.04, 0.04, gold, -0.85, 3.36, 0.05);
    }
    K.flag(g, s, 1.25, 1.1);
  }

  RTS.modelsCivil = {
    townCenter: townCenter, house: house, farm: farm, mill: mill, lumberCamp: lumberCamp,
    miningCamp: miningCamp, market: market, pen: pen, temple: temple
  };
})();
