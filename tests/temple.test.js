// 修道院圖形：各文明、各朝向畫得出來，有金頂與彩窗，高度蓋得住圖形
'use strict';
const assert = require('assert');
const path = require('path');
const { RTS, root, scripts } = require('./helpers');

scripts.filter(s => /view\/sprites[\w-]*\.js$/.test(s)).forEach(s => require(path.join(root, s)));

// 只記錄畫了什麼的假畫布
function record(civ, dir) {
  const calls = [];
  const ctx = new Proxy({}, {
    get: (t, key) => key in t ? t[key] : (...args) => { calls.push(key + ' ' + args.join(',')); },
    set: (t, key, value) => { calls.push(key + '=' + value); t[key] = value; return true; }
  });
  RTS.sprites.building(ctx, 'temple', 3, RTS.data.players[0], null, civ, null, dir);
  return calls.join('\n');
}

test('修道院圖形：各文明、各朝向都有金頂與隊色屋頂', () => {
  for (const civ of [null, 'greenwood', 'ironrock', 'goldplain']) {
    for (let dir = 0; dir < 4; dir++) {
      const drawn = record(civ, dir);
      assert.ok(!/NaN|undefined/.test(drawn), civ + ' dir ' + dir);
      assert.ok(drawn.includes('#ffd84a'), '缺金頂 ' + civ + ' dir ' + dir);
      assert.ok(drawn.includes(RTS.data.players[0].color), '缺隊色 ' + civ + ' dir ' + dir);
    }
  }
});

test('修道院圖形：血條畫在塔頂金環之上', () => {
  assert.ok(RTS.depth.topOf({ type: 'temple', complete: true, h: 3 }) >= 3.9);
});
