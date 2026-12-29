'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { root } = require('./helpers');
const { gameChars, LIST } = require('../tools/subset-font');

test('字型子集涵蓋畫面上用到的字（缺字時重跑 node tools/subset-font.js）', () => {
  const packed = new Set(fs.readFileSync(path.join(root, LIST), 'utf8'));
  const missing = [...gameChars()].filter(c => !packed.has(c));
  assert.deepStrictEqual(missing, []);
});
