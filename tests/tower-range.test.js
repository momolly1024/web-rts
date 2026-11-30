// 箭塔射程顯示：圈的大小跟著實際射程，只畫選取且看得見的箭塔，放置預覽也畫
'use strict';
const assert = require('assert');
const path = require('path');
const { RTS, arena, root, scripts } = require('./helpers');

scripts.filter(s => /view\/(sprites[\w-]*|tower-range|render)\.js$/.test(s)).forEach(s => require(path.join(root, s)));

function setup() {
  const world = arena(40);
  const app = { world, cam: RTS.camera.create(40, 40), human: 0, selection: [] };
  const tower = RTS.world.addBuilding(world, 'tower', 0, 10, 10, true);
  return { world, app, tower };
}

// 把螢幕頂點換回世界座標，量到塔中心的距離
function radii({ world, app, tower }) {
  const c = RTS.world.center(tower);
  return RTS.towerRange.outline(app.cam, world, tower).map(p => {
    const w = RTS.camera.screenToWorld(app.cam, p.x, p.y);
    return Math.hypot(w.x - c.x, w.y - c.y);
  });
}

test('箭塔射程圈：半徑等於實際射程，含單座改建加成', () => {
  const s = setup();
  const before = RTS.towers.rangeOf(s.world, s.tower);
  assert.ok(radii(s).every(r => Math.abs(r - before) < 1e-6));
  s.tower.branch = 'range';
  assert.ok(radii(s).every(r => Math.abs(r - before - 2) < 1e-6));
});

test('箭塔射程圈：只畫選取中的箭塔（敵我皆可），不畫記憶中的舊樣貌與其他建築', () => {
  const { world, app, tower } = setup();
  const enemy = RTS.world.addBuilding(world, 'tower', 1, 20, 20, true);
  const house = RTS.world.addBuilding(world, 'house', 0, 4, 4, true);
  const all = [tower, enemy, house];
  assert.deepStrictEqual(RTS.towerRange.targets(app, all), []);
  app.selection = [tower.id, enemy.id, house.id];
  assert.deepStrictEqual(RTS.towerRange.targets(app, all), [tower, enemy]);
  assert.deepStrictEqual(RTS.towerRange.targets(app, [Object.assign({}, enemy, { ghost: true })]), []);
});

test('箭塔射程圈：放置箭塔時畫，放置其他建築不畫', () => {
  const { app } = setup();
  const ctx = new Proxy({}, { get: (t, key) => key in t ? t[key] : () => {}, set: (t, key, v) => { t[key] = v; return true; } });
  const original = RTS.towerRange.ring, seen = [];
  RTS.towerRange.ring = (c, a, b) => seen.push(b.type);
  Object.assign(app, { placeDir: 0, mouse: { overCanvas: true, x: 400, y: 300 } });
  try {
    for (const type of ['tower', 'house']) {
      app.placement = type;
      RTS.render.placement(ctx, app);
    }
  } finally {
    RTS.towerRange.ring = original;
  }
  assert.deepStrictEqual(seen, ['tower']);
});
