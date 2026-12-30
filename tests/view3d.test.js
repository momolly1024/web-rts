'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { RTS, root } = require('./helpers');

// 3D 畫面沿用 2D 的點選與框選，前提是正交鏡頭的地面投影和 camera.project 完全一致
test('3D 正交鏡頭投影到螢幕的位置與 2D 座標轉換一致', () => {
  const cam = RTS.camera.create(64, 64);
  RTS.camera.resize(cam, 1280, 800);
  RTS.camera.centerOn(cam, 20, 37);
  const o = RTS.camera.orthoView(cam);
  // 鏡頭的右方與上方向量（水平轉 yaw、俯角 elevation）
  const right = [Math.cos(o.yaw), 0, -Math.sin(o.yaw)];
  const up = [-Math.sin(o.elevation) * Math.sin(o.yaw), Math.cos(o.elevation), -Math.sin(o.elevation) * Math.cos(o.yaw)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  for (const [x, y] of [[0, 0], [20, 37], [63, 5], [12.5, 50.25]]) {
    const d = [x - o.target.x, 0, y - o.target.y];
    const sx = (dot(d, right) / o.halfW + 1) * cam.viewW / 2;
    const sy = (1 - dot(d, up) / o.halfH) * cam.viewH / 2;
    const want = RTS.camera.worldToScreen(cam, x, y);
    assert.ok(Math.abs(sx - want.x) < 1e-6 && Math.abs(sy - want.y) < 1e-6, `(${x},${y}) ${sx},${sy} != ${want.x},${want.y}`);
  }
});

test('3D 打包素材存在且涵蓋繪圖層用到的模型', () => {
  const dir = path.join(root, 'js/assets');
  const packed = fs.readdirSync(dir).filter(f => f.endsWith('.js'))
    .map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  const has = key => packed.includes('a[' + JSON.stringify(key) + ']');
  for (const color of ['blue', 'red']) {
    for (const name of ['castle', 'home_A', 'home_B', 'barracks', 'blacksmith', 'church', 'lumbermill', 'market',
      'mine', 'tavern', 'tower_A', 'tower_B', 'tower_base', 'tower_catapult', 'windmill', 'archeryrange']) {
      assert.ok(has(`building_${name}_${color}`), name + ' ' + color);
    }
  }
  for (const name of ['atlas', 'Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded', 'sheep', 'deer', 'boar', 'horse']) {
    assert.ok(has(name), name);
  }
});

test('畫面模式：預設 3D，記住上次選擇，?2d 優先，存取失敗時仍可用', () => {
  require('../js/view/view-picker.js');
  const initial = RTS.viewPicker.initial;
  const stored = value => () => ({ getItem: () => value });
  assert.strictEqual(initial('', stored(null)), '3d');
  assert.strictEqual(initial('', stored('2d')), '2d');
  assert.strictEqual(initial('?2d', stored('3d')), '2d');
  assert.strictEqual(initial('', () => { throw new Error('blocked'); }), '3d');
});

test('3D 檔案只在需要時載入，清單裡的檔案都存在', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.ok(!/<script src="js\/(vendor|assets)\//.test(html), '2D 玩家不該下載 3D 素材');
  const stage = fs.readFileSync(path.join(root, 'js/view3d/loader.js'), 'utf8');
  const listed = stage.match(/'js\/(vendor|assets)\/[^']+'/g).map(s => s.slice(1, -1));
  const onDisk = fs.readdirSync(path.join(root, 'js/assets')).filter(f => f.endsWith('.js')).map(f => 'js/assets/' + f);
  for (const file of onDisk) assert.ok(listed.includes(file), file);
  for (const file of listed) assert.ok(fs.existsSync(path.join(root, file)), file);
});

test('地圖外景觀範圍涵蓋縮到最小時的畫面角落', () => {
  const cam = RTS.camera.create(64, 64);
  RTS.camera.resize(cam, 1920, 1080);
  RTS.camera.zoomAt(cam, -99, 0, 0);
  const need = RTS.camera.reach(cam);
  for (const [x, y] of [[0, 0], [64, 0], [0, 64], [64, 64]]) {
    RTS.camera.centerOn(cam, x, y);
    for (const [sx, sy] of [[0, 0], [1920, 0], [0, 1080], [1920, 1080]]) {
      const w = RTS.camera.screenToWorld(cam, sx, sy);
      assert.ok(Math.max(-w.x, w.x - 64, -w.y, w.y - 64) <= need + 1e-9, `${w.x},${w.y} > ${need}`);
    }
  }
});

test('3D 主堡倒塌：落石不鑽進地面，最後停成瓦礫堆', () => {
  require('../js/view3d/effects.js');
  const chunk = RTS.effects3d.chunk;
  for (let i = 0; i < 36; i++) {
    assert.strictEqual(chunk(i, 0, 4), null);
    for (let t = 0.4; t < 6; t += 0.05) {
      const at = chunk(i, t, 4);
      if (at) assert.ok(at.y >= 0, `${i} ${t} ${at.y}`);
    }
    assert.deepStrictEqual(chunk(i, 6, 4), chunk(i, 9, 4));
    assert.strictEqual(chunk(i, 6, 4).y, 0);
  }
});

test('3D 建築風格：開局三民族同款，升級後各民族不同', () => {
  require('../js/view3d/kit.js');
  const style = RTS.kit3d.style;
  const civs = ['greenwood', 'ironrock', 'goldplain'];
  assert.deepStrictEqual(civs.map(c => style(c, 0)), ['thatch', 'thatch', 'thatch']);
  for (const age of [1, 2]) assert.deepStrictEqual(civs.map(c => style(c, age)), ['east', 'stone', 'tile']);
});

test('3D 模型：每種建築都有對應的模型', () => {
  require('../js/view3d/models-civil.js');
  require('../js/view3d/models-military.js');
  for (const type of Object.keys(RTS.data.buildings).concat(['construction'])) {
    assert.strictEqual(typeof (RTS.modelsCivil[type] || RTS.modelsMilitary[type]), 'function', type);
  }
});
