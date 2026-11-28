// 多選時的左下角摘要：每種單位一個「圖示 ×數量」小標籤，排成多欄，不必捲動。
(function () {
  'use strict';
  var RTS = globalThis.RTS || (globalThis.RTS = {});

  var SIZE = 22;         // 圖示邊長（CSS 像素）

  // 單位或動物的圖示：沿用戰場上的圖形，騎兵與攻城槌較寬所以縮小一點
  function icon(doc, type, color) {
    var canvas = doc.createElement('canvas'), ratio = globalThis.devicePixelRatio || 1;
    canvas.width = canvas.height = Math.round(SIZE * ratio);
    canvas.setAttribute('aria-hidden', 'true');
    var ctx = canvas.getContext('2d'), def = RTS.data.units[type];
    var wide = def && (def.armorType === 'cavalry' || def.armorType === 'siege');
    ctx.scale(ratio, ratio);
    ctx.translate(SIZE * 0.5, SIZE * 0.7);
    var scale = SIZE * (wide ? 0.78 : 0.95);
    ctx.scale(scale, scale);
    ctx.lineWidth = 1 / scale;     // 圖形以格為單位描述，外框線要換回 1 像素
    if (def) RTS.sprites.units[type](ctx, color, 0, null, false);
    else RTS.sprites.animals[type](ctx, color.color);
    return canvas;
  }

  // box：放標籤的元素；回傳 update(groups, color)，groups 為 null 時清空
  function create(box) {
    var signature = '';
    return function update(groups, color) {
      var next = groups ? color.color + JSON.stringify(groups) : '';
      if (next === signature) return;
      signature = next;
      box.textContent = '';
      (groups || []).forEach(function (g) {
        var doc = box.ownerDocument, chip = doc.createElement('span');
        chip.className = 'chip';
        chip.title = g.label;
        chip.setAttribute('aria-label', g.label);
        chip.appendChild(icon(doc, g.type, color));
        var count = doc.createElement('b');
        count.textContent = '×' + g.count;
        chip.appendChild(count);
        box.appendChild(chip);
      });
    };
  }

  RTS.selectionChips = { create: create };
})();
