// 結束過場：最後一座主堡被摧毀時，鏡頭移到廢墟、播崩塌、落石與塵浪，播完才彈出勝負視窗。
// 只在顯示層：模擬一判定勝負就停止，這裡用模擬留下的主堡快照（world.lastRuin）演出。投降時倒下的是投降方的主堡。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var PAN = 0.8;                    // 鏡頭移到廢墟的秒數
  var FALL = { from: 0.4, to: 2.2 };  // 主堡崩塌的時間範圍
  var LIFE = 3.2;                   // 整段過場長度，之後才彈出視窗
  var CHUNKS = 20, DEBRIS = 16;

  function clamp01(x) { return Math.max(0, Math.min(1, x)); }
  function ease(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
  // 固定亂數：同一編號每次畫出同樣結果，不用 Math.random 才不會每幀閃動
  function rnd(i, k) {
    var s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
    return s - Math.floor(s);
  }

  // 開始過場；回傳 false 表示不播（投降、或沒有主堡快照），呼叫端直接彈出視窗
  function start(app) {
    var world = app.world, ruin = world.lastRuin;
    if (!ruin) return false;
    var focus = RTS.camera.focusPoint(app.cam);
    if (app.sound) app.sound.play('collapse');      // 開關與是否解鎖由音效模組判斷
    app.finale = {
      t: 0, ruin: ruin,
      center: { x: ruin.x + ruin.w / 2, y: ruin.y + ruin.h / 2 },
      from: RTS.camera.screenToWorld(app.cam, focus.x, focus.y)
    };
    return true;
  }

  function end(app) {
    if (!app.finale) return;
    app.finale = null;
    app.hud.showOverlay('result');
  }

  function update(app, dt) {
    var f = app.finale;
    if (!f) return;
    f.t += dt;
    var k = ease(f.t / PAN);
    RTS.camera.centerOn(app.cam, f.from.x + (f.center.x - f.from.x) * k, f.from.y + (f.center.y - f.from.y) * k);
    if (f.t >= LIFE) end(app);
  }

  // 崩塌進度 0（完好）～1（沉入地面）
  function progress(f) { return ease((f.t - FALL.from) / (FALL.to - FALL.from)); }

  // 崩塌中的主堡：交給一般繪圖排序，collapse 欄位告訴繪圖要壓扁沉下
  function ghost(app) {
    var f = app.finale;
    return f ? Object.assign({}, f.ruin, { collapse: progress(f) }) : null;
  }

  // 落石離地高度：自由落下，著地後彈一次（反彈速度 35%）就停
  function height(h0, g, t) {
    var tg = Math.sqrt(2 * h0 / g);
    if (t < tg) return h0 - g * t * t / 2;
    var u = t - tg;
    return Math.max(0, 0.35 * g * tg * u - g * u * u / 2);
  }

  // 貼地向外擴散的塵浪（一個扁橢圓，不是一堆圓點）
  function wave(ctx, cam, f, base, size, start) {
    var age = f.t - start;
    if (age < 0 || age > 1) return;
    var r = cam.scale * size * (0.5 + 1.7 * age), fade = 1 - age;
    ctx.fillStyle = 'rgba(200,185,155,' + 0.28 * fade + ')';
    ctx.strokeStyle = 'rgba(235,220,190,' + 0.6 * fade + ')';
    ctx.lineWidth = 2 * fade + 1;
    ctx.beginPath();
    ctx.ellipse(base.x, base.y, r, r / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 從上方砸下的石塊與瓦片：落地彈跳一次後停住，最後淡出
  function chunks(ctx, cam, f, base, size) {
    var roof = RTS.data.players[f.ruin.owner].color;
    for (var i = 0; i < CHUNKS; i++) {
      var age = f.t - (FALL.from + rnd(i, 21) * 1.5);
      if (age < 0 || age > 1.7) continue;
      var h0 = cam.scale * (1 + rnd(i, 22) * 1.6), g = cam.scale * 12;
      var settle = Math.sqrt(2 * h0 / g) + 0.25;
      var x = base.x + (rnd(i, 23) - 0.5) * size * cam.scale * 1.3 + (rnd(i, 24) - 0.5) * cam.scale * 0.8 * Math.min(age, settle);
      var y = base.y + (rnd(i, 25) - 0.5) * size * cam.scale * 0.35 - height(h0, g, age);
      var w = cam.scale * (0.14 + rnd(i, 26) * 0.14), h = w * (0.5 + rnd(i, 27) * 0.5);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rnd(i, 28) * 6 + Math.min(age, settle) * (rnd(i, 29) - 0.5) * 16);
      ctx.globalAlpha = age > 1.3 ? 1 - (age - 1.3) / 0.4 : 1;
      ctx.fillStyle = i % 3 === 0 ? roof : i % 2 ? '#8a8478' : '#5b4a38';
      ctx.strokeStyle = '#1c1a17';
      ctx.lineWidth = 1;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.strokeRect(-w / 2, -h / 2, w, h);
      ctx.restore();
    }
  }

  // 塵浪、落石與飛散碎片：畫在整個場景之上。3D 畫面改由 view3d/effects.js 做立體版
  function draw(ctx, app) {
    var f = app.finale;
    if (!f || (RTS.view3d && RTS.view3d.active)) return;
    var cam = app.cam, size = f.ruin.w;
    var base = RTS.camera.worldToScreen(cam, f.center.x, f.center.y);

    wave(ctx, cam, f, base, size, FALL.from + 0.1);
    wave(ctx, cam, f, base, size, FALL.to - 0.3);       // 最後塌到底的那一下
    chunks(ctx, cam, f, base, size);

    for (var i = 0; i < DEBRIS; i++) {
      var age = f.t - (FALL.from + rnd(i, 5) * 1.0);
      if (age < 0 || age > 1.1) continue;
      var x = base.x + (rnd(i, 6) - 0.5) * size * cam.scale * 0.9 + (rnd(i, 7) - 0.5) * cam.scale * 3.5 * age;
      var y = base.y - cam.scale * 0.6 - (2.2 + rnd(i, 8) * 1.6) * cam.scale * age + 7 * cam.scale * age * age;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(age * (rnd(i, 9) - 0.5) * 14);
      ctx.globalAlpha = 1 - age / 1.1;
      ctx.fillStyle = i % 2 ? '#5b4a38' : '#8a8478';
      var s = 3 + rnd(i, 10) * 4;
      ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.restore();
    }
  }

  RTS.finale = { start: start, update: update, skip: end, ghost: ghost, draw: draw, progress: progress, LIFE: LIFE };
})();
