// 只打包遊戲用得到的字：向 Google Fonts 要思源黑體（Noto Sans TC）的子集。
// 新增顯示文字後若測試說缺字，重跑：node tools/subset-font.js
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const OUT = 'js/assets/fonts/NotoSansTC-subset.woff2';
const LIST = 'js/assets/fonts/chars.txt';

// 會出現在畫面上的字：可見 ASCII，加上語系檔、頁面與繪圖層裡（註解以外）的非 ASCII 字元
function gameChars() {
  const files = ['index.html']
    .concat(['js/i18n', 'js/view'].flatMap(dir => fs.readdirSync(path.join(root, dir)).map(f => dir + '/' + f)));
  const chars = new Set();
  for (let code = 32; code < 127; code++) chars.add(String.fromCharCode(code));
  for (const file of files) {
    const text = fs.readFileSync(path.join(root, file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->/g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
    for (const c of text) if (c.codePointAt(0) > 127 && c !== '\uFEFF') chars.add(c);
  }
  return [...chars].sort().join('');
}

async function build() {
  const chars = gameChars();
  const url = 'https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400..700&text=' + encodeURIComponent(chars);
  // 沒有瀏覽器的 User-Agent 時 Google 會回 TTF 而不是 WOFF2
  const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36' };
  const css = await (await fetch(url, { headers })).text();
  const sources = [...css.matchAll(/url\((https:[^)]+)\)/g)].map(m => m[1]);
  if (sources.length !== 1 || !/woff2/.test(css)) throw new Error('unexpected response:\n' + css.slice(0, 500));
  const font = Buffer.from(await (await fetch(sources[0], { headers })).arrayBuffer());
  if (font.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a WOFF2 file');
  fs.writeFileSync(path.join(root, OUT), font);
  fs.writeFileSync(path.join(root, LIST), chars + '\n');
  console.log([...chars].length + ' characters, ' + font.length + ' bytes -> ' + OUT);
}

module.exports = { gameChars, LIST };
if (require.main === module) build().catch(err => { console.error(err.message); process.exit(1); });
