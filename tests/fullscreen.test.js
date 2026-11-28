// 全螢幕按鈕：用假的 document 驗證切換邏輯
'use strict';
const assert = require('assert');
const path = require('path');
const { RTS, root, scripts } = require('./helpers');

scripts.filter(s => /view\/fullscreen\.js$/.test(s)).forEach(s => require(path.join(root, s)));

function fake(prefix) {
  const names = prefix
    ? { enabled: 'webkitFullscreenEnabled', element: 'webkitFullscreenElement', enter: 'webkitRequestFullscreen', exit: 'webkitExitFullscreen' }
    : { enabled: 'fullscreenEnabled', element: 'fullscreenElement', enter: 'requestFullscreen', exit: 'exitFullscreen' };
  const doc = { [names.enabled]: true, [names.element]: null, documentElement: {} };
  doc.documentElement[names.enter] = function () { assert.strictEqual(this, doc.documentElement); doc[names.element] = this; };
  doc[names.exit] = function () { assert.strictEqual(this, doc); doc[names.element] = null; };
  return doc;
}

test('全螢幕：按一下進入、再按離開（含 Safari 前綴）', () => {
  for (const prefix of [false, true]) {
    const doc = fake(prefix);
    assert.ok(RTS.fullscreen.supported(doc));
    assert.ok(!RTS.fullscreen.active(doc));
    RTS.fullscreen.toggle(doc);
    assert.ok(RTS.fullscreen.active(doc));
    RTS.fullscreen.toggle(doc);
    assert.ok(!RTS.fullscreen.active(doc));
  }
});

test('全螢幕：不支援時回報不支援，切換不出錯；被拒絕也不丟例外', () => {
  const none = { documentElement: {} };
  assert.ok(!RTS.fullscreen.supported(none));
  RTS.fullscreen.toggle(none);
  let caught = false;
  RTS.fullscreen.toggle({ documentElement: { requestFullscreen: () => ({ catch: () => { caught = true; } }) } });
  assert.ok(caught);
});

test('全螢幕：按鈕兩種語言都有文字', () => {
  const before = RTS.i18n.current();
  for (let i = 0; i < 2; i++) {
    for (const key of ['hud.fullscreen', 'hud.exitFullscreen']) assert.notStrictEqual(RTS.i18n.t(key), key);
    RTS.i18n.toggle();
  }
  assert.strictEqual(RTS.i18n.current(), before);
});
