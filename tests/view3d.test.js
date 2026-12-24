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
