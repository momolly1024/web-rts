// 結束過場：最後一座主堡倒下後先播崩塌，播完（或被跳過）才彈出勝負視窗；投降不播。
'use strict';
const assert = require('assert');
const path = require('path');
const { RTS, root, scripts, arena } = require('./helpers');

scripts.filter(s => /view\/finale\.js$/.test(s)).forEach(s => require(path.join(root, s)));

// 兩方各一座主堡；回傳被摧毀（移除）玩家 1 主堡並判定勝負後的世界
function fallen() {
  const world = arena(40);
  RTS.world.addBuilding(world, 'townCenter', 0, 4, 4, true);
  const enemy = RTS.world.addBuilding(world, 'townCenter', 1, 28, 28, true);
  RTS.world.remove(world, enemy);
  RTS.game.checkVictory(world);
  return world;
}

function fakeApp(world) {
  const cam = RTS.camera.create(world.map.width, world.map.height);
  RTS.camera.resize(cam, 1000, 700);
  RTS.camera.centerOn(cam, 4, 4);
  const shown = [];
  return { world, cam, shown, finale: null, hud: { showOverlay: kind => shown.push(kind) } };
}

// 什麼都接受的假畫布，只確認繪圖不丟例外
function fakeCtx() {
  return new Proxy({}, { get: () => () => {}, set: () => true });
}

test('過場：移除完工主堡時留下快照，未完工的不留', () => {
  const world = arena(40);
  const done = RTS.world.addBuilding(world, 'townCenter', 1, 28, 28, true);
  const site = RTS.world.addBuilding(world, 'townCenter', 1, 10, 10, false);
  RTS.world.remove(world, site);
  assert.strictEqual(world.lastRuin, undefined);
  RTS.world.remove(world, done);
  assert.strictEqual(world.lastRuin.type, 'townCenter');
  assert.strictEqual(world.lastRuin.x, 28);
});

test('過場：最後一座主堡倒下才開始；先不彈視窗，鏡頭移到廢墟，播完才彈出', () => {
  const app = fakeApp(fallen());
  assert.ok(app.world.over);
  assert.ok(RTS.finale.start(app));
  assert.deepStrictEqual(app.shown, []);
  const target = app.world.lastRuin;
  const mid = target.x + target.w / 2;
  for (let t = 0; t < 1; t += 1 / 60) RTS.finale.update(app, 1 / 60);
  const f = RTS.camera.focusPoint(app.cam), c = RTS.camera.screenToWorld(app.cam, f.x, f.y);
  assert.ok(Math.abs(c.x - mid) < 0.5 && Math.abs(c.y - mid) < 0.5, `鏡頭中心 ${c.x},${c.y}`);
  assert.ok(app.finale, '還沒播完');
  assert.deepStrictEqual(app.shown, []);
  for (let t = 1; t < RTS.finale.LIFE + 0.1; t += 1 / 60) RTS.finale.update(app, 1 / 60);
  assert.strictEqual(app.finale, null);
  assert.deepStrictEqual(app.shown, ['result']);
  RTS.finale.update(app, 1);
  assert.deepStrictEqual(app.shown, ['result'], '只彈一次');
});

test('過場：投降不播；沒有快照也不播', () => {
  const world = fallen();
  world.surrendered = 0;
  const app = fakeApp(world);
  assert.ok(!RTS.finale.start(app));
  assert.strictEqual(app.finale, null);
  const none = fakeApp(arena(40));
  assert.ok(!RTS.finale.start(none));
});

test('過場：點畫面或按 Esc 可跳過，直接顯示結果', () => {
  const app = fakeApp(fallen());
  RTS.finale.start(app);
  RTS.finale.skip(app);
  assert.deepStrictEqual(app.shown, ['result']);
  RTS.finale.skip(app);
  assert.deepStrictEqual(app.shown, ['result'], '沒有過場時跳過不重複彈窗');
});

test('過場：崩塌進度由 0 遞增到 1，快照保留主堡位置與編號', () => {
  const app = fakeApp(fallen());
  RTS.finale.start(app);
  assert.strictEqual(RTS.finale.ghost(app).collapse, 0);
  let last = 0;
  for (let t = 0; t < RTS.finale.LIFE - 0.05; t += 0.05) {
    RTS.finale.update(app, 0.05);
    const g = RTS.finale.ghost(app);
    assert.ok(g.collapse >= last - 1e-9 && g.collapse <= 1);
    last = g.collapse;
  }
  assert.strictEqual(last, 1);
  const g = RTS.finale.ghost(app);
  assert.strictEqual(g.id, app.world.lastRuin.id);
  assert.strictEqual(g.x, 28);
});

test('過場：沒有過場時 ghost 為 null；繪製塵浪與落石不出錯', () => {
  const app = fakeApp(fallen());
  assert.strictEqual(RTS.finale.ghost(app), null);
  RTS.finale.draw(fakeCtx(), app);
  RTS.finale.start(app);
  for (let t = 0; t < RTS.finale.LIFE; t += 0.1) {
    RTS.finale.update(app, 0.1);
    RTS.finale.draw(fakeCtx(), app);
  }
});

test('過場：開始時播一次崩塌音效；投降與沒有快照不播；音效表有這個聲音', () => {
  assert.ok(RTS.sound.SOUNDS.collapse.parts.length > 5);
  RTS.sound.SOUNDS.collapse.parts.forEach(p => assert.ok(p.time > 0 && p.gain > 0 && p.gain <= 1));
  const played = [];
  const app = fakeApp(fallen());
  app.sound = { play: name => played.push(name) };
  RTS.finale.start(app);
  assert.deepStrictEqual(played, ['collapse']);

  const world = fallen();
  world.surrendered = 0;
  const quiet = fakeApp(world);
  quiet.sound = { play: name => played.push(name) };
  RTS.finale.start(quiet);
  RTS.finale.start(Object.assign(fakeApp(arena(40)), { sound: { play: name => played.push(name) } }));
  assert.deepStrictEqual(played, ['collapse'], '投降與沒有快照都不出聲');
});
