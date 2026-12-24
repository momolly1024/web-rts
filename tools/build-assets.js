// 下載 3D 素材並打包成 js/assets/*.js（base64），讓 file:// 開啟時也能載入。
// 只在更換素材時執行，遊戲本身不需要建置：node tools/build-assets.js [快取目錄]
// 來源與授權見 js/assets/CREDITS.md。
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const CACHE = process.argv.slice(2).find(a => a !== '--record') || path.join(os.tmpdir(), 'web-rts-assets');
const KAYKIT = 'https://raw.githubusercontent.com/KayKit-Game-Assets/';
// 每個下載檔的 SHA-256；不符就中止。換素材時加 --record 重新記錄並檢查 diff
const LOCK = path.join(__dirname, 'assets.lock.json');
const RECORD = process.argv.includes('--record');
const hashes = fs.existsSync(LOCK) ? JSON.parse(fs.readFileSync(LOCK, 'utf8')) : {};
const HEX = KAYKIT + 'KayKit-Medieval-Hexagon-Pack-1.0/84fa4e91af6a88989be7c99e0891cede11f2ca38/addons/kaykit_medieval_hexagon_pack/';
const CHARS = KAYKIT + 'KayKit-Character-Pack-Adventures-1.0/672074b73ba276876a19e8816ecdc5241817ab47/addons/kaykit_character_pack_adventures/';
const PIZZA = 'https://static.poly.pizza/';
const THREE = 'https://cdn.jsdelivr.net/npm/three@0.147.0/';

const characters = ['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded'];
const CHARACTER_ANIMS = [
  'Idle', 'Walking_A', 'Running_A', '1H_Melee_Attack_Chop', '1H_Melee_Attack_Stab', '2H_Melee_Attack_Chop',
  '1H_Ranged_Shoot', '2H_Ranged_Shoot', 'Throw', 'Spellcasting', 'Interact', 'Death_A', 'Sit_Chair_Idle'
];
const animals = {
  sheep: 'd42145b6-ae20-48cd-ba36-63b03f901c32',
  deer: 'a9c69fbc-bf7c-4585-9a49-a82e0be1ac6b',
  horse: 'd37dbc87-ca61-4b2c-a2da-d2f0c4240bef',
  boar: '6277c120-ea5c-405d-9614-0d3d7e0b829d'
};
const ANIMAL_ANIMS = ['Idle', 'Walk', 'Gallop', 'Run', 'Death', 'Eating', 'Idle_Eating'];

const teamBuildings = ['archeryrange', 'barracks', 'blacksmith', 'castle', 'church', 'home_A', 'home_B',
  'lumbermill', 'market', 'mine', 'tavern', 'tower_A', 'tower_B', 'tower_base', 'tower_catapult', 'well', 'windmill'];
const props = {
  'buildings/neutral': ['building_grain', 'building_scaffolding', 'building_stage_A', 'building_stage_B',
    'building_stage_C', 'building_destroyed', 'fence_wood_straight', 'projectile_catapult'],
  'decoration/nature': ['tree_single_A', 'tree_single_B', 'rock_single_A', 'rock_single_C', 'rock_single_E',
    'waterlily_A', 'waterplant_A', 'hill_single_A', 'mountain_A_grass_trees'],
  'decoration/props': ['barrel', 'crate_A_big', 'sack', 'resource_lumber', 'resource_stone', 'target',
    'weaponrack', 'wheelbarrow', 'tent', 'flag_blue', 'flag_red']
};

async function download(url, name) {
  const file = path.join(CACHE, name);
  let data;
  if (fs.existsSync(file)) data = fs.readFileSync(file);
  else {
    const res = await fetch(url, { headers: { 'User-Agent': 'asset-fetch' } });
    if (!res.ok) throw new Error(res.status + ' ' + url);
    data = Buffer.from(await res.arrayBuffer());
  }
  const hash = crypto.createHash('sha256').update(data).digest('hex');
  if (RECORD) hashes[name] = hash;
  else if (hashes[name] !== hash) {
    throw new Error((hashes[name] ? '雜湊不符' : '沒有記錄雜湊（先用 --record）') + '：' + name + ' ' + url);
  }
  fs.writeFileSync(file, data);
  return data;
}

function readGlb(buf) {
  const jsonLength = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLength).toString('utf8'));
  return { json, bin: buf.slice(20 + jsonLength + 8) };
}

function writeGlb(json, bin) {
  let text = Buffer.from(JSON.stringify(json), 'utf8');
  text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 0x20)]);
  const body = Buffer.concat([bin, Buffer.alloc((4 - bin.length % 4) % 4)]);
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(28 + text.length + body.length, 8);
  head.writeUInt32LE(text.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(body.length, 0);
  binHead.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, text, binHead, body]);
}

