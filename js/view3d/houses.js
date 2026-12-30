// 房屋的 3D 外觀：開局時代三民族共用茅草屋，升級後蒼林是原木屋、鐵岩是石屋、牧原是紅瓦屋。
// 原點在占地中心的地面，正門朝 +z。隊伍用屋脊與旗子的顏色區分。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var SCALE = 1.1;
  var DARK = 0x3f2a1a, FRAME = 0x4a3120, GLASS = 0x2a2118, WOOD = 0x6b4a2e;
  var CIV_STYLE = { greenwood: 'log', ironrock: 'stone', goldplain: 'tile' };
  // rise 屋頂高度、over 出簷、chimney 煙囪材質
  var STYLES = {
    thatch: { wall: 'daub', roof: 'straw', base: 'fieldstone', frame: true, rise: 0.7, over: 0.18, chimney: 'fieldstone' },
    log: { wall: 'timber', roof: 'shingle', base: 'fieldstone', logs: 'bark', rise: 0.55, over: 0.16, chimney: 'fieldstone' },
    stone: { wall: 'ashlar', roof: 'slate', base: 'footing', rise: 0.55, over: 0.07, chimney: 'footing' },
    tile: { wall: 'whitewash', roof: 'tile', base: 'sandstone', hip: true, rise: 0.42, over: 0.12, chimney: 'sandstone' }
  };
  var W = 1.15, D = 0.85, H = 0.6, BASE = 0.12, CX = -0.05, CZ = -0.05;

  function style(civ, age) { return (age > 0 && CIV_STYLE[civ]) || 'thatch'; }

  function add(group, geo, material, x, y, z) {
    var m = new THREE.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  }

  // 凸多邊形面；貼圖座標依實際尺寸鋪，不同大小的面紋理一樣大
  function face(group, points, material) {
    var position = [], uv = [];
    var origin = new THREE.Vector3().fromArray(points[0]);
    var u = new THREE.Vector3().fromArray(points[1]).sub(origin).normalize();
    var normal = new THREE.Vector3().fromArray(points[2]).sub(origin).cross(u).normalize();
    var v = new THREE.Vector3().crossVectors(normal, u).normalize();
    if (v.y < 0) v.negate();
    for (var i = 1; i < points.length - 1; i++) {
      [points[0], points[i], points[i + 1]].forEach(function (p) {
        var q = new THREE.Vector3().fromArray(p).sub(origin);
        position.push(p[0], p[1], p[2]);
        uv.push(q.dot(u) * 1.2, q.dot(v) * 1.2);
      });
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    return add(group, geo, material);
  }

  // 長方體，y 給的是底面高度
  function block(group, w, h, d, material, x, y, z) {
    var x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h;
    face(group, [[x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1]], material);
    face(group, [[x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0]], material);
    face(group, [[x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1]], material);
    face(group, [[x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0]], material);
    face(group, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], material);
  }

  // 雙坡屋頂，屋脊沿 x
  function gable(group, s, m, y) {
    var o = s.over, x0 = CX - W / 2 - o, x1 = CX + W / 2 + o, z0 = CZ - D / 2 - o, z1 = CZ + D / 2 + o;
    var eave = y - o * s.rise / (D / 2), top = y + s.rise;
    face(group, [[x0, eave, z1], [x1, eave, z1], [x1, top, CZ], [x0, top, CZ]], m.roof);
    face(group, [[x1, eave, z0], [x0, eave, z0], [x0, top, CZ], [x1, top, CZ]], m.roof);
    [CX - W / 2, CX + W / 2].forEach(function (x) {
      face(group, [[x, y, CZ - D / 2], [x, y, CZ + D / 2], [x, top - 0.02, CZ]], m.wall);
      if (s.frame) block(group, 0.05, s.rise * 0.85, 0.05, m.frame, x, y, CZ);
    });
    block(group, x1 - x0 + 0.04, 0.08, 0.11, m.team, CX, top - 0.04, CZ);
  }

  // 四坡屋頂
  function hip(group, s, m, y) {
    var hw = W / 2 + s.over, hd = D / 2 + s.over, r = (W - D) / 2 + 0.05, top = y + s.rise;
    var a = [CX - hw, y, CZ + hd], b = [CX + hw, y, CZ + hd], c = [CX + hw, y, CZ - hd], d = [CX - hw, y, CZ - hd];
    var left = [CX - r, top, CZ], right = [CX + r, top, CZ];
    face(group, [a, b, right, left], m.roof);
    face(group, [c, d, left, right], m.roof);
    face(group, [b, c, right], m.roof);
    face(group, [d, a, left], m.roof);
    block(group, 2 * r + 0.14, 0.09, 0.12, m.team, CX, top - 0.04, CZ);
  }

  // 原木牆：四面疊圓木，兩端突出牆角
  function logs(group, material) {
    var long = new THREE.CylinderGeometry(0.065, 0.065, W + 0.18, 7);
    var short = new THREE.CylinderGeometry(0.065, 0.065, D + 0.18, 7);
    for (var y = BASE + 0.06; y < BASE + H; y += 0.14) {
      [CZ + D / 2, CZ - D / 2].forEach(function (z) { add(group, long, material, CX, y, z).rotation.z = Math.PI / 2; });
      [CX + W / 2, CX - W / 2].forEach(function (x) { add(group, short, material, x, y + 0.05, CZ).rotation.x = Math.PI / 2; });
    }
  }

  // 露在牆外的木構架
  function framing(group, m) {
    var front = CZ + D / 2, back = CZ - D / 2, side = CX + W / 2;
    [-W / 2, -W / 6, W / 6, W / 2].forEach(function (dx) {
      block(group, 0.055, H, 0.04, m.frame, CX + dx, BASE, front);
      block(group, 0.055, H, 0.04, m.frame, CX + dx, BASE, back);
    });
    [-D / 2, 0, D / 2].forEach(function (dz) { block(group, 0.04, H, 0.055, m.frame, side, BASE, CZ + dz); });
    [BASE, BASE + H * 0.55, BASE + H - 0.05].forEach(function (y) {
      block(group, W + 0.06, 0.05, 0.04, m.frame, CX, y, front);
      block(group, 0.04, 0.05, D + 0.06, m.frame, side, y, CZ);
    });
  }

  function openings(group, m) {
    var front = CZ + D / 2 + 0.06, side = CX + W / 2 + 0.06, sill = BASE + H * 0.35;
    block(group, 0.3, 0.45, 0.04, m.trim, CX, BASE, front);
    block(group, 0.22, 0.4, 0.06, m.door, CX, BASE, front);
    [-W * 0.33, W * 0.33].forEach(function (dx) {
      block(group, 0.2, 0.22, 0.04, m.trim, CX + dx, sill, front);
      block(group, 0.14, 0.16, 0.06, m.glass, CX + dx, sill + 0.03, front);
    });
    [-D * 0.22, D * 0.22].forEach(function (dz) {
      block(group, 0.04, 0.22, 0.2, m.trim, side, sill, CZ + dz);
      block(group, 0.06, 0.16, 0.14, m.glass, side, sill + 0.03, CZ + dz);
    });
  }

  function build(name, team) {
    var s = STYLES[name], T = RTS.textures3d, group = new THREE.Group();
    var m = {
      wall: T.textured(s.wall), roof: T.textured(s.roof), base: T.textured(s.base), door: T.textured('door'),
      frame: T.solid(FRAME), trim: T.solid(DARK), glass: T.solid(GLASS), pole: T.solid(WOOD), team: T.solid(team)
    };
    block(group, W + 0.1, BASE, D + 0.1, m.base, CX, 0, CZ);
    block(group, W, H, D, m.wall, CX, BASE, CZ);
    if (s.logs) logs(group, T.textured(s.logs));
    if (s.frame) framing(group, m);
    (s.hip ? hip : gable)(group, s, m, BASE + H);
    openings(group, m);
    block(group, 0.17, 0.6, 0.17, T.textured(s.chimney), 0.25, BASE + H + 0.05, -0.28);
    // 屋旁的木桶與隊旗
    var barrel = new THREE.CylinderGeometry(0.09, 0.09, 0.2, 9);
    [0.05, 0.27].forEach(function (z) { add(group, barrel, m.door, 0.68, 0.1, z); });
    block(group, 0.035, 0.95, 0.035, m.pole, -0.72, 0, 0.6);
    block(group, 0.3, 0.2, 0.025, m.team, -0.55, 0.72, 0.6);
    group.scale.setScalar(SCALE);
    return group;
  }

  // 每種外觀只組一次，之後複製（複本共用幾何與材質，不會越蓋越佔記憶體）
  var templates = {};

  function create(look) {
    var name = style(look.civ, look.age), team = parseInt(RTS.data.players[look.owner].color.slice(1), 16);
    var key = name + ':' + look.owner;
    if (!templates[key]) templates[key] = build(name, team);
    return templates[key].clone(true);
  }

  RTS.houses3d = { style: style, create: create };
})();
