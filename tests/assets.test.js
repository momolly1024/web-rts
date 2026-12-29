'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { root } = require('./helpers');

// 大小寫必須與實際檔名完全一致（GitHub Pages 區分大小寫，Windows 不會提醒）
function existsExact(rel) {
  let dir = root;
  return rel.split('/').every(part => {
    const ok = fs.readdirSync(dir).includes(part);
    dir = path.join(dir, part);
    return ok;
  });
}

test('頁面資源都用相對路徑且大小寫相符（可放在子路徑下）', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(m => m[1])
    .filter(r => !r.startsWith('data:'));
  assert.ok(refs.length > 20);
  for (const ref of refs) {
    assert.ok(!/^(\/|\\|[a-z]+:)/i.test(ref), '應為相對路徑 ' + ref);
    assert.ok(existsExact(ref), '找不到或大小寫不符 ' + ref);
  }
  const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');
  assert.ok(!/@import/.test(css), '樣式不引用外部樣式表');
  for (const [, url] of css.matchAll(/url\("?([^")]+)"?\)/g)) {
    assert.ok(url.startsWith('../') && existsExact(url.slice(3)), '樣式只引用專案內的檔案 ' + url);
  }
});

test('分頁圖示指向存在的 SVG 檔', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const icon = html.match(/<link rel="icon"[^>]*href="([^"]+)"/);
  assert.ok(icon, '缺少分頁圖示');
  assert.ok(existsExact(icon[1]), '找不到或大小寫不符 ' + icon[1]);
  const svg = fs.readFileSync(path.join(root, icon[1]), 'utf8');
  assert.ok(/^<svg[^>]+xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(svg), '應為獨立可顯示的 SVG');
});
