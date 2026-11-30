// 修道院圖形：後方一座掛鐘的高塔（頂上金環）與一座金色圓頂堂，前方是有尖拱彩窗與圓花窗的白石禮拜堂。
// 座標與轉向同 sprites-buildings.js，屋頂用隊色並套文明樣式；金頂、鐘與彩窗各文明相同。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});
  var P = RTS.sprites.parts, K = RTS.sprites.kit, D = RTS.sprites.draw;
  var at = P.at, face = P.face, edge = P.edge, onLeft = P.onLeft, onRight = P.onRight;

  var WHITE = ['#f3ecd8', '#d3c9ae', '#e6ddc4'];
  var TRIM = ['#c9bfa4', '#a99f86', '#d8cfb6'];
  var GOLD = '#ffd84a', GOLD_DARK = '#c99a22', DARK = '#2b2233', DOOR = '#5a3d26';
  var GLASS = ['#4aa3d8', '#d05a8a', '#6fbf6a'];

  // 立面上的尖拱：point(橫向位置, 高度) 決定畫在哪一面
  function arch(ctx, point, a, b, z0, z1, fill) {
    face(ctx, [point(a, z0), point(b, z0), point(b, z1), point((a + b) / 2, z1 + (b - a) * 0.7), point(a, z1)], fill);
  }

  function leftArch(ctx, v, a, b, z0, z1, fill) {
    if (P.front()) arch(ctx, function (u, z) { return [u, v, z]; }, a, b, z0, z1, fill);
  }

  function rightArch(ctx, u, a, b, z0, z1, fill) {
    if (P.side()) arch(ctx, function (v, z) { return [u, v, z]; }, a, b, z0, z1, fill);
  }

  // 山牆面的圓花窗
  function rose(ctx, u, v, z) {
    if (!P.side()) return;
    [[0.27, GOLD], [0.2, GLASS[0]], [0.1, GLASS[1]]].forEach(function (ring) {
      var pts = [];
      for (var i = 0; i < 10; i++) {
        var t = i * Math.PI / 5;
        pts.push([u, v + ring[0] * Math.cos(t), z + ring[0] * Math.sin(t)]);
      }
      face(ctx, pts, ring[1]);
    });
  }

  // 以螢幕座標畫的半球：寬 radius（畫面單位），右半較暗
  function dome(ctx, u, v, z, radius) {
    var c = at(u, v, z);
    function half(from, to, fill) {
      var flat = [c[0], c[1] + radius * 0.4];
      for (var i = 0; i <= 8; i++) {
        var t = from + (to - from) * i / 8;
        flat.push(c[0] + radius * Math.cos(t), c[1] + radius * 1.05 * Math.sin(t));
      }
      D.poly(ctx, flat, fill);
    }
    half(Math.PI, Math.PI * 2, GOLD);
    half(Math.PI * 1.5, Math.PI * 2, GOLD_DARK);
    D.line(ctx, [c[0], c[1] - radius * 1.05, c[0], c[1] - radius * 1.45], GOLD_DARK, 0.07);
    D.disc(ctx, c[0], c[1] - radius * 1.5, 0.09, 0.09, GOLD);
  }

  // 塔頂立竿與金環
  function halo(ctx, u, v) {
    edge(ctx, [u, v, 2.75], [u, v, 3.55], GOLD_DARK, 0.07);
    var p = at(u, v, 3.72);
    ctx.beginPath();
    ctx.arc(p[0], p[1], 0.2, 0, Math.PI * 2);
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 0.09;
    ctx.stroke();
    ctx.lineWidth = 1 / 36;
  }

  function bell(ctx, u, v) {
    var p = at(u, v, 1.9);
    D.poly(ctx, [p[0] - 0.13, p[1] + 0.12, p[0] - 0.07, p[1] - 0.1, p[0] + 0.07, p[1] - 0.1, p[0] + 0.13, p[1] + 0.12], GOLD);
  }

  function bellTower(ctx, c) {
    var r = [0.18, 0.18, 0.98, 0.98], mid = 0.58;
    K.box(ctx, r, 0, 2.3, WHITE);
    K.box(ctx, [0.12, 0.12, 1.04, 1.04], 1.55, 1.65, TRIM);
    leftArch(ctx, r[3], mid - 0.24, mid + 0.24, 1.72, 2.02, DARK);
    rightArch(ctx, r[2], mid - 0.24, mid + 0.24, 1.72, 2.02, DARK);
    if (P.front()) bell(ctx, mid, r[3]);
    if (P.side()) bell(ctx, r[2], mid);
    K.spire(ctx, [0.1, 0.1, 1.06, 1.06], 2.3, 0.8, c.color, c.dark);
    halo(ctx, mid, mid);
  }

  function rotunda(ctx, s) {
    var r = [s - 1.15, 0.18, s - 0.2, 1.08], u = (r[0] + r[2]) / 2, v = (r[1] + r[3]) / 2;
    K.box(ctx, r, 0, 1.45, WHITE);
    leftArch(ctx, r[3], u - 0.12, u + 0.12, 0.75, 1.1, GLASS[0]);
    rightArch(ctx, r[2], v - 0.12, v + 0.12, 0.75, 1.1, GLASS[1]);
    K.box(ctx, [r[0] - 0.06, r[1] - 0.06, r[2] + 0.06, r[3] + 0.06], 1.45, 1.6, TRIM);
    dome(ctx, u, v, 1.68, 0.62);
  }

  function chapel(ctx, c, r) {
    var v = r[3], mid = (r[0] + r[2]) / 2, side = (r[1] + v) / 2;
    K.box(ctx, r, 0, 1.05, WHITE);
    K.gable(ctx, [r[0] - 0.1, r[1] - 0.1, r[2] + 0.1, v + 0.1], 1.05, 0.8, c.color, c.dark, '#e6ddc4');
    leftArch(ctx, v, mid - 0.38, mid + 0.38, 0, 0.55, GOLD);
    leftArch(ctx, v, mid - 0.28, mid + 0.28, 0, 0.5, DOOR);
    [mid - 0.92, mid - 0.66, mid + 0.5, mid + 0.76].forEach(function (u, i) {
      leftArch(ctx, v, u, u + 0.16, 0.3, 0.72, GLASS[i % GLASS.length]);
    });
    rose(ctx, r[2], side, 0.62);
    onLeft(ctx, v, r[0] + 0.04, r[2] - 0.04, 0.92, 1.0, GOLD_DARK);
    onRight(ctx, r[2], r[1] + 0.04, v - 0.04, 0.12, 0.2, GOLD_DARK);
  }

  RTS.sprites.buildings.temple = function (ctx, s, c) {
    K.plot(ctx, s, '#bdb6a4');
    var hall = [0.35, 1.3, s - 0.25, s - 0.4];
    P.layers([
      [0.58, 0.58, function () { bellTower(ctx, c); }],
      [s - 0.68, 0.63, function () { rotunda(ctx, s); }],
      [(hall[0] + hall[2]) / 2, (hall[1] + hall[3]) / 2, function () { chapel(ctx, c, hall); }]
    ]);
  };
})();
