// 建築模型的共用零件：風格、屋身、屋頂、塔、柵欄，以及把零件併成少量網格的 bake。
// 開局時代三民族共用茅草屋；升級後鐵岩是石造、牧原是紅瓦、蒼林是黑瓦飛簷的東方木構。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var CIV_STYLE = { greenwood: 'east', ironrock: 'stone', goldplain: 'tile' };
  // rise 屋頂高度、over 出簷、flare 簷角上翹、cone 塔頂外擴、sides 塔身邊數
  var STYLES = {
    thatch: { wall: 'daub', roof: 'straw', base: 'fieldstone', stone: 'fieldstone', ground: 'dirt', frame: 0x4a3120, ridge: 0x6d5630, rise: 0.55, over: 0.05, sides: 10, cone: 1.18 },
    stone: { wall: 'ashlar', roof: 'slate', base: 'footing', stone: 'ashlar', ground: 'paving', ridge: 0x2b2f36, rise: 0.55, over: 0.07, sides: 8, cone: 1.45, battlement: true },
    tile: { wall: 'whitewash', roof: 'tile', base: 'sandstone', stone: 'sandstone', ground: 'sand', ridge: 0x8a3a22, rise: 0.42, over: 0.12, sides: 14, cone: 1.45, hip: true },
    east: { wall: 'lime', roof: 'blacktile', base: 'greystone', stone: 'greystone', ground: 'dirt', frame: 0x7c2f22, post: 0x7c2f22, door: 'reddoor', ridge: 0x23272b, rise: 0.55, over: 0.3, flare: 0.14, sides: 4, cone: 1.45, hip: true, tiers: true }
  };
  var DARK = 0x3f2a1a, GLASS = 0x2a2118, IRON = 0x3c4046, WOOD = 0x6b4a2e;

  function style(civ, age) { return (age > 0 && CIV_STYLE[civ]) || 'thatch'; }

  // 一種風格＋一個隊伍要用到的材質
  function palette(name, team) {
    var def = STYLES[name], T = RTS.textures3d, s = {};
    Object.keys(def).forEach(function (k) { s[k] = def[k]; });
    ['wall', 'roof', 'base', 'stone', 'ground'].forEach(function (k) { s[k] = T.textured(def[k]); });
    s.door = T.textured(def.door || 'door');
    s.plank = T.textured('door');
    s.frame = def.frame ? T.solid(def.frame) : null;
    s.post = T.solid(def.post || WOOD);
    s.ridge = T.solid(def.ridge);
    s.team = T.solid(team);
    s.trim = T.solid(DARK);
    s.glass = T.solid(GLASS);
    s.iron = T.solid(IRON);
    return s;
  }

  function add(g, geo, material, x, y, z) {
    var m = new THREE.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    g.add(m);
    return m;
  }

  // 圓柱或圓錐（rt 為 0），y 給的是底面高度
  function cyl(g, rt, rb, h, material, x, y, z, sides) {
    return add(g, new THREE.CylinderGeometry(rt, rb, h, sides || 10), material, x, (y || 0) + h / 2, z);
  }

  // 凸多邊形面；貼圖座標依實際尺寸鋪，不同大小的面紋理一樣大
  function face(g, points, material) {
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
    return add(g, geo, material);
  }

  // 長方體，y 給的是底面高度
  function box(g, w, h, d, material, x, y, z) {
    var x0 = (x || 0) - w / 2, x1 = x0 + w, z0 = (z || 0) - d / 2, z1 = z0 + d, y0 = y || 0, y1 = y0 + h;
    face(g, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], material);
    face(g, [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], material);
    face(g, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], material);
    face(g, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], material);
    face(g, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], material);
  }

  // 雙坡屋頂，屋脊沿 x
  function gable(g, s, w, d, h, x, y, z) {
    var o = s.over, x0 = x - w / 2 - o, x1 = x + w / 2 + o, z0 = z - d / 2 - o, z1 = z + d / 2 + o;
    var eave = y - o * h / (d / 2), top = y + h;
    face(g, [[x0, eave, z1], [x1, eave, z1], [x1, top, z], [x0, top, z]], s.roof);
    face(g, [[x1, eave, z0], [x0, eave, z0], [x0, top, z], [x1, top, z]], s.roof);
    [x - w / 2, x + w / 2].forEach(function (gx) {
      face(g, [[gx, y, z - d / 2], [gx, y, z + d / 2], [gx, top - 0.02, z]], s.wall);
      if (s.frame) box(g, 0.05, h * 0.85, 0.05, s.frame, gx, y, z);
    });
    box(g, x1 - x0 + 0.04, 0.08, 0.11, s.team, x, top - 0.04, z);
  }

  // 四坡屋頂；flare 讓簷角上翹
  function hip(g, s, w, d, h, x, y, z) {
    var hw = w / 2 + s.over, hd = d / 2 + s.over, r = Math.max(0.02, (w - d) / 2 + 0.05), up = y + (s.flare || 0);
    var a = [x - hw, up, z + hd], b = [x + hw, up, z + hd], c = [x + hw, up, z - hd], e = [x - hw, up, z - hd];
    var left = [x - r, y + h, z], right = [x + r, y + h, z];
    var front = [x, y - 0.02, z + hd], back = [x, y - 0.02, z - hd], west = [x - hw, y - 0.02, z], east = [x + hw, y - 0.02, z];
    [[a, front, right, left], [front, b, right], [c, back, left, right], [back, e, left],
      [b, east, right], [east, c, right], [e, west, left], [west, a, left]].forEach(function (p) { face(g, p, s.roof); });
    box(g, 2 * r + 0.14, 0.09, 0.12, s.team, x, y + h - 0.04, z);
  }

  function roof(g, s, w, d, h, x, y, z) { (s.hip ? hip : gable)(g, s, w, d, h, x, y, z); }

  function door(g, s, x, y, z, w, h) {
    box(g, w + 0.08, h + 0.05, 0.04, s.trim, x, y, z);
    box(g, w, h, 0.06, s.door, x, y, z);
  }

  function pane(g, s, x, y, z, side) {
    box(g, side ? 0.04 : 0.2, 0.22, side ? 0.2 : 0.04, s.trim, x, y, z);
    box(g, side ? 0.06 : 0.14, 0.16, side ? 0.14 : 0.06, s.glass, x, y + 0.03, z);
  }

  // 一棟房：石基、牆身、木構、屋頂、門窗。rise 省略時用風格的屋頂高度
  function hall(g, s, w, d, h, x, z, rise, y) {
    var base = y || 0, floor = base + 0.12, front = z + d / 2, side = x + w / 2, top = floor + h;
    box(g, w + 0.1, 0.12, d + 0.1, s.base, x, base, z);
    box(g, w, h, d, s.wall, x, floor, z);
    if (s.frame) {
      [-w / 2, -w / 6, w / 6, w / 2].forEach(function (dx) {
        box(g, 0.055, h, 0.04, s.frame, x + dx, floor, front);
        box(g, 0.055, h, 0.04, s.frame, x + dx, floor, z - d / 2);
      });
      [-d / 2, 0, d / 2].forEach(function (dz) { box(g, 0.04, h, 0.055, s.frame, side, floor, z + dz); });
      [floor, floor + h * 0.55, top - 0.05].forEach(function (by) {
        box(g, w + 0.06, 0.05, 0.04, s.frame, x, by, front);
        box(g, 0.04, 0.05, d + 0.06, s.frame, side, by, z);
      });
    }
    roof(g, s, w, d, rise || s.rise, x, top, z);
    door(g, s, x, floor, front + 0.06, 0.22, Math.min(0.4, h * 0.75));
    [-w * 0.33, w * 0.33].forEach(function (dx) { pane(g, s, x + dx, floor + h * 0.35, front + 0.06); });
    [-d * 0.22, d * 0.22].forEach(function (dz) { pane(g, s, side + 0.06, floor + h * 0.35, z + dz, true); });
  }

  // 開放式棚子：四根柱子加屋頂
  function shed(g, s, w, d, h, x, z, rise) {
    [-1, 1].forEach(function (a) {
      [-1, 1].forEach(function (b) { box(g, 0.09, h, 0.09, s.post, x + a * (w / 2 - 0.06), 0, z + b * (d / 2 - 0.06)); });
    });
    box(g, w, 0.07, d, s.ridge, x, h, z);
    roof(g, s, w, d, rise, x, h + 0.07, z);
  }

  // 塔：石造是垛口，東方是兩層重簷，其他是圓錐頂
  function turret(g, s, x, z, r, h) {
    if (s.tiers) {
      box(g, r * 2, h * 0.55, r * 2, s.stone, x, 0, z);
      hip(g, s, r * 2.2, r * 2.2, 0.22, x, h * 0.55, z);
      hall(g, s, r * 1.5, r * 1.5, h * 0.3, x, z, 0.4, h * 0.55 + 0.1);
      return;
    }
    cyl(g, r, r * 1.12, h, s.stone, x, 0, z, s.sides);
    if (s.battlement) {
      cyl(g, r * 1.2, r * 1.05, 0.14, s.stone, x, h, z, s.sides);
      for (var i = 0; i < 8; i++) {
        var a = i * Math.PI / 4;
        box(g, 0.09, 0.14, 0.09, s.stone, x + Math.cos(a) * r, h + 0.14, z + Math.sin(a) * r);
      }
    } else {
      cyl(g, 0, r * s.cone, r * 2.4, s.roof, x, h, z, s.sides);
    }
    box(g, 0.07, 0.2, 0.05, s.glass, x, h * 0.6, z + r + 0.01);
  }

  // 正面中間留入口的柵欄
  function fence(g, s, size) {
    var h = size / 2, m = s.battlement ? s.stone : s.post, n = Math.round(size / 0.34);
    for (var i = 0; i <= n; i++) {
      var p = -h + size * i / n;
      [[p, -h], [-h, p], [h, p], [p, h]].forEach(function (q, k) {
        if (k !== 3 || Math.abs(p) >= 0.35) box(g, 0.08, 0.34, 0.08, m, q[0], 0, q[1]);
      });
    }
    [0.1, 0.24].forEach(function (y) {
      box(g, size, 0.05, 0.04, m, 0, y, -h);
      [-h, h].forEach(function (x) { box(g, 0.04, 0.05, size, m, x, y, 0); });
      [-1, 1].forEach(function (a) { box(g, h - 0.35, 0.05, 0.04, m, a * (h + 0.35) / 2, y, h); });
    });
  }

  function flag(g, s, x, z, y) {
    box(g, 0.035, 0.85, 0.035, s.post, x, y || 0, z);
    box(g, 0.32, 0.22, 0.025, s.team, x + 0.17, (y || 0) + 0.6, z);
  }

  function barrels(g, s, x, z) {
    cyl(g, 0.09, 0.09, 0.2, s.plank, x, 0, z, 9);
    cyl(g, 0.09, 0.09, 0.2, s.plank, x + 0.02, 0, z + 0.21, 9);
  }

  function logPile(g, x, z) {
    var bark = RTS.textures3d.textured('door'), geo = new THREE.CylinderGeometry(0.075, 0.075, 0.6, 8);
    [[0, 0.08], [0.16, 0.08], [0.32, 0.08], [0.08, 0.21], [0.24, 0.21], [0.16, 0.34]].forEach(function (p) {
      add(g, geo, bark, x + p[0], p[1], z).rotation.x = Math.PI / 2;
    });
  }

  // 同材質的零件併成一個網格：一棟建築只剩幾次繪製，建築多了也不掉格
  function bake(source) {
    var parts = new Map(), out = new THREE.Group();
    source.updateMatrixWorld(true);
    source.traverse(function (o) {
      if (!o.isMesh) return;
      var geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      geo.applyMatrix4(o.matrixWorld);
      if (!parts.has(o.material)) parts.set(o.material, []);
      parts.get(o.material).push(geo);
    });
    parts.forEach(function (list, material) {
      var merged = new THREE.BufferGeometry();
      [['position', 3], ['normal', 3], ['uv', 2]].forEach(function (a) {
        var total = list.reduce(function (n, g) { return n + g.attributes.position.count; }, 0);
        var data = new Float32Array(total * a[1]), at = 0;
        list.forEach(function (g) {
          if (g.attributes[a[0]]) data.set(g.attributes[a[0]].array, at);
          at += g.attributes.position.count * a[1];
        });
        merged.setAttribute(a[0], new THREE.BufferAttribute(data, a[1]));
      });
      list.forEach(function (g) { g.dispose(); });
      var mesh = new THREE.Mesh(merged, material);
      mesh.castShadow = mesh.receiveShadow = true;
      out.add(mesh);
    });
    return out;
  }

  RTS.kit3d = {
    style: style, palette: palette, add: add, cyl: cyl, face: face, box: box, gable: gable, hip: hip, roof: roof, door: door,
    hall: hall, shed: shed, turret: turret, fence: fence, flag: flag, barrels: barrels, logPile: logPile, bake: bake
  };
})();
