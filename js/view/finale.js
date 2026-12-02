// 結束過場：最後一座主堡被摧毀時，鏡頭移到廢墟、播崩塌與火焰火星，播完才彈出勝負視窗。
// 只在顯示層：模擬一判定勝負就停止，這裡用模擬留下的主堡快照（world.lastRuin）演出。投降不播。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var PAN = 0.8;                    // 鏡頭移到廢墟的秒數
  var FALL = { from: 0.4, to: 2.2 };  // 主堡崩塌的時間範圍
  var LIFE = 3.2;                   // 整段過場長度，之後才彈出視窗
  var FLAMES = 26, EMBERS = 30, DEBRIS = 16;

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
    if (!ruin || (world.surrendered !== undefined && world.surrendered !== null)) return false;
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

  // 火舌：下寬上尖、尖端左右搖擺的水滴形
  function tongue(ctx, x, y, w, h, sway) {
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.bezierCurveTo(x - w * 1.1, y - h * 0.45, x + sway - w * 0.3, y - h * 0.7, x + sway, y - h);
    ctx.bezierCurveTo(x + sway + w * 0.3, y - h * 0.7, x + w * 1.1, y - h * 0.45, x + w, y);
    ctx.closePath();
    ctx.fill();
  }

  // 火焰、火星與碎片：畫在整個場景之上
  function draw(ctx, app) {
    var f = app.finale;
    if (!f) return;
    var cam = app.cam, size = f.ruin.w;
    var base = RTS.camera.worldToScreen(cam, f.center.x, f.center.y);
    var span = FALL.to - FALL.from + 0.5, i, age, x, y, a;

    // 火焰與火星：疊加發亮，從崩塌開始在廢墟上此起彼落
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < FLAMES; i++) {
      var life = 0.9 + rnd(i, 2) * 0.4;
      age = f.t - (FALL.from + rnd(i, 1) * span);
      if (age < 0 || age > life) continue;
      var s = Math.sin(Math.PI * age / life);       // 由小長大再熄滅
      x = base.x + (rnd(i, 3) - 0.5) * size * cam.scale * 1.5;
      y = base.y + (rnd(i, 4) - 0.5) * size * cam.scale * 0.45;
      var w = cam.scale * (0.16 + rnd(i, 5) * 0.14) * s, h = cam.scale * (0.5 + rnd(i, 6) * 0.5) * s;
      var sway = Math.sin(f.t * 9 + i * 2) * cam.scale * 0.14 * s;
      ctx.fillStyle = 'rgba(255,90,20,' + 0.7 * s + ')';
      tongue(ctx, x, y, w, h, sway);
      ctx.fillStyle = 'rgba(255,165,40,' + 0.8 * s + ')';
      tongue(ctx, x, y, w * 0.65, h * 0.75, sway * 0.8);
      ctx.fillStyle = 'rgba(255,235,140,' + 0.9 * s + ')';
      tongue(ctx, x, y, w * 0.3, h * 0.5, sway * 0.6);
    }
    for (i = 0; i < EMBERS; i++) {
      age = f.t - (FALL.from + rnd(i, 11) * 2.0);
      if (age < 0 || age > 1.4) continue;
      a = 1 - age / 1.4;
      x = base.x + (rnd(i, 12) - 0.5) * size * cam.scale * 1.3 + Math.sin(age * 5 + i) * cam.scale * 0.25;
      y = base.y - cam.scale * 0.2 - age / 1.4 * cam.scale * (2 + rnd(i, 13) * 1.5);
      ctx.fillStyle = (i % 2 ? 'rgba(255,200,90,' : 'rgba(255,120,40,') + a + ')';
      var e = 2 + rnd(i, 14) * 2;
      ctx.fillRect(x - e / 2, y - e / 2, e, e);
    }
    ctx.restore();

    for (i = 0; i < DEBRIS; i++) {
      age = f.t - (FALL.from + rnd(i, 5) * 1.0);
      if (age < 0 || age > 1.1) continue;
      x = base.x + (rnd(i, 6) - 0.5) * size * cam.scale * 0.9 + (rnd(i, 7) - 0.5) * cam.scale * 3.5 * age;
      y = base.y - cam.scale * 0.6 - (2.2 + rnd(i, 8) * 1.6) * cam.scale * age + 7 * cam.scale * age * age;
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
