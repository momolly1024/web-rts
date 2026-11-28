// 下方面板：多選摘要與指令按鈕縮放
'use strict';
const assert = require('assert');
const path = require('path');
const { RTS, arena, unit, root, scripts } = require('./helpers');

require(path.join(root, 'js/view/actions.js'));
scripts.filter(s => /view\/panel-fit\.js$/.test(s)).forEach(s => require(path.join(root, s)));

test('多選摘要：每種單位一組（含數量與名稱），不再逐行列出', () => {
  const w = arena(30);
  const ids = [unit(w, 'villager', 0, 3, 3), unit(w, 'villager', 0, 4, 3), unit(w, 'swordsman', 0, 5, 3)].map(u => u.id);
  const info = RTS.actions.describe({ world: w, human: 0, selection: ids });
  assert.deepStrictEqual(info.lines, []);
  assert.deepStrictEqual(info.groups.map(g => [g.type, g.count]), [['villager', 2], ['swordsman', 1]]);
  assert.ok(info.groups[0].label.includes('2'));
  assert.ok(!RTS.actions.describe({ world: w, human: 0, selection: [ids[0]] }).groups);
});

// 假容器：每加一級高度少 40
function box(height) {
  const classes = new Set();
  return {
    classes, clientHeight: 160,
    get scrollHeight() { return height - classes.size * 40; },
    classList: { add: c => classes.add(c), remove: c => classes.delete(c) }
  };
}

test('指令按鈕縮放：放得下不縮，超出才逐級加到放得下', () => {
  for (const [height, levels] of [[150, 0], [190, 1], [230, 2], [500, 3]]) {
    const b = box(height);
    b.classes.add('densest');
    RTS.panelFit.fit(b);
    assert.deepStrictEqual([...b.classes], RTS.panelFit.LEVELS.slice(0, levels), String(height));
  }
});