// 只留要用的動畫，並丟掉沒人參照的資料，角色檔才不會有好幾 MB
function prune(buf, keep) {
  const { json, bin } = readGlb(buf);
  const seen = new Set();
  json.animations = (json.animations || []).filter(a => {
    const name = a.name.split('|').pop();
    if (!keep.includes(name) || seen.has(name)) return false;
    seen.add(name);
    a.name = name;
    return true;
  });
  const accessorMap = new Map(), accessors = [], viewMap = new Map(), views = [], chunks = [];
  let length = 0;
  function view(i) {
    if (!viewMap.has(i)) {
      const v = Object.assign({}, json.bufferViews[i]);
      const data = bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
      const pad = Buffer.alloc((4 - data.length % 4) % 4);
      v.byteOffset = length;
      length += data.length + pad.length;
      chunks.push(data, pad);
      viewMap.set(i, views.push(v) - 1);
    }
    return viewMap.get(i);
  }
  function accessor(i) {
    if (!accessorMap.has(i)) {
      const a = Object.assign({}, json.accessors[i]);
      if (a.bufferView !== undefined) a.bufferView = view(a.bufferView);
      accessorMap.set(i, accessors.push(a) - 1);
    }
    return accessorMap.get(i);
  }
  for (const mesh of json.meshes) {
    for (const p of mesh.primitives) {
      for (const k of Object.keys(p.attributes)) p.attributes[k] = accessor(p.attributes[k]);
      if (p.indices !== undefined) p.indices = accessor(p.indices);
    }
  }
  for (const skin of json.skins || []) {
    if (skin.inverseBindMatrices !== undefined) skin.inverseBindMatrices = accessor(skin.inverseBindMatrices);
  }
  for (const a of json.animations) {
    const used = [...new Set(a.channels.map(c => c.sampler))];
    a.samplers = used.map(i => {
      const s = a.samplers[i];
      return Object.assign({}, s, { input: accessor(s.input), output: accessor(s.output) });
    });
    a.channels.forEach(c => { c.sampler = used.indexOf(c.sampler); });
  }
  for (const image of json.images || []) {
    if (image.bufferView !== undefined) image.bufferView = view(image.bufferView);
  }
  json.accessors = accessors;
  json.bufferViews = views;
  json.buffers = [{ byteLength: length }];
  return writeGlb(json, Buffer.concat(chunks));
}

// .gltf + .bin → 單一 JSON（貼圖拿掉：同一包共用一張色盤，執行時自己套）
async function hexModel(folder, name) {
  const gltf = JSON.parse(await download(HEX + 'Assets/gltf/' + folder + '/' + name + '.gltf', name + '.gltf'));
  const bin = await download(HEX + 'Assets/gltf/' + folder + '/' + gltf.buffers[0].uri, name + '.bin');
  gltf.buffers[0].uri = 'data:application/octet-stream;base64,' + bin.toString('base64');
  delete gltf.images;
  delete gltf.textures;
  delete gltf.samplers;
  (gltf.materials || []).forEach(m => { m.pbrMetallicRoughness = { metallicFactor: 0 }; });
  return JSON.stringify(gltf);
}

function emit(file, entries) {
  const lines = ['// 由 tools/build-assets.js 產生，請勿手改。授權見 CREDITS.md。',
    '(function () {', '  var RTS = globalThis.RTS || (globalThis.RTS = {});',
    '  var a = RTS.assetData || (RTS.assetData = {});'];
  for (const [key, value] of Object.entries(entries)) lines.push('  a[' + JSON.stringify(key) + '] = ' + JSON.stringify(value) + ';');
  lines.push('})();', '');
  fs.writeFileSync(path.join(ROOT, 'js', 'assets', file), lines.join('\n'));
  console.log(file, (fs.statSync(path.join(ROOT, 'js', 'assets', file)).size / 1024).toFixed(0) + ' KB');
}

async function main() {
  fs.mkdirSync(CACHE, { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'js', 'assets'), { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'js', 'vendor'), { recursive: true });

  for (const [from, to] of [['build/three.min.js', 'three.min.js'], ['examples/js/loaders/GLTFLoader.js', 'GLTFLoader.js'],
    ['examples/js/utils/SkeletonUtils.js', 'SkeletonUtils.js'], ['LICENSE', 'three-LICENSE.txt']]) {
    fs.writeFileSync(path.join(ROOT, 'js', 'vendor', to), await download(THREE + from, to));
  }

  const buildings = {};
  buildings.atlas = 'data:image/png;base64,' +
    (await download(HEX + 'Textures/hexagons_medieval.png', 'atlas.png')).toString('base64');
  for (const color of ['blue', 'red']) {
    for (const name of teamBuildings) {
      buildings['building_' + name + '_' + color] = await hexModel('buildings/' + color, 'building_' + name + '_' + color);
    }
  }
  emit('buildings.js', buildings);

  const scenery = {};
  for (const [folder, names] of Object.entries(props)) {
    for (const name of names) scenery[name] = await hexModel(folder, name);
  }
  emit('props.js', scenery);

  for (const name of characters) {
    const glb = prune(await download(CHARS + 'Characters/gltf/' + name + '.glb', name + '.glb'), CHARACTER_ANIMS);
    emit('char-' + name.toLowerCase().replace('_', '-') + '.js', { [name]: glb.toString('base64') });
  }
  const beasts = {};
  for (const [name, id] of Object.entries(animals)) {
    beasts[name] = prune(await download(PIZZA + id + '.glb', name + '.glb'), ANIMAL_ANIMS).toString('base64');
  }
  emit('animals.js', beasts);

  for (const [url, name] of [[HEX + 'LICENSE.txt', 'LICENSE-kaykit-hexagon.txt'], [CHARS + 'LICENSE.txt', 'LICENSE-kaykit-characters.txt']]) {
    fs.writeFileSync(path.join(ROOT, 'js', 'assets', name), await download(url, name));
  }
  if (RECORD) fs.writeFileSync(LOCK, JSON.stringify(hashes, null, 2) + '\n');
}

main().catch(err => { console.error(err); process.exit(1); });
