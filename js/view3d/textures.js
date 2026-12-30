// 建築用的程序貼圖與材質（磚石、木板、茅草、灰泥），用 canvas 畫出，不需圖檔。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var SIZE = 256;
  var seed = 1;
  // 固定種子：每次畫出來都一樣
  function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }

  function shade(color, k) { return '#' + new THREE.Color(color).multiplyScalar(k).getHexString(); }

  function speckle(g, count, alpha) {
    for (var i = 0; i < count; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,' + alpha + ')' : 'rgba(0,0,0,' + alpha + ')';
      g.fillRect(rnd() * SIZE, rnd() * SIZE, 1 + rnd() * 3, 1 + rnd() * 3);
    }
  }

  // 交錯排列的磚、石塊、屋瓦
  function bricks(g, base, mortar, bw, bh, jitter) {
    g.fillStyle = mortar;
    g.fillRect(0, 0, SIZE, SIZE);
    for (var y = 0, row = 0; y < SIZE; y += bh, row++) {
      for (var x = -bw; x < SIZE; x += bw) {
        g.fillStyle = shade(base, 1 - jitter / 2 + rnd() * jitter);
        g.fillRect(x + (row % 2) * bw / 2 + 2, y + 2, bw - 4, bh - 4);
      }
    }
    speckle(g, 1400, 0.09);
  }

  // 木板：vertical 決定直紋或橫紋
  function planks(g, base, step, vertical) {
    for (var i = 0; i < SIZE; i += step) {
      g.fillStyle = shade(base, 0.82 + rnd() * 0.32);
      g.fillRect(vertical ? i : 0, vertical ? 0 : i, vertical ? step : SIZE, vertical ? SIZE : step);
      g.fillStyle = 'rgba(0,0,0,.45)';
      g.fillRect(vertical ? i : 0, vertical ? 0 : i, vertical ? 3 : SIZE, vertical ? SIZE : 3);
    }
    speckle(g, 1500, 0.08);
  }

  function straw(g, base) {
    g.fillStyle = base;
    g.fillRect(0, 0, SIZE, SIZE);
    for (var i = 0; i < 2600; i++) {
      g.strokeStyle = shade(base, 0.65 + rnd() * 0.7);
      var x = rnd() * SIZE, y = rnd() * SIZE;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + rnd() * 4 - 2, y + 10 + rnd() * 16);
      g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,.28)';
    for (var band = 60; band < SIZE; band += 64) g.fillRect(0, band, SIZE, 5);
  }

  function plaster(g, base) {
    g.fillStyle = base;
    g.fillRect(0, 0, SIZE, SIZE);
    speckle(g, 3500, 0.06);
  }

  var PAINT = {
    straw: function (g) { straw(g, '#a4884f'); },
    daub: function (g) { plaster(g, '#d8ccb0'); },
    whitewash: function (g) { plaster(g, '#e6d6b4'); },
    fieldstone: function (g) { bricks(g, '#8f8a7e', '#5d584f', 64, 32, 0.35); },
    ashlar: function (g) { bricks(g, '#85827a', '#55524b', 52, 28, 0.4); },
    footing: function (g) { bricks(g, '#6d6a62', '#44413b', 64, 40, 0.3); },
    sandstone: function (g) { bricks(g, '#b59a72', '#8a7250', 56, 32, 0.25); },
    slate: function (g) { bricks(g, '#47515e', '#232830', 36, 24, 0.3); },
    tile: function (g) { bricks(g, '#a8482c', '#6a2a18', 28, 36, 0.35); },
    greystone: function (g) { bricks(g, '#8d8a82', '#605d56', 64, 32, 0.2); },
    paving: function (g) { bricks(g, '#77736a', '#55524b', 48, 48, 0.25); },
    blacktile: function (g) { planks(g, '#3c434a', 20, true); },
    lime: function (g) { plaster(g, '#cfc7b4'); },
    dirt: function (g) { plaster(g, '#8c7656'); },
    sand: function (g) { plaster(g, '#b09a70'); },
    reddoor: function (g) { planks(g, '#7c2f22', 32, true); },
    door: function (g) { planks(g, '#7a5232', 32, true); }
  };

  // 有名稱的貼圖材質；雙面是因為屋簷從下方也看得到
  function textured(name) {
    return RTS.assets3d.material('tex-' + name, function () {
      var canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIZE;
      seed = 7;
      PAINT[name](canvas.getContext('2d'));
      var map = new THREE.CanvasTexture(canvas);
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.anisotropy = 8;
      return new THREE.MeshLambertMaterial({ map: map, side: THREE.DoubleSide });
    });
  }

  function solid(color) {
    return RTS.assets3d.material('solid' + color, function () {
      return new THREE.MeshLambertMaterial({ color: color, side: THREE.DoubleSide });
    });
  }

  RTS.textures3d = { textured: textured, solid: solid };
})();
