/* DenahKu — editor denah lantai (tanpa dependensi, bekerja offline).
   Satuan internal: sentimeter (cm). Rotasi dalam derajat, searah jarum jam.
   Arah "depan" objek (kamera, orang, lampu sorot) = sumbu -Y lokal (ke atas saat rotasi 0°). */
(() => {
'use strict';

// ============ Utilitas ============
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rad = d => d * Math.PI / 180;
const deg = r => r * 180 / Math.PI;
const r1 = v => Math.round(v * 10) / 10;
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d = 2) => Number(v).toFixed(d).replace('.', ',');
const fmtM = cm => num(cm / 100) + ' m';
const fmtM2 = cm2 => num(cm2 / 10000) + ' m²';
const normDeg = a => ((a % 360) + 540) % 360 - 180;

// ============ Konstanta ============
const ACC = '#F5A524', INK = '#0B0B0B', PAPER = '#FFFFFF';
const SNAP = 10;
const SENSORS = { s35: { name: 'Super 35', w: 24.89 }, ff: { name: 'Full Frame', w: 36 }, m43: { name: 'Micro 4/3', w: 17.3 } };
// Bodi kamera: [nama, sensor, label singkat]
const BODIES = { fx30: ['Sony FX30', 's35', 'FX30'], fx3: ['Sony FX3', 'ff', 'FX3'] };
const bodyOf = it => BODIES[it.body] ? it.body : 'fx30';
const sensorW = sn => (SENSORS[sn] || SENSORS.s35).w;
const fovOf = (f, sn) => deg(2 * Math.atan(sensorW(sn) / (2 * f)));
// Warna kerucut kamera menurut sudut pandang horizontal (lensa + sensor)
const LENS_BANDS = [[75, 'Ultra wide', '#8B5CF6'], [48, 'Wide', '#2F80ED'], [32, 'Normal', '#1FA463'], [18, 'Tele', '#F5A524'], [0, 'Tele panjang', '#E5484D']];
const lensBand = (f, sn) => { const a = fovOf(f, sn); return LENS_BANDS.find(b => a >= b[0]); };
const lensOf = (fov, sn) => sensorW(sn) / (2 * Math.tan(rad(fov / 2)));
const frameW = (f, dist, sn) => 2 * dist * Math.tan(rad(fovOf(f, sn) / 2));
const SHOT_SIZES = [['EWS', 'Extreme Wide Shot'], ['WS', 'Wide Shot'], ['FS', 'Full Shot'], ['MLS', 'Medium Long Shot'], ['MS', 'Medium Shot'], ['MCU', 'Medium Close Up'], ['CU', 'Close Up'], ['ECU', 'Extreme Close Up'], ['OTS', 'Over the Shoulder'], ['POV', 'Point of View'], ['INS', 'Insert']];
const MOVES = ['Statis', 'Pan', 'Tilt', 'Dolly In', 'Dolly Out', 'Tracking', 'Crane Naik', 'Crane Turun', 'Handheld', 'Zoom In', 'Zoom Out', 'Orbit', 'Whip Pan'];
const RIGS = { tripod: 'Tripod', dolly: 'Dolly', gimbal: 'Gimbal', handheld: 'Handheld (bahu)', crane: 'Crane / Jib', drone: 'Drone' };
const LIGHT_KINDS = { cob: 'COB (Aputure / amaran)', fresnel: 'Fresnel', hmi: 'HMI', softbox: 'Softbox', led: 'Panel LED', tube: 'Tube LED', mini: 'Mini LED', practical: 'Lampu praktikal' };
const MODIFIERS = { reflector: ['Reflektor standar', 55], dome: ['Light Dome (softbox)', 90], lantern: ['Lantern', 0], fresnel: ['Fresnel 2X', 30], spot: ['Spotlight Mount', 26], none: ['Tanpa modifier', 120] };
const CITIES = { jakarta: ['Jakarta', -6.2, 106.85, 7], bandung: ['Bandung', -6.91, 107.61, 7], bogor: ['Bogor', -6.6, 106.8, 7], yogyakarta: ['Yogyakarta', -7.8, 110.36, 7], semarang: ['Semarang', -6.97, 110.42, 7], surabaya: ['Surabaya', -7.25, 112.75, 7], malang: ['Malang', -7.98, 112.63, 7], medan: ['Medan', 3.59, 98.67, 7], padang: ['Padang', -0.95, 100.35, 7], palembang: ['Palembang', -2.98, 104.75, 7], pontianak: ['Pontianak', -0.03, 109.33, 7], denpasar: ['Denpasar (Bali)', -8.65, 115.22, 8], lombok: ['Mataram (Lombok)', -8.58, 116.12, 8], makassar: ['Makassar', -5.15, 119.43, 8], manado: ['Manado', 1.47, 124.84, 8], labuanbajo: ['Labuan Bajo', -8.5, 119.89, 8], ambon: ['Ambon', -3.7, 128.18, 9], jayapura: ['Jayapura', -2.53, 140.72, 9] };
const LENSES = [12, 18, 24, 35, 50, 85, 135];

const TYPE_NAMES = { room: 'Ruangan', wall: 'Dinding', door: 'Pintu', window: 'Jendela', furn: 'Furnitur', camera: 'Kamera', light: 'Lampu', person: 'Aktor / Kru', text: 'Teks', note: 'Catatan', comment: 'Komentar', measure: 'Ukuran', line: 'Garis', pen: 'Coretan', shape: 'Bentuk' };
const CAT_OF = { room: 'struktur', wall: 'struktur', door: 'struktur', window: 'struktur', furn: 'furnitur', camera: 'kamera', light: 'kamera', person: 'kamera', text: 'catatan', note: 'catatan', line: 'catatan', pen: 'catatan', shape: 'catatan', measure: 'catatan', comment: 'komentar' };
const CAT_LABELS = { struktur: 'Dinding, ruangan, pintu & jendela', furnitur: 'Furnitur & barang', kamera: 'Kamera, lampu, aktor & kru', catatan: 'Teks, catatan, ukuran & gambar', komentar: 'Komentar' };
const POINT_TYPES = new Set(['wall', 'measure', 'line']);
const isPoint = it => POINT_TYPES.has(it.type);
const LAYER = { room: 0, wall: 1, shape: 2, furn: 3, door: 4, window: 4, light: 5, person: 6, camera: 6, line: 7, pen: 7, text: 8, note: 8, measure: 9, comment: 10 };
const layerOf = it => (it.type === 'furn' && it.shape === 'rug') ? 2 : (LAYER[it.type] ?? 5);

// ============ Pustaka objek (ukuran nyata, cm) ============
const LIB = [
  { cat: 'Kamera', items: [
    { name: 'Kamera Tripod', type: 'camera', rig: 'tripod' },
    { name: 'Kamera Dolly', type: 'camera', rig: 'dolly' },
    { name: 'Kamera Gimbal', type: 'camera', rig: 'gimbal' },
    { name: 'Kamera Handheld', type: 'camera', rig: 'handheld' },
    { name: 'Kamera Crane / Jib', type: 'camera', rig: 'crane' },
    { name: 'Drone', type: 'camera', rig: 'drone' },
    { name: 'Rel Dolly', shape: 'track', w: 300, h: 62 },
    { name: 'Monitor Sutradara', shape: 'monitor', w: 70, h: 60 },
  ]},
  { cat: 'Lampu & Grip', items: [
    { name: 'Fresnel 650W', type: 'light', kind: 'fresnel', angle: 35, range: 450, watt: 650, kelvin: 3200 },
    { name: 'HMI 1.8K', type: 'light', kind: 'hmi', angle: 30, range: 900, watt: 1800, kelvin: 5600 },
    { name: 'Softbox', type: 'light', kind: 'softbox', angle: 90, range: 350, watt: 300, kelvin: 5600 },
    { name: 'Panel LED', type: 'light', kind: 'led', angle: 60, range: 400, watt: 200, kelvin: 5600 },
    { name: 'Tube LED', type: 'light', kind: 'tube', angle: 120, range: 250, watt: 30, kelvin: 3200 },
    { name: 'Lampu Praktikal', type: 'light', kind: 'practical', angle: 0, range: 200, watt: 60, kelvin: 2700 },
    { name: 'Aputure LS 600d Pro', type: 'light', kind: 'cob', mod: 'reflector', angle: 55, range: 900, watt: 600, kelvin: 5600 },
    { name: 'Aputure LS 600x Pro', type: 'light', kind: 'cob', mod: 'reflector', angle: 55, range: 850, watt: 600, kelvin: 4300 },
    { name: 'Aputure LS 300X', type: 'light', kind: 'cob', mod: 'reflector', angle: 55, range: 700, watt: 350, kelvin: 4300 },
    { name: 'Aputure LS 120d II', type: 'light', kind: 'cob', mod: 'reflector', angle: 55, range: 550, watt: 180, kelvin: 5500 },
    { name: 'amaran 200d', type: 'light', kind: 'cob', mod: 'reflector', angle: 55, range: 550, watt: 200, kelvin: 5600 },
    { name: 'LS 600d + Light Dome II', type: 'light', kind: 'cob', mod: 'dome', angle: 90, range: 500, watt: 600, kelvin: 5600 },
    { name: 'LS 300X + Lantern', type: 'light', kind: 'cob', mod: 'lantern', angle: 0, range: 350, watt: 350, kelvin: 4300 },
    { name: 'LS 600d + Fresnel 2X', type: 'light', kind: 'cob', mod: 'fresnel', angle: 30, range: 1100, watt: 600, kelvin: 5600 },
    { name: 'LS 600d + Spotlight', type: 'light', kind: 'cob', mod: 'spot', angle: 26, range: 900, watt: 600, kelvin: 5600 },
    { name: 'Aputure Nova P300c', type: 'light', kind: 'led', angle: 100, range: 450, watt: 300, kelvin: 5600 },
    { name: 'Aputure MT Pro', type: 'light', kind: 'tube', angle: 120, range: 150, watt: 8, kelvin: 3200 },
    { name: 'Aputure MC', type: 'light', kind: 'mini', angle: 110, range: 120, watt: 5, kelvin: 3200 },
    { name: 'Reflektor', shape: 'reflector', w: 100, h: 10 },
    { name: 'Flag / Floppy', shape: 'flag', w: 120, h: 8 },
    { name: 'Frame Difusi', shape: 'diffusion', w: 180, h: 10 },
    { name: 'C-Stand', shape: 'cstand', w: 90, h: 90 },
  ]},
  { cat: 'Aktor & Kru', items: [
    { name: 'Aktor', type: 'person', role: 'actor' },
    { name: 'Kru', type: 'person', role: 'crew' },
    { name: 'Kursi Sutradara', shape: 'dirchair', w: 55, h: 50 },
    { name: 'Boom Mic', shape: 'boom', w: 24, h: 260 },
    { name: 'Apple Box', shape: 'applebox', w: 50, h: 30 },
    { name: 'Clapperboard', shape: 'slate', w: 30, h: 26 },
  ]},
  { cat: 'Struktur', items: [
    { name: 'Pintu', type: 'door', w: 90 },
    { name: 'Pintu Ganda', type: 'door', w: 160, double: true },
    { name: 'Pintu Geser', type: 'door', w: 180, sliding: true },
    { name: 'Jendela', type: 'window', w: 120, h: 15 },
    { name: 'Jendela Lebar', type: 'window', w: 220, h: 15 },
    { name: 'Tangga', shape: 'stairs', w: 100, h: 300 },
    { name: 'Kolom', shape: 'column', w: 40, h: 40 },
    { name: 'Partisi', shape: 'column', w: 150, h: 8 },
  ]},
  { cat: 'Properti: Kafe & Toko', items: [
    { name: 'Meja Kasir', shape: 'counter', w: 150, h: 60 },
    { name: 'Meja Bar', shape: 'counter', w: 300, h: 60 },
    { name: 'Etalase Kaca', shape: 'glass', w: 120, h: 50 },
    { name: 'Rak Display', shape: 'shelf', w: 120, h: 40 },
    { name: 'Rak Gondola', shape: 'shelf', w: 180, h: 90 },
    { name: 'Meja Bundar', shape: 'roundtable', w: 70, h: 70 },
    { name: 'Meja 2 Orang', shape: 'table', w: 70, h: 70 },
    { name: 'Meja 4 Orang', shape: 'table', w: 120, h: 80 },
    { name: 'Kursi', shape: 'chair', w: 45, h: 45 },
    { name: 'Stool Bar', shape: 'stool', w: 38, h: 38 },
    { name: 'Mesin Kopi', shape: 'machine', w: 60, h: 50 },
    { name: 'Kulkas Display', shape: 'fridge', w: 70, h: 70 },
  ]},
  { cat: 'Properti: Rumah', items: [
    { name: 'Sofa', shape: 'sofa', w: 210, h: 90 },
    { name: 'Kasur Double', shape: 'bed', w: 160, h: 200 },
    { name: 'Kasur Single', shape: 'bed', w: 90, h: 200 },
    { name: 'Lemari Pakaian', shape: 'cabinet', w: 120, h: 60 },
    { name: 'Meja Makan', shape: 'table', w: 180, h: 90 },
    { name: 'Meja TV', shape: 'tvstand', w: 160, h: 45 },
    { name: 'Televisi', shape: 'tv', w: 120, h: 10 },
    { name: 'Kompor', shape: 'stove', w: 90, h: 60 },
    { name: 'Bak Cuci Piring', shape: 'sink', w: 100, h: 60 },
    { name: 'Kulkas', shape: 'fridge', w: 70, h: 70 },
    { name: 'Kloset', shape: 'toilet', w: 40, h: 65 },
    { name: 'Wastafel', shape: 'sink', w: 55, h: 45 },
    { name: 'Shower', shape: 'shower', w: 90, h: 90 },
    { name: 'Bathtub', shape: 'tub', w: 170, h: 75 },
  ]},
  { cat: 'Properti: Kantor', items: [
    { name: 'Meja Kerja', shape: 'desk', w: 140, h: 70 },
    { name: 'Kursi Kantor', shape: 'officechair', w: 62, h: 62 },
    { name: 'Meja Rapat', shape: 'table', w: 240, h: 110 },
    { name: 'Lemari Arsip', shape: 'cabinet', w: 90, h: 45 },
    { name: 'Rak Buku', shape: 'shelf', w: 100, h: 35 },
    { name: 'Meja Resepsionis', shape: 'counter', w: 200, h: 70 },
  ]},
  { cat: 'Dekorasi', items: [
    { name: 'Tanaman', shape: 'plant', w: 50, h: 50 },
    { name: 'Tanaman Besar', shape: 'plant', w: 90, h: 90 },
    { name: 'Karpet', shape: 'rug', w: 200, h: 150 },
  ]},
  { cat: 'Kendaraan', items: [
    { name: 'Mobil Sedan', shape: 'car', w: 180, h: 460 },
    { name: 'Mobil SUV', shape: 'suv', w: 190, h: 475 },
    { name: 'Van / Minibus', shape: 'van', w: 185, h: 470 },
    { name: 'Motor Sport', shape: 'moto', w: 75, h: 205 },
    { name: 'Motor Matic', shape: 'scooter', w: 68, h: 185 },
    { name: 'Sepeda', shape: 'bicycle', w: 58, h: 175 },
  ]},
];
const DEFS = {};
LIB.forEach((c, ci) => c.items.forEach((d, i) => { d.key = ci + '-' + i; DEFS[d.key] = d; }));
const CAMERA_DEF = DEFS['0-0'];

// ============ State ============
let proj = null;
const scene = () => proj.scenes.find(s => s.id === proj.active) || proj.scenes[0];
const V = { x: 0, y: 0, z: 0.5 };
const st = {
  tool: 'select', drawSub: 'pen', drawColor: INK, placing: null, sel: new Set(),
  grid: true, snap: true, fov: true, labels: true, hidden: new Set(),
  drag: null, space: false, sKey: false, temp: null, chain: null, cursor: { x: 0, y: 0 },
  clip: null, libCat: 0, libQ: '', openFold: new Set(),
};
let undoStack = [], redoStack = [];

const svg = $('#svg'), world = $('#world'), bgG = $('#bgLayer'), gridR = $('#gridRect'),
  itemsG = $('#items'), overG = $('#overlay'), stage = $('#stage'), propsEl = $('#props');

// ============ Penyimpanan (localStorage) ============
const IDX = 'denahku.index', PK = id => 'denahku.p.' + id, LAST = 'denahku.last';
const readIndex = () => { try { return JSON.parse(localStorage.getItem(IDX)) || []; } catch { return []; } };
const loadProject = id => { try { return JSON.parse(localStorage.getItem(PK(id))); } catch { return null; } };
function storeProject(p) {
  p.updated = Date.now();
  localStorage.setItem(PK(p.id), JSON.stringify(p));
  const list = readIndex().filter(x => x.id !== p.id);
  list.unshift({ id: p.id, name: p.name, updated: p.updated, scenes: p.scenes.length, items: p.scenes.reduce((n, s) => n + s.items.length, 0) });
  localStorage.setItem(IDX, JSON.stringify(list));
  localStorage.setItem(LAST, p.id);
}
function removeProject(id) {
  localStorage.removeItem(PK(id));
  localStorage.setItem(IDX, JSON.stringify(readIndex().filter(x => x.id !== id)));
}
let saveT = null;
function scheduleSave() {
  setSave('Menyimpan…');
  clearTimeout(saveT);
  saveT = setTimeout(saveNow, 350);
}
function saveNow() {
  clearTimeout(saveT);
  try { storeProject(proj); setSave('Tersimpan'); }
  catch (e) { setSave('Gagal menyimpan — memori browser penuh (perkecil gambar latar)', true); }
}
function setSave(t, err) { const el = $('#saveState'); el.title = t; el.classList.toggle('err', !!err); el.classList.toggle('busy', !err && t !== 'Tersimpan'); }

const newScene = name => ({ id: uid(), name, items: [], bg: null });
function newProject(name) {
  const s = newScene('ADEGAN 1 — INT. LOKASI - SIANG');
  return { id: uid(), name: name || 'Proyek tanpa nama', created: Date.now(), updated: Date.now(), active: s.id, scenes: [s] };
}

// ============ Undo / Redo ============
function snapshot() {
  const sc = scene();
  undoStack.push({ sid: sc.id, items: JSON.stringify(sc.items) });
  if (undoStack.length > 200) undoStack.shift();
  redoStack = [];
}
function restoreFrom(from, to) {
  const s = from.pop(); if (!s) return;
  const sc = proj.scenes.find(x => x.id === s.sid);
  if (!sc) return restoreFrom(from, to);
  to.push({ sid: sc.id, items: JSON.stringify(sc.items) });
  sc.items = JSON.parse(s.items);
  if (proj.active !== sc.id) { proj.active = sc.id; renderScenes(); }
  st.sel = new Set([...st.sel].filter(id => sc.items.some(i => i.id === id)));
  changed();
}
const undo = () => restoreFrom(undoStack, redoStack);
const redo = () => restoreFrom(redoStack, undoStack);

// ============ Data helper ============
const byId = id => scene().items.find(i => i.id === id);
const selItems = () => scene().items.filter(i => st.sel.has(i.id));
const visibleItems = (sc = scene()) => sc.items.filter(it => !st.hidden.has(CAT_OF[it.type]));
const sortByLayer = list => list.map((it, i) => [it, i]).sort((a, b) => layerOf(a[0]) - layerOf(b[0]) || a[1] - b[1]).map(x => x[0]);
const segLen = it => Math.hypot(it.x2 - it.x1, it.y2 - it.y1);
const roomArea = it => Math.max(0, it.w - (it.t ?? 15)) * Math.max(0, it.h - (it.t ?? 15));
function nextCamName() {
  if (!proj) return 'Kamera A';
  const used = new Set(scene().items.filter(i => i.type === 'camera').map(i => i.label));
  for (let i = 0; i < 26; i++) { const n = 'Kamera ' + String.fromCharCode(65 + i); if (!used.has(n)) return n; }
  return 'Kamera ' + (used.size + 1);
}
function camLetter(it) { const m = /kamera\s+(\S+)/i.exec(it.label || ''); return (m ? m[1] : (it.label || '?')).slice(0, 2).toUpperCase(); }
function nextName(type, base) {
  if (!proj) return base;
  const n = scene().items.filter(i => i.type === type).length + 1;
  return `${base} ${n}`;
}
function groupIds(it) {
  return it.groupId ? scene().items.filter(x => x.groupId === it.groupId).map(x => x.id) : [it.id];
}
function commentNums(sc = scene()) {
  const m = {}; let n = 0;
  sc.items.forEach(it => { if (it.type === 'comment') m[it.id] = ++n; });
  return m;
}
const kOf = Z => Math.max(1, 0.6 / Z);   // faktor skala simbol kecil agar tetap terbaca saat zoom jauh

function textLines(it) { return String(it.text || 'Teks').split('\n'); }
function dims(it, Z = V.z) {
  const k = kOf(Z);
  switch (it.type) {
    case 'camera': return { w: 46 * k, h: 80 * k };
    case 'light': return { w: 40 * k, h: 40 * k };
    case 'person': return { w: 54 * k, h: 40 * k };
    case 'text': { const L = textLines(it); return { w: Math.max(...L.map(l => l.length), 1) * it.size * 0.56, h: L.length * it.size * 1.25 }; }
    case 'door': return { w: it.w, h: Math.max(it.h ?? 20, it.sliding ? 10 : 0) };
    default: return { w: it.w || 0, h: it.h || 0 };
  }
}
function corners(it, Z) {
  const { w, h } = dims(it, Z), a = rad(it.rot || 0), c = Math.cos(a), s = Math.sin(a);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => ({ x: it.x + x * c - y * s, y: it.y + x * s + y * c }));
}
function boxOf(pts) {
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
function bbox(it, Z = V.z) {
  if (isPoint(it)) {
    const p = it.type === 'wall' ? (it.t ?? 15) / 2 : 0;
    const b = boxOf([{ x: it.x1, y: it.y1 }, { x: it.x2, y: it.y2 }]);
    return { x: b.x - p, y: b.y - p, w: b.w + 2 * p, h: b.h + 2 * p };
  }
  if (it.type === 'pen') return boxOf(it.pts.map(([x, y]) => ({ x, y })));
  if (it.type === 'comment') { const r = 11 / Z; return { x: it.x - r, y: it.y - r * 2.7, w: 2 * r, h: r * 2.7 }; }
  if (it.type === 'door' && !it.sliding) {
    // sertakan busur ayunan
    const w = it.w, f = it.flip ? -1 : 1, reach = it.double ? w / 2 : w, a = rad(it.rot || 0), c = Math.cos(a), s = Math.sin(a);
    const pts = [[-w / 2, 0], [w / 2, 0], [-w / 2, -f * reach], [w / 2, -f * reach]].map(([x, y]) => ({ x: it.x + x * c - y * s, y: it.y + x * s + y * c }));
    return boxOf(pts.concat(corners(it, Z)));
  }
  return boxOf(corners(it, Z));
}
function coneBox(it) {
  if (!(it.type === 'camera' || (it.type === 'light' && it.angle > 0))) {
    if (it.type === 'light') return { x: it.x - it.range, y: it.y - it.range, w: it.range * 2, h: it.range * 2 };
    return null;
  }
  const half = it.type === 'camera' ? fovOf(it.lens, it.sensor) / 2 : it.angle / 2;
  const pts = [{ x: it.x, y: it.y }];
  for (let a = -half; a <= half + 0.01; a += half / 4) {
    const r = rad((it.rot || 0) - 90 + a);
    pts.push({ x: it.x + Math.cos(r) * it.range, y: it.y + Math.sin(r) * it.range });
  }
  return boxOf(pts);
}
const union = (a, b) => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };
const intersects = (a, b) => a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
const normRect = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) });
function movedProps(o, dx, dy) {
  if (isPoint(o)) return { x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy };
  if (o.type === 'pen') return { pts: o.pts.map(([x, y]) => [x + dx, y + dy]) };
  return o.path ? { x: o.x + dx, y: o.y + dy, path: o.path.map(([a, b]) => [r1(a + dx), r1(b + dy)]) } : { x: o.x + dx, y: o.y + dy };
}

// ============ Snap ============
const useSnap = e => st.snap && !(e && e.altKey);
const sn = v => Math.round(v / SNAP) * SNAP;
// Titik pojok yang bisa "mengunci": pojok dalam, tengah & luar dinding/ruangan.
function snapTargets(skip) {
  const pts = [];
  for (const it of scene().items) {
    if (it.id === skip || st.hidden.has(CAT_OF[it.type])) continue;
    if (it.type === 'wall') {
      const t = (it.t ?? 15) / 2, L = segLen(it) || 1, nx = -(it.y2 - it.y1) / L * t, ny = (it.x2 - it.x1) / L * t;
      for (const [x, y] of [[it.x1, it.y1], [it.x2, it.y2]]) pts.push({ x, y }, { x: x + nx, y: y + ny }, { x: x - nx, y: y - ny });
    } else if (it.type === 'room') {
      const t = it.t ?? 15;
      for (const d of [-t / 2, 0, t / 2]) pts.push(...corners({ ...it, w: it.w + 2 * d, h: it.h + 2 * d }));
    } else if (['furn', 'door', 'window', 'shape'].includes(it.type)) {
      pts.push(...corners(it));
    }
  }
  return pts;
}
function snapEdges(skip) {
  const segs = [], quad = c => { for (let i = 0; i < 4; i++) segs.push([c[i], c[(i + 1) % 4]]); };
  for (const it of scene().items) {
    if (it.id === skip || st.hidden.has(CAT_OF[it.type])) continue;
    if (it.type === 'wall') {
      const t = (it.t ?? 15) / 2, L = segLen(it) || 1, nx = -(it.y2 - it.y1) / L * t, ny = (it.x2 - it.x1) / L * t;
      for (const k of [1, -1]) segs.push([{ x: it.x1 + nx * k, y: it.y1 + ny * k }, { x: it.x2 + nx * k, y: it.y2 + ny * k }]);
    } else if (it.type === 'room') {
      const t = it.t ?? 15;
      for (const d of [-t / 2, t / 2]) quad(corners({ ...it, w: it.w + 2 * d, h: it.h + 2 * d }));
    } else if (['furn', 'door', 'window', 'shape'].includes(it.type)) quad(corners(it));
  }
  return segs;
}
function nearestOnSeg(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
  const t = L2 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / L2, 0, 1) : 0;
  return { x: a.x + dx * t, y: a.y + dy * t };
}
const SNAP_PX = 14; // radius magnet pojok, dalam piksel layar
function snapP(p, e, skip) {
  st.snapHint = null;
  if (!useSnap(e)) return { x: r1(p.x), y: r1(p.y) };
  const tol = SNAP_PX / V.z, pts = snapTargets(skip).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
  let best = null, bd = tol;
  for (const q of pts) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = q; } }
  if (best) { st.snapHint = { pt: best }; return { x: r1(best.x), y: r1(best.y) }; }
  // Menempel ke permukaan dinding / sisi barang terdekat
  const sk = skip && byId(skip), wantEdges = st.tool === 'measure' || st.tool === 'wall' || (sk && sk.type === 'measure');
  let eb = null, ed = tol * .8;
  if (wantEdges) for (const [a, b] of snapEdges(skip)) { const q = nearestOnSeg(p, a, b), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < ed) { ed = d; eb = { pt: q, seg: [a, b] }; } }
  if (eb) { st.snapHint = { pt: eb.pt, seg: eb.seg }; return { x: r1(eb.pt.x), y: r1(eb.pt.y) }; }
  // Tidak dekat pojok: sejajarkan X / Y dengan pojok terdekat (garis bantu), selain itu ke grid
  let gx = null, gy = null, dx = tol * .7, dy = tol * .7;
  for (const q of pts) {
    const ax = Math.abs(q.x - p.x), ay = Math.abs(q.y - p.y);
    if (ax < dx - .01) { dx = ax; gx = q; }
    if (ay < dy - .01) { dy = ay; gy = q; }
  }
  const r = { x: gx ? r1(gx.x) : sn(p.x), y: gy ? r1(gy.y) : sn(p.y) };
  if (gx || gy) st.snapHint = { gx, gy, at: r };
  return r;
}
// Garis ukur otomatis lurus (horizontal / vertikal) bila hampir lurus & tidak terkunci di pojok
function axisLock(a, b, e) {
  if (!useSnap(e) || (st.snapHint && st.snapHint.pt)) return b;
  const ang = Math.abs(deg(Math.atan2(b.y - a.y, b.x - a.x))) % 180;
  const r = (ang < 6 || ang > 174) ? { x: b.x, y: a.y } : Math.abs(ang - 90) < 6 ? { x: a.x, y: b.y } : b;
  if (r !== b && st.snapHint) st.snapHint.at = r;
  return r;
}
function snap45(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
  const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return { x: r1(a.x + Math.cos(ang) * L), y: r1(a.y + Math.sin(ang) * L) };
}
function wallSegments() {
  const segs = [];
  for (const it of scene().items) {
    if (it.type === 'wall') segs.push({ a: { x: it.x1, y: it.y1 }, b: { x: it.x2, y: it.y2 }, t: it.t ?? 15 });
    if (it.type === 'room') { const c = corners(it); for (let i = 0; i < 4; i++) segs.push({ a: c[i], b: c[(i + 1) % 4], t: it.t ?? 15 }); }
  }
  return segs;
}
function wallSnap(it) {
  const tol = Math.max(35, 16 / V.z);
  let best = null;
  for (const s of wallSegments()) {
    const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, L2 = dx * dx + dy * dy;
    if (L2 < 1) continue;
    const t = clamp(((it.x - s.a.x) * dx + (it.y - s.a.y) * dy) / L2, 0, 1);
    const px = s.a.x + dx * t, py = s.a.y + dy * t, d = Math.hypot(it.x - px, it.y - py);
    if (d < tol && (!best || d < best.d)) best = { d, x: r1(px), y: r1(py), ang: deg(Math.atan2(dy, dx)), t: s.t };
  }
  if (!best) return null;
  let r = best.ang;
  if (Math.abs(normDeg((it.rot || 0) - (r + 180))) < Math.abs(normDeg((it.rot || 0) - r))) r += 180;
  return { x: best.x, y: best.y, rot: ((Math.round(r) % 360) + 360) % 360, t: best.t };
}
function applyWallSnap(it) {
  const ws = wallSnap(it);
  if (!ws) return;
  it.x = ws.x; it.y = ws.y; it.rot = ws.rot;
  if (it.type === 'door') it.h = ws.t + 6;
  if (it.type === 'window') it.h = ws.t;
}

// ============ Pembuatan objek ============
function makeFromLib(d, x, y) {
  const base = { id: uid(), x, y, rot: 0, label: d.name };
  switch (d.type) {
    case 'door': return { ...base, type: 'door', w: d.w, h: 21, double: !!d.double, sliding: !!d.sliding, flip: false, mirror: false };
    case 'window': return { ...base, type: 'window', w: d.w, h: d.h };
    case 'camera': return { ...base, type: 'camera', rig: d.rig || 'tripod', body: 'fx30', label: nextCamName(), lens: d.rig === 'drone' ? 24 : 35, sensor: 's35', range: d.rig === 'drone' ? 1200 : 700, shot: 'MS', move: d.rig === 'dolly' ? 'Dolly In' : d.rig === 'gimbal' ? 'Tracking' : 'Statis', shotNo: '', notes: '', board: null, path: [] };
    case 'light': return { ...base, type: 'light', kind: d.kind || 'fresnel', mod: d.mod || 'reflector', angle: d.angle, range: d.range || 400, watt: d.watt || 0, kelvin: d.kelvin || 5600, dim: 100, notes: '' };
    case 'person': return { ...base, type: 'person', role: d.role || 'actor', label: d.role === 'crew' ? nextName('person', 'Kru') : 'AKTOR ' + (proj ? scene().items.filter(i => i.type === 'person' && i.role !== 'crew').length + 1 : 1), notes: '', path: [] };
    default: return { ...base, type: 'furn', shape: d.shape, w: d.w, h: d.h };
  }
}

// ============ Render SVG ============
const SK = `stroke="${INK}" stroke-width="1.5" vector-effect="non-scaling-stroke"`;
function T(x, y, str, size, o = {}) {
  const lines = String(str).split('\n');
  const lh = size * 1.25, y0 = y - (lines.length - 1) * lh / 2;
  const halo = o.halo === false ? '' : ` stroke="${o.haloColor || PAPER}" stroke-width="${size * 0.3}" stroke-linejoin="round" paint-order="stroke"`;
  return `<text x="${x}" y="${y0}"${(o.weight || 500) >= 600 ? ' font-family="Inter Tight, Inter, Segoe UI, Arial, sans-serif"' : ''} font-size="${size}" text-anchor="${o.anchor || 'middle'}" dominant-baseline="central" font-weight="${o.weight || 500}" fill="${o.fill || INK}"${halo}${o.pe ? '' : ' pointer-events="none"'}>` +
    lines.map((l, i) => `<tspan x="${x}" dy="${i ? lh : 0}"${i && o.sub ? ` font-weight="500" font-size="${size * 0.85}"` : ''}>${esc(l) || ' '}</tspan>`).join('') + '</text>';
}
function wrap(str, n) {
  const out = [];
  for (const para of String(str || '').split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      if ((line + ' ' + word).trim().length > n && line) { out.push(line); line = word; }
      else line = line ? line + ' ' + word : word;
    }
    out.push(line);
  }
  return out;
}
// ---------- Aset HD: gradasi, bayangan & detail (tampak atas) ----------
const st0 = (o, c, op) => `<stop offset="${o}" stop-color="${c}"${op != null ? ` stop-opacity="${op}"` : ''}/>`;
const LG = (id, stops, dir = 'x1="0" y1="0" x2="1" y2="1"') => `<linearGradient id="${id}" ${dir}>${stops}</linearGradient>`;
const RG = (id, stops, a = 'cx=".5" cy=".5" r=".5"') => `<radialGradient id="${id}" ${a}>${stops}</radialGradient>`;
const DEFS_SVG =
  `<filter id="dk-sh" x="-40%" y="-40%" width="180%" height="180%" color-interpolation-filters="sRGB"><feDropShadow dx="1.6" dy="2.6" stdDeviation="2.2" flood-color="${INK}" flood-opacity=".32"/></filter>` +
  `<filter id="dk-sh2" x="-50%" y="-50%" width="200%" height="200%" color-interpolation-filters="sRGB"><feDropShadow dx=".5" dy=".9" stdDeviation=".7" flood-color="${INK}" flood-opacity=".45"/></filter>` +
  LG('dk-wood', st0(0, '#FCE6BE') + st0(.55, '#F3C77E') + st0(1, '#E0A247')) +
  RG('dk-woodR', st0(0, '#FDEACB') + st0(.6, '#F2C273') + st0(1, '#D9993B'), 'cx=".38" cy=".35" r=".75"') +
  LG('dk-paper', st0(0, '#FFFFFF') + st0(1, '#E3E3E3')) +
  LG('dk-fabric', st0(0, '#F5F5F5') + st0(1, '#CFCFCF'), 'x1="0" y1="0" x2="0" y2="1"') +
  LG('dk-fabricD', st0(0, '#C9C9C9') + st0(1, '#9C9C9C'), 'x1="0" y1="0" x2="0" y2="1"') +
  RG('dk-cushion', st0(0, '#FFFFFF') + st0(.65, '#ECECEC') + st0(1, '#C8C8C8'), 'cx=".5" cy=".4" r=".7"') +
  LG('dk-dark', st0(0, '#555555') + st0(.5, '#222222') + st0(1, '#0B0B0B')) +
  LG('dk-cyl', st0(0, '#0B0B0B') + st0(.28, '#6A6A6A') + st0(.5, '#3A3A3A') + st0(1, '#0B0B0B'), 'x1="0" y1="0" x2="1" y2="0"') +
  LG('dk-cylL', st0(0, '#2A2A2A') + st0(.3, '#9A9A9A') + st0(.55, '#5A5A5A') + st0(1, '#1A1A1A'), 'x1="0" y1="0" x2="1" y2="0"') +
  LG('dk-metal', st0(0, '#FFFFFF') + st0(.45, '#D6D6D6') + st0(.55, '#F2F2F2') + st0(1, '#B8B8B8')) +
  RG('dk-basin', st0(0, '#A0A0A0') + st0(.7, '#CDCDCD') + st0(1, '#EFEFEF'), 'cx=".5" cy=".45" r=".65"') +
  RG('dk-lens', st0(0, '#9A9A9A') + st0(.3, '#303030') + st0(1, '#000000'), 'cx=".38" cy=".32" r=".75"') +
  RG('dk-lamp', st0(0, '#FFFFFF') + st0(.45, '#FFE9BD') + st0(1, ACC)) +
  RG('dk-glow', st0(0, ACC, .55) + st0(1, ACC, 0)) +
  RG('dk-leaf', st0(0, '#FFD98A') + st0(.55, ACC) + st0(1, '#B06E14'), 'cx=".5" cy=".9" r=".9"') +
  RG('dk-hair', st0(0, '#5A5A5A') + st0(1, INK), 'cx=".4" cy=".35" r=".7"') +
  LG('dk-glass', st0(0, '#FFFFFF', .95) + st0(.5, '#FDE9C4', .75) + st0(1, '#F5C46A', .65)) +
  LG('dk-stone', st0(0, '#FCFCFC') + st0(1, '#DCDCDC')) +
  LG('dk-blanket', st0(0, '#F9D38F') + st0(1, '#E39A30'), 'x1="0" y1="0" x2="0" y2="1"') +
  LG('dk-fx', st0(0, '#7C7F83') + st0(1, '#55585C'), 'x1="0" y1="0" x2="0" y2="1"') +
  `<pattern id="dk-gear" width="1.4" height="10" patternUnits="userSpaceOnUse"><rect width="1.4" height="10" fill="#2E2E2E"/><rect width=".6" height="10" fill="#0B0B0B"/></pattern>` +
  `<pattern id="dk-rug" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="20" height="20" fill="#F9D79C"/><path d="M0 10 L10 0 L20 10 L10 20Z" fill="${ACC}" fill-opacity=".45"/><circle cx="10" cy="10" r="2" fill="${INK}" fill-opacity=".3"/></pattern>`;

const O = `stroke="${INK}" stroke-opacity=".75" stroke-width="1.1" vector-effect="non-scaling-stroke"`;
const HL = op => `fill="none" stroke="#FFFFFF" stroke-opacity="${op}" stroke-width="1" vector-effect="non-scaling-stroke"`;
const SH = inner => `<g filter="url(#dk-sh)">${inner}</g>`;

// ============ Kendaraan (tampak atas, depan = atas) ============
const VEH_PAINT = { car: '#2E4D7B', suv: '#2A2C30', van: '#EDEDEB', moto: '#C8102E', scooter: '#EDE6D6', bicycle: '#1F7A5C' };
const VEH_COLORS = ['#F2F2F0', '#BFC4CA', '#2A2C30', '#C8102E', '#2E4D7B', '#1F7A5C', '#E8A33D', '#8A6A4B'];
const VEH_PROF = { car: [-.22, -.06, .17, .30], suv: [-.27, -.14, .40, .47], van: [-.47, -.33, .48, .5] };
const tint = (hex, a) => {
  const n = parseInt(hex.slice(1), 16), t = a < 0 ? 0 : 255, k = Math.abs(a);
  const c = [n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(v + (t - v) * k));
  return '#' + ((1 << 24) | (c[0] << 16) | (c[1] << 8) | c[2]).toString(16).slice(1);
};
function vehicleSvg(sh, w, h, paint) {
  const P = paint || VEH_PAINT[sh], k = P.slice(1), x = -w / 2, y = -h / 2;
  const PF = `fill="url(#vp${k})"`, GL = 'fill="url(#vglass)"';
  const R = (rx, ry, rw, rh, ex) => `<rect x="${rx}" y="${ry}" width="${Math.max(0, rw)}" height="${Math.max(0, rh)}" ${ex}/>`;
  const poly = (pts, ex) => `<polygon points="${pts.map(p => p.join(',')).join(' ')}" ${ex}/>`;
  const line = (x1, y1, x2, y2, ex) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${ex}/>`;
  const TIRE = 'fill="#1C1C1C"', LAMP = `fill="#FFF7DC" ${O}`, RED = 'fill="#C62828"';
  let s = `<defs><linearGradient id="vp${k}" x1="0" x2="1"><stop offset="0" stop-color="${tint(P, -.4)}"/><stop offset=".2" stop-color="${P}"/><stop offset=".5" stop-color="${tint(P, .28)}"/><stop offset=".8" stop-color="${P}"/><stop offset="1" stop-color="${tint(P, -.4)}"/></linearGradient><linearGradient id="vglass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5E6E80"/><stop offset=".5" stop-color="#28313B"/><stop offset="1" stop-color="#161B21"/></linearGradient></defs>`;
  if (VEH_PROF[sh]) {
    const [a, b, c, e] = VEH_PROF[sh].map(f => f * h), ww = w * .13, wl = h * .14;
    for (const yy of [sh === 'van' ? -h * .36 : -h * .32, h * .3]) for (const sx of [-1, 1]) s += R(sx < 0 ? x - 1.5 : -x - ww + 1.5, yy - wl / 2, ww, wl, `rx="3" ${TIRE}`);
    for (const sx of [-1, 1]) s += `<ellipse cx="${sx * w * .535}" cy="${a + h * .015}" rx="${w * .05}" ry="${h * .016}" ${PF} ${O}/>`;
    s += R(x, y, w, h, `rx="${w * .2}" ry="${h * .075}" ${PF} ${O}`);
    for (const sx of [-1, 1]) {
      s += R(sx * w * .3 - w * .1, y + h * .008, w * .2, h * .028, `rx="${h * .01}" ${LAMP}`);
      s += R(sx * w * .32 - w * .09, -y - h * .03, w * .18, h * .022, `rx="${h * .008}" ${RED} ${O}`);
      if (a - y > h * .1) s += line(sx * w * .16, y + h * .06, sx * w * .2, a - h * .012, HL(.4));
    }
    const cw = w * .4, cw2 = w * .36;
    for (const sx of [-1, 1]) s += poly([[sx * cw, a + h * .01], [sx * w * .445, a + h * .03], [sx * w * .445, e - h * .03], [sx * cw, e - h * .01]], GL);
    s += poly([[-cw, a], [cw, a], [cw2, b], [-cw2, b]], `${GL} ${O}`);
    s += R(-cw2, b, cw2 * 2, c - b, `rx="${w * .06}" ${PF} ${O}`);
    s += R(-cw2 * .72, b + (c - b) * .1, cw2 * 1.44, (c - b) * .8, `rx="${w * .05}" ${HL(.3)}`);
    if (e - c > 2) s += poly([[-cw2, c], [cw2, c], [cw * .97, e], [-cw * .97, e]], `${GL} ${O}`);
    if (sh === 'suv') for (const sx of [-1, 1]) s += line(sx * cw2 * .82, b + h * .02, sx * cw2 * .82, c - h * .02, 'stroke="#C9CDD1" stroke-width="2.4" stroke-linecap="round"');
    if (sh === 'van') for (let i = 1; i < 6; i++) { const yy = b + (c - b) * i / 6; s += line(-cw2 * .9, yy, cw2 * .9, yy, 'stroke="#000" stroke-opacity=".13" stroke-width="1" vector-effect="non-scaling-stroke"'); }
    return SH(s);
  }
  if (sh === 'moto') {
    const wt = w * .17;
    s += R(-wt / 2, y, wt, h * .27, `rx="${wt / 2}" ${TIRE}`) + R(-wt * .6, y + h * .71, wt * 1.2, h * .29, `rx="${wt * .6}" ${TIRE}`);
    s += R(-w * .09, y + h * .05, w * .18, h * .15, `rx="${w * .08}" ${PF} ${O}`);
    s += R(-w * .3, y + h * .44, w * .6, h * .13, `rx="${w * .06}" fill="url(#dk-dark)" ${O}`);
    s += R(w * .19, y + h * .5, w * .11, h * .38, `rx="${w * .05}" fill="url(#dk-metal)" ${O}`);
    s += `<ellipse cy="${y + h * .4}" rx="${w * .25}" ry="${h * .1}" ${PF} ${O}/><ellipse cx="${-w * .07}" cy="${y + h * .38}" rx="${w * .06}" ry="${h * .05}" fill="#fff" fill-opacity=".3"/>`;
    s += R(-w * .15, y + h * .49, w * .3, h * .24, `rx="${w * .12}" fill="#2A2A2A" ${O}`);
    s += `<path d="M${-w * .13} ${y + h * .72} L${w * .13} ${y + h * .72} L${w * .07} ${y + h * .88} L${-w * .07} ${y + h * .88}Z" ${PF} ${O}/>` + R(-w * .07, y + h * .87, w * .14, h * .02, `rx="1" ${RED}`);
    s += line(-w * .42, y + h * .27, w * .42, y + h * .27, 'stroke="#2B2B2B" stroke-width="3" stroke-linecap="round"');
    for (const sx of [-1, 1]) s += R(sx * w * .42 - w * .07, y + h * .27 - 2.4, w * .14, 4.8, 'rx="2.4" fill="#111"') + `<circle cx="${sx * w * .3}" cy="${y + h * .22}" r="${w * .05}" fill="url(#dk-metal)" ${O}/>`;
    s += `<circle cy="${y + h * .21}" r="${w * .09}" ${LAMP}/>`;
    return SH(s);
  }
  if (sh === 'scooter') {
    const wt = w * .17;
    s += R(-wt / 2, y, wt, h * .2, `rx="${wt / 2}" ${TIRE}`) + R(-wt * .6, y + h * .8, wt * 1.2, h * .2, `rx="${wt * .6}" ${TIRE}`);
    s += R(-w * .22, y + h * .28, w * .44, h * .24, `rx="${w * .08}" fill="url(#dk-dark)" ${O}`);
    for (let i = 1; i < 5; i++) s += line(-w * .15, y + h * (.28 + .048 * i), w * .15, y + h * (.28 + .048 * i), 'stroke="#000" stroke-opacity=".35" stroke-width="1" vector-effect="non-scaling-stroke"');
    s += R(-w * .3, y + h * .11, w * .6, h * .19, `rx="${w * .22}" ${PF} ${O}`);
    s += R(-w * .3, y + h * .48, w * .6, h * .41, `rx="${w * .27}" ${PF} ${O}`);
    s += R(-w * .2, y + h * .5, w * .4, h * .31, `rx="${w * .17}" fill="#3A2F28" ${O}`) + R(-w * .12, y + h * .54, w * .07, h * .2, 'rx="3" fill="#fff" fill-opacity=".14"');
    s += R(-w * .13, y + h * .875, w * .26, h * .018, `rx="1" ${RED}`);
    s += line(-w * .46, y + h * .16, w * .46, y + h * .16, 'stroke="#2B2B2B" stroke-width="3" stroke-linecap="round"');
    for (const sx of [-1, 1]) s += R(sx * w * .45 - w * .08, y + h * .16 - 2.4, w * .16, 4.8, 'rx="2.4" fill="#111"') + `<circle cx="${sx * w * .3}" cy="${y + h * .12}" r="${w * .05}" fill="url(#dk-metal)" ${O}/>`;
    s += `<ellipse cy="${y + h * .16}" rx="${w * .2}" ry="${h * .04}" ${PF} ${O}/><ellipse cy="${y + h * .115}" rx="${w * .1}" ry="${h * .018}" ${LAMP}/>`;
    return SH(s);
  }
  // sepeda
  s += R(-2, y, 4, h * .38, `rx="2" ${TIRE}`) + R(-2.2, y + h * .62, 4.4, h * .38, `rx="2.2" ${TIRE}`);
  s += line(-w * .3, y + h * .58, w * .3, y + h * .58, 'stroke="#444" stroke-width="2" stroke-linecap="round"');
  for (const sx of [-1, 1]) s += R(sx * w * .3 - w * .08, y + h * .58 - 2.5, w * .16, 5, 'rx="1.5" fill="#222"');
  s += `<circle cx="${w * .1}" cy="${y + h * .58}" r="${w * .1}" fill="url(#dk-metal)" ${O}/>`;
  s += line(0, y + h * .22, 0, y + h * .74, `stroke="${P}" stroke-width="5" stroke-linecap="round"`);
  s += line(-w * .48, y + h * .22, w * .48, y + h * .22, 'stroke="#2B2B2B" stroke-width="3" stroke-linecap="round"');
  for (const sx of [-1, 1]) s += R(sx * w * .46 - w * .08, y + h * .22 - 2.4, w * .16, 4.8, 'rx="2.4" fill="#111"');
  s += R(-w * .09, y + h * .64, w * .18, h * .1, `rx="${w * .09}" fill="#222" ${O}`);
  return SH(s);
}
function shapeSvg(sh, w, h, paint) {
  if (VEH_PAINT[sh]) return vehicleSvg(sh, w, h, paint);
  const x = -w / 2, y = -h / 2, m = Math.min(w, h);
  const R = (rx, ry, rw, rh, ex = '') => `<rect x="${rx}" y="${ry}" width="${Math.max(0, rw)}" height="${Math.max(0, rh)}" ${ex}/>`;
  const L = (x1, y1, x2, y2, ex = O) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${ex}/>`;
  const grain = (n, col = '#B06E14', op = .22) => {
    let s = ''; const horiz = w >= h;
    for (let i = 1; i <= n; i++) s += horiz
      ? L(x + m * .12, y + h * i / (n + 1), x + w - m * .12, y + h * i / (n + 1), `stroke="${col}" stroke-opacity="${op}" stroke-width=".8" vector-effect="non-scaling-stroke"`)
      : L(x + w * i / (n + 1), y + m * .12, x + w * i / (n + 1), y + h - m * .12, `stroke="${col}" stroke-opacity="${op}" stroke-width=".8" vector-effect="non-scaling-stroke"`);
    return s;
  };
  switch (sh) {
    case 'round': return SH(
      `<ellipse rx="${w / 2}" ry="${h / 2}" fill="url(#dk-woodR)" ${O}/>` +
      `<ellipse rx="${w * .41}" ry="${h * .41}" ${HL(.55)}/>` +
      `<ellipse rx="${w * .26}" ry="${h * .26}" fill="none" stroke="#B06E14" stroke-opacity=".2" stroke-width=".8" vector-effect="non-scaling-stroke"/>`);
    case 'officechair': {
      // Kursi kantor tampak atas (desain 120×120): sandaran di atas, roda di pojok
      const X = u => x + u * w / 120, Y = v => y + v * h / 120, S = m / 120;
      const caster = (u, v, r) => `<ellipse cx="${X(u)}" cy="${Y(v)}" rx="${4 * S}" ry="${5 * S}" transform="rotate(${r} ${X(u)} ${Y(v)})" fill="#2B2B2B" ${O}/>`;
      const leg = (u1, v1, u2, v2) => `<line x1="${X(u1)}" y1="${Y(v1)}" x2="${X(u2)}" y2="${Y(v2)}" stroke="#2B2B2B" stroke-width="${3 * S}" stroke-linecap="round"/>`;
      return SH(
        leg(60, 66, 22, 101) + leg(60, 66, 98, 101) + leg(60, 66, 17, 32) + leg(60, 66, 103, 32) +
        caster(22, 101, -35) + caster(98, 101, 35) + caster(17, 32, 35) + caster(103, 32, -35) +
        R(X(54), Y(6), 12 * S, 9 * S, `rx="${1.5 * S}" fill="url(#dk-dark)" ${O}`) + L(X(60), Y(15), X(60), Y(21)) +
        R(X(11), Y(45), 15 * S, 44 * S, `rx="${6 * S}" fill="url(#dk-dark)" ${O}`) +
        R(X(94), Y(45), 15 * S, 44 * S, `rx="${6 * S}" fill="url(#dk-dark)" ${O}`) +
        R(X(29), Y(33), 62 * S, 66 * S, `rx="${16 * S}" fill="url(#dk-cushion)" ${O}`) +
        R(X(34), Y(40), 52 * S, 54 * S, `rx="${12 * S}" ${HL(.9)}`) +
        R(X(34), Y(40), 52 * S, 54 * S, `rx="${12 * S}" fill="none" stroke="${INK}" stroke-opacity=".15" stroke-width="1" vector-effect="non-scaling-stroke"`) +
        `<path d="M${X(20)} ${Y(33)} Q${X(60)} ${Y(12)} ${X(100)} ${Y(33)} L${X(96)} ${Y(40)} Q${X(60)} ${Y(22)} ${X(24)} ${Y(40)} Z" fill="url(#dk-dark)" ${O}/>` +
        `<path d="M${X(28)} ${Y(32)} Q${X(60)} ${Y(18)} ${X(92)} ${Y(32)}" ${HL(.35)}/>`);
    }
    case 'chair': return SH(
      R(x + w * .04, y + h * .2, w * .92, h * .8, `rx="${w * .18}" fill="url(#dk-cushion)" ${O}`) +
      R(x + w * .16, y + h * .34, w * .68, h * .54, `rx="${w * .12}" ${HL(.9)}`) +
      R(x + w * .16, y + h * .34, w * .68, h * .54, `rx="${w * .12}" fill="none" stroke="${INK}" stroke-opacity=".12" stroke-width="1" vector-effect="non-scaling-stroke"`) +
      `<path d="M${x} ${y + h * .28} Q${x} ${y} ${x + w * .2} ${y} L${x + w * .8} ${y} Q${x + w} ${y} ${x + w} ${y + h * .28} Z" fill="url(#dk-dark)" ${O}/>` +
      L(x + w * .15, y + h * .07, x + w * .85, y + h * .07, HL(.35)));
    case 'sofa': {
      const b = h * .28, a = Math.min(w * .12, h * .3), seats = Math.max(1, Math.round((w - 2 * a) / 70)), sw = (w - 2 * a) / seats, p = Math.min(3, m * .04);
      let s = R(x, y, w, h, `rx="${m * .1}" fill="url(#dk-fabricD)" ${O}`);
      for (let i = 0; i < seats; i++) {
        const sx = x + a + sw * i;
        s += R(sx + p, y + p, sw - 2 * p, b - p, `rx="${m * .08}" fill="url(#dk-fabric)" ${O}`);
        s += R(sx + p, y + b + p, sw - 2 * p, h - b - 2 * p, `rx="${m * .08}" fill="url(#dk-cushion)" ${O}`);
        s += R(sx + p * 3, y + b + p * 3, sw - 6 * p, h - b - 6 * p, `rx="${m * .06}" ${HL(.8)}`);
      }
      s += R(x, y, a, h, `rx="${a * .45}" fill="url(#dk-fabric)" ${O}`) + R(x + w - a, y, a, h, `rx="${a * .45}" fill="url(#dk-fabric)" ${O}`);
      return SH(s);
    }
    case 'bed': {
      const p = m * .03;
      let s = R(x, y, w, h, `rx="${m * .04}" fill="url(#dk-wood)" ${O}`) + R(x + p, y + p, w - 2 * p, h - 2 * p, `rx="${m * .03}" fill="#FFFFFF" ${O}`);
      const two = w > 120, pw = two ? w * .4 : w * .72, gap = two ? w * .2 / 3 : w * .14;
      const pil = px => R(px, y + h * .05, pw, h * .15, `rx="${h * .04}" fill="url(#dk-cushion)" ${O}`) + L(px + pw * .1, y + h * .125, px + pw * .9, y + h * .125, `stroke="${INK}" stroke-opacity=".15" stroke-width="1" vector-effect="non-scaling-stroke"`);
      s += pil(x + gap) + (two ? pil(x + gap * 2 + pw) : '');
      s += R(x + p, y + h * .3, w - 2 * p, h * .7 - p, `rx="${m * .03}" fill="url(#dk-blanket)" ${O}`);
      s += R(x + p, y + h * .3, w - 2 * p, h * .09, `fill="#FFFFFF" fill-opacity=".55"`);
      for (let i = 1; i < 4; i++) s += L(x + p, y + h * (.4 + i * .14), x + w - p, y + h * (.4 + i * .14), `stroke="#A4600E" stroke-opacity=".25" stroke-width=".8" vector-effect="non-scaling-stroke"`);
      return SH(s);
    }
    case 'counter': {
      const top = h * .78;
      let c = R(x, y, w, h, `rx="2.5" fill="url(#dk-wood)" ${O}`) + grain(1);
      c += R(x, y, w, top, `rx="2.5" fill="url(#dk-stone)" ${O}`);
      c += R(x + m * .06, y + m * .06, w - m * .12, top - m * .12, `rx="2" ${HL(.9)}`);
      for (let sx = x + 120; sx < x + w - 20; sx += 120) c += L(sx, y, sx, y + top, `stroke="${INK}" stroke-opacity=".12" stroke-width="1" vector-effect="non-scaling-stroke"`);
      c += L(x, y + top, x + w, y + top, `stroke="${INK}" stroke-opacity=".55" stroke-width="1.2" vector-effect="non-scaling-stroke"`);
      c += `<ellipse cx="${x + w * .5}" cy="${y + top * .45}" rx="${w * .3}" ry="${top * .16}" fill="#FFFFFF" fill-opacity=".45"/>`;
      return SH(c);
    }
    case 'glass': {
      const p = m * .1, n = Math.max(2, Math.round(w / 40)), iw = (w - 2 * p) / n;
      let g = R(x, y, w, h, `rx="3" fill="url(#dk-dark)" ${O}`) + R(x + p, y + p, w - 2 * p, h - 2 * p, `rx="1.5" fill="#F7F7F7"`);
      for (let i = 0; i < n; i++) {
        const tx = x + p + iw * i;
        g += R(tx + iw * .1, y + p + (h - 2 * p) * .15, iw * .8, (h - 2 * p) * .7, `rx="2" fill="url(#dk-metal)" ${O}`);
        const r = Math.min(iw, h - 2 * p) * .16;
        [-.22, .22].forEach((f, k) => { g += `<circle cx="${tx + iw * (.5 + f)}" cy="0" r="${r}" fill="${(i + k) % 2 ? '#FCE6BE' : ACC}" ${O} filter="url(#dk-sh2)"/><circle cx="${tx + iw * (.5 + f) - r * .3}" cy="${-r * .3}" r="${r * .3}" fill="#FFFFFF" fill-opacity=".7"/>`; });
      }
      g += R(x + p, y + p, w - 2 * p, h - 2 * p, `rx="1.5" fill="url(#dk-glass)" fill-opacity=".35"`);
      g += L(x + p + w * .08, y + p, x + p + w * .02, y + h - p, HL(.9)) + L(x + p + w * .16, y + p, x + p + w * .1, y + h - p, HL(.6));
      return SH(g);
    }
    case 'shelf': {
      const fr = Math.min(4, m * .1), rows = h > 60 ? 2 : 1, rh = (h - fr * (rows + 1)) / rows;
      let b = R(x, y, w, h, `rx="2" fill="url(#dk-wood)" ${O}`);
      const cols = ['#0B0B0B', ACC, '#FFFFFF', '#8A8A8A', '#F9D79C', '#3A3A3A', '#D9993B', '#CFCFCF'];
      let k = 0;
      for (let r = 0; r < rows; r++) {
        const ry = y + fr + r * (rh + fr);
        b += R(x + fr, ry, w - 2 * fr, rh, `fill="#5A3A10" fill-opacity=".55"`);
        let bx = x + fr + 1;
        while (bx < x + w - fr - 3) {
          const bw = Math.min(3 + ((k * 7) % 5), x + w - fr - 1 - bx), bh = rh * (.62 + ((k * 3) % 4) * .1);
          if (k % 11 === 6) { bx += bw + 2; k++; continue; }
          b += R(bx, ry + rh - bh, bw, bh, `fill="${cols[(k * 5) % cols.length]}" stroke="${INK}" stroke-opacity=".35" stroke-width=".6" vector-effect="non-scaling-stroke"`);
          bx += bw + .4; k++;
        }
      }
      return SH(b);
    }
    case 'stove': {
      let s = R(x, y, w, h, `rx="3" fill="url(#dk-dark)" ${O}`) + `<path d="M${x} ${y} L${x + w * .5} ${y} L${x} ${y + h * .7}Z" fill="#FFFFFF" fill-opacity=".06"/>`;
      const r = m * .17;
      [[-.25, -.18], [.25, -.18], [-.25, .22], [.25, .22]].forEach(([a, b], i) => {
        const cx = a * w, cy = b * h, rr = i % 3 === 0 ? r : r * .8;
        s += `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="#161616" stroke="#8A8A8A" stroke-width="1" vector-effect="non-scaling-stroke"/>` +
          `<circle cx="${cx}" cy="${cy}" r="${rr * .55}" fill="none" stroke="${ACC}" stroke-opacity=".8" stroke-width="1" vector-effect="non-scaling-stroke"/>` +
          L(cx - rr, cy, cx + rr, cy, `stroke="#8A8A8A" stroke-width="1" vector-effect="non-scaling-stroke"`) + L(cx, cy - rr, cx, cy + rr, `stroke="#8A8A8A" stroke-width="1" vector-effect="non-scaling-stroke"`);
      });
      for (let i = 0; i < 4; i++) s += `<circle cx="${x + w * (.2 + i * .2)}" cy="${y + h * .91}" r="${m * .045}" fill="url(#dk-metal)" ${O}/>`;
      return SH(s);
    }
    case 'sink': return SH(
      R(x, y, w, h, `rx="3" fill="url(#dk-metal)" ${O}`) +
      R(x + w * .12, y + h * .26, w * .76, h * .62, `rx="${m * .16}" fill="url(#dk-basin)" ${O}`) +
      `<circle cx="0" cy="${y + h * .6}" r="${m * .05}" fill="#555" ${O}/>` +
      R(-m * .05, y + h * .04, m * .1, h * .16, `rx="${m * .03}" fill="url(#dk-metal)" ${O}`) +
      `<circle cx="0" cy="${y + h * .1}" r="${m * .07}" fill="url(#dk-metal)" ${O}/>` +
      `<circle cx="${-m * .2}" cy="${y + h * .1}" r="${m * .045}" fill="url(#dk-metal)" ${O}/><circle cx="${m * .2}" cy="${y + h * .1}" r="${m * .045}" fill="url(#dk-metal)" ${O}/>`);
    case 'toilet': return SH(
      R(x, y, w, h * .28, `rx="${w * .1}" fill="url(#dk-paper)" ${O}`) +
      `<circle cx="0" cy="${y + h * .14}" r="${w * .09}" fill="url(#dk-metal)" ${O}/>` +
      `<ellipse cx="0" cy="${y + h * .64}" rx="${w * .46}" ry="${h * .35}" fill="url(#dk-paper)" ${O}/>` +
      `<ellipse cx="0" cy="${y + h * .67}" rx="${w * .3}" ry="${h * .24}" fill="url(#dk-basin)" ${O}/>` +
      `<ellipse cx="${-w * .08}" cy="${y + h * .6}" rx="${w * .08}" ry="${h * .05}" fill="#FFFFFF" fill-opacity=".7"/>`);
    case 'shower': {
      let s = R(x, y, w, h, `rx="2" fill="url(#dk-stone)" ${O}`) + R(x + m * .06, y + m * .06, w - m * .12, h - m * .12, `rx="2" ${HL(.9)}`);
      s += L(x, y, x + w, y + h, `stroke="${INK}" stroke-opacity=".14" stroke-width="1" vector-effect="non-scaling-stroke"`) + L(x + w, y, x, y + h, `stroke="${INK}" stroke-opacity=".14" stroke-width="1" vector-effect="non-scaling-stroke"`);
      s += `<circle r="${m * .07}" fill="url(#dk-metal)" ${O}/><circle r="${m * .03}" fill="#555"/>`;
      s += `<circle cx="${x + m * .17}" cy="${y + m * .17}" r="${m * .1}" fill="url(#dk-metal)" ${O} filter="url(#dk-sh2)"/>`;
      return SH(s);
    }
    case 'tub': return SH(
      R(x, y, w, h, `rx="${m * .12}" fill="url(#dk-paper)" ${O}`) +
      R(x + m * .1, y + m * .1, w - m * .2, h - m * .2, `rx="${m * .32}" fill="url(#dk-basin)" ${O}`) +
      `<circle cx="${x + w * .82}" cy="0" r="${m * .05}" fill="#555" ${O}/>` +
      R(x + w - m * .1, -m * .06, m * .08, m * .12, `fill="url(#dk-metal)" ${O}`));
    case 'plant': {
      const r = m / 2;
      const leaf = (len, wid, rot, op = 1) => `<path transform="rotate(${rot})" d="M0 0 C${wid} ${-len * .3} ${wid * .8} ${-len * .75} 0 ${-len} C${-wid * .8} ${-len * .75} ${-wid} ${-len * .3} 0 0Z" fill="url(#dk-leaf)" fill-opacity="${op}" stroke="#7A4A0A" stroke-opacity=".55" stroke-width=".8" vector-effect="non-scaling-stroke"/><line transform="rotate(${rot})" x1="0" y1="0" x2="0" y2="${-len * .9}" stroke="#7A4A0A" stroke-opacity=".4" stroke-width=".7" vector-effect="non-scaling-stroke"/>`;
      let s = `<circle r="${r * .72}" fill="url(#dk-dark)" ${O}/><circle r="${r * .62}" fill="#2A2A2A"/>`;
      for (let i = 0; i < 8; i++) s += leaf(r, r * .32, i * 45 + 10);
      for (let i = 0; i < 6; i++) s += leaf(r * .72, r * .26, i * 60 + 35);
      for (let i = 0; i < 4; i++) s += leaf(r * .45, r * .18, i * 90 + 60);
      return SH(s);
    }
    case 'stairs': {
      let s = R(x, y, w, h, `fill="#FFFFFF" ${O}`); const n = Math.max(2, Math.round(h / 28));
      for (let i = 0; i < n; i++) {
        const sy = y + h * i / n;
        s += R(x, sy, w, h / n, `fill="url(#dk-fabric)" fill-opacity="${.35 + .65 * i / n}"`) + L(x, sy, x + w, sy);
      }
      s += L(0, y + h * .9, 0, y + h * .12, `stroke="${ACC}" stroke-width="2.5" vector-effect="non-scaling-stroke"`) +
        `<path d="M${-w * .12} ${y + h * .12 + w * .14} L0 ${y + h * .1} L${w * .12} ${y + h * .12 + w * .14}" fill="none" stroke="${ACC}" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
      return SH(s);
    }
    case 'column': return SH(R(x, y, w, h, `fill="url(#dk-dark)" ${O}`) + R(x, y, w, Math.min(h, 2), `fill="#FFFFFF" fill-opacity=".25"`));
    case 'tv': return SH(R(x, y, w, h, `rx="1.5" fill="url(#dk-dark)" ${O}`) + L(x + 2, y + h * .3, x + w - 2, y + h * .3, HL(.35)));
    case 'rug': {
      let s = R(x, y, w, h, `fill="url(#dk-rug)" stroke="${ACC}" stroke-width="1.2" vector-effect="non-scaling-stroke"`) +
        R(x + m * .07, y + m * .07, w - m * .14, h - m * .14, `fill="none" stroke="${INK}" stroke-opacity=".35" stroke-width="2" vector-effect="non-scaling-stroke"`);
      for (let fx = x + 3; fx < x + w; fx += 6) s += L(fx, y, fx, y - 6, `stroke="${ACC}" stroke-width="1" vector-effect="non-scaling-stroke"`) + L(fx, y + h, fx, y + h + 6, `stroke="${ACC}" stroke-width="1" vector-effect="non-scaling-stroke"`);
      return s;
    }
    case 'machine': return SH(
      R(x, y, w, h, `rx="${m * .1}" fill="url(#dk-dark)" ${O}`) +
      R(x + w * .08, y + h * .08, w * .84, h * .5, `rx="${m * .06}" fill="#2B2B2B" stroke="#FFFFFF" stroke-opacity=".12" stroke-width="1" vector-effect="non-scaling-stroke"`) +
      `<circle cx="${-w * .2}" cy="${y + h * .33}" r="${m * .13}" fill="url(#dk-metal)" ${O}/><circle cx="${w * .2}" cy="${y + h * .33}" r="${m * .13}" fill="url(#dk-metal)" ${O}/>` +
      R(x + w * .1, y + h * .68, w * .8, h * .22, `rx="2" fill="#3A3A3A"`) +
      [.25, .4, .55, .7].map(f => L(x + w * f, y + h * .7, x + w * f, y + h * .88, `stroke="#8A8A8A" stroke-width=".8" vector-effect="non-scaling-stroke"`)).join('') +
      `<circle cx="${x + w * .86}" cy="${y + h * .62}" r="${m * .04}" fill="${ACC}"/>`);
    case 'fridge': return SH(
      R(x, y, w, h, `rx="${m * .05}" fill="url(#dk-metal)" ${O}`) +
      [.12, .2, .28].map(f => L(x + w * .15, y + h * f, x + w * .85, y + h * f, `stroke="${INK}" stroke-opacity=".3" stroke-width="1" vector-effect="non-scaling-stroke"`)).join('') +
      L(x, y + h * .84, x + w, y + h * .84) +
      R(-w * .25, y + h * .87, w * .5, h * .05, `rx="2" fill="url(#dk-dark)"`) +
      R(x + w * .7, y + h * .5, w * .16, h * .1, `rx="1" fill="${ACC}"`));
    case 'desk': {
      let s = R(x, y, w, h, `rx="2" fill="url(#dk-wood)" ${O}`) + grain(3);
      s += R(-w * .2, y + h * .08, w * .4, h * .09, `rx="1.5" fill="url(#dk-dark)" ${O}`) + R(-w * .05, y + h * .17, w * .1, h * .1, `fill="#3A3A3A"`);
      s += R(-w * .18, y + h * .45, w * .36, h * .16, `rx="1.5" fill="url(#dk-paper)" ${O} filter="url(#dk-sh2)"`);
      s += `<ellipse cx="${w * .27}" cy="${y + h * .53}" rx="${m * .05}" ry="${m * .075}" fill="url(#dk-paper)" ${O} filter="url(#dk-sh2)"/>`;
      return SH(s);
    }
    case 'cabinet': return SH(
      R(x, y, w, h, `rx="1.5" fill="url(#dk-wood)" ${O}`) + grain(2) +
      L(0, y, 0, y + h) + R(x, y + h * .9, w, h * .1, `fill="#B06E14" fill-opacity=".35"`) +
      R(-m * .14, y + h * .78, m * .08, m * .06, `rx="1" fill="url(#dk-metal)" ${O}`) + R(m * .06, y + h * .78, m * .08, m * .06, `rx="1" fill="url(#dk-metal)" ${O}`));
    case 'track': {
      let t = '';
      for (let tx = x + 12; tx < x + w; tx += 30) t += R(tx - 4, y, 8, h, `rx="1" fill="url(#dk-wood)" ${O}`);
      t += R(x, -h * .34 - 2.5, w, 5, `rx="2" fill="url(#dk-metal)" ${O}`) + R(x, h * .34 - 2.5, w, 5, `rx="2" fill="url(#dk-metal)" ${O}`);
      return SH(t);
    }
    case 'monitor': return SH(
      [-30, 90, 210].map(a => L(0, 0, Math.cos(rad(a)) * m * .48, Math.sin(rad(a)) * m * .48, `stroke="#2B2B2B" stroke-width="2.4" stroke-linecap="round"`)).join('') +
      R(-w * .45, y + h * .05, w * .9, h * .3, `rx="2" fill="url(#dk-dark)" ${O}`) +
      R(-w * .41, y + h * .05, w * .82, h * .06, `fill="${ACC}" fill-opacity=".8"`) +
      R(-w * .5, y, w * .08, h * .32, `fill="#2B2B2B"`) + R(w * .42, y, w * .08, h * .32, `fill="#2B2B2B"`) +
      `<circle r="${m * .08}" fill="url(#dk-dark)" ${O}/>`);
    case 'reflector': return SH(R(x, y, w, h, `rx="${h / 2}" fill="url(#dk-metal)" ${O}`) + R(x + 3, y + h * .25, w * .5 - 3, h * .5, `fill="${ACC}" fill-opacity=".55"`) + `<circle cy="${h}" r="${Math.max(4, h * .5)}" fill="url(#dk-dark)"/>`);
    case 'flag': return SH(R(x, y, w, h, `rx="1" fill="url(#dk-dark)" ${O}`) + L(x + 2, y + h * .3, x + w - 2, y + h * .3, HL(.25)) + `<circle cy="${h}" r="${Math.max(4, h * .6)}" fill="#2B2B2B"/>`);
    case 'diffusion': return SH(R(x, y, w, h, `fill="#FFFFFF" fill-opacity=".9" stroke="${INK}" stroke-width="2" vector-effect="non-scaling-stroke"`) + [.25, .5, .75].map(v => L(x + w * v, y, x + w * v, y + h, `stroke="${INK}" stroke-opacity=".2" stroke-width="1" vector-effect="non-scaling-stroke"`)).join(''));
    case 'cstand': return SH(
      [-30, 90, 210].map(a => L(0, 0, Math.cos(rad(a)) * m * .5, Math.sin(rad(a)) * m * .5, `stroke="#2B2B2B" stroke-width="3" stroke-linecap="round"`)).join('') +
      L(0, 0, 0, y + h * .05, `stroke="#6A6A6A" stroke-width="3.5" stroke-linecap="round"`) +
      `<circle r="${m * .07}" fill="url(#dk-metal)" ${O}/><circle cy="${y + h * .05}" r="${m * .06}" fill="${ACC}" ${O}/>`);
    case 'dirchair': return SH(
      R(x, y + h * .2, w, h * .8, `rx="2" fill="url(#dk-dark)" ${O}`) +
      R(x + w * .12, y + h * .3, w * .76, h * .6, `fill="#2E2E2E" stroke="#FFFFFF" stroke-opacity=".15" stroke-width="1" vector-effect="non-scaling-stroke"`) +
      R(x, y, w, h * .22, `rx="2" fill="url(#dk-dark)" ${O}`) + R(x + w * .1, y + h * .07, w * .8, h * .08, `fill="${ACC}"`) +
      R(x - w * .04, y + h * .2, w * .1, h * .8, `rx="1" fill="url(#dk-wood)" ${O}`) + R(x + w * .94, y + h * .2, w * .1, h * .8, `rx="1" fill="url(#dk-wood)" ${O}`));
    case 'boom': return SH(
      R(-w * .12, y + h * .12, w * .24, h * .88, `rx="${w * .12}" fill="url(#dk-cylL)" ${O}`) +
      `<ellipse cx="0" cy="${y + h * .07}" rx="${w * .5}" ry="${h * .08}" fill="url(#dk-fabricD)" ${O}/>` +
      [-.3, 0, .3].map(v => L(w * v, y + h * .01, w * v * 1.3, y + h * .13, `stroke="#FFFFFF" stroke-opacity=".5" stroke-width="1" vector-effect="non-scaling-stroke"`)).join('') +
      R(-w * .3, y + h * .96, w * .6, h * .04, `rx="2" fill="${ACC}"`));
    case 'applebox': return SH(R(x, y, w, h, `rx="1.5" fill="url(#dk-wood)" ${O}`) + `<ellipse cx="${-w * .25}" cy="0" rx="${w * .1}" ry="${h * .13}" fill="#7A4A0A" fill-opacity=".7"/><ellipse cx="${w * .25}" cy="0" rx="${w * .1}" ry="${h * .13}" fill="#7A4A0A" fill-opacity=".7"/>` + grain(1));
    case 'slate': {
      let t = R(x, y + h * .28, w, h * .72, `rx="1" fill="url(#dk-dark)" ${O}`) + R(x, y, w, h * .24, `rx="1" fill="#FFFFFF" ${O}`);
      for (let i = 0; i < 5; i++) t += `<path d="M${x + w * i / 5} ${y + h * .24} L${x + w * (i + .5) / 5} ${y} L${x + w * (i + 1) / 5} ${y} L${x + w * (i + .5) / 5} ${y + h * .24}Z" fill="${INK}"/>`;
      return SH(t + [.45, .62, .79].map(v => L(x + w * .1, y + h * v, x + w * .9, y + h * v, `stroke="#FFFFFF" stroke-opacity=".6" stroke-width=".8" vector-effect="non-scaling-stroke"`)).join(''));
    }
    case 'table': case 'roundtable': {
      const cw = 44, tuck = 12, chair = (cx, cy, r) => `<g transform="translate(${cx} ${cy}) rotate(${r})">${shapeSvg('chair', cw, cw)}</g>`;
      let c = '';
      if (sh === 'roundtable') {
        const rr = m / 2, n = Math.max(2, Math.round(Math.PI * m / 55)), d = rr + cw / 2 - tuck;
        for (let i = 0; i < n; i++) { const a = i * 360 / n; c += chair(Math.sin(rad(a)) * d, -Math.cos(rad(a)) * d, a); }
        return c + shapeSvg('round', w, h);
      }
      const long = Math.max(w, h), per = Math.max(1, Math.round((long - 10) / 62)), ends = long >= 200;
      for (let i = 0; i < per; i++) {
        const t = -long / 2 + long * (i + .5) / per;
        if (w >= h) { c += chair(t, y - cw / 2 + tuck, 0) + chair(t, -y + cw / 2 - tuck, 180); }
        else { c += chair(x - cw / 2 + tuck, t, -90) + chair(-x + cw / 2 - tuck, t, 90); }
      }
      if (ends) {
        if (w >= h) c += chair(x - cw / 2 + tuck, 0, -90) + chair(-x + cw / 2 - tuck, 0, 90);
        else c += chair(0, y - cw / 2 + tuck, 0) + chair(0, -y + cw / 2 - tuck, 180);
      }
      let t = R(x, y, w, h, `rx="${m * .06}" fill="url(#dk-wood)" ${O}`) + R(x + m * .06, y + m * .06, w - m * .12, h - m * .12, `rx="${m * .04}" ${HL(.55)}`) + grain(3);
      return c + SH(t);
    }
    case 'stool': return SH(
      [45, 135, 225, 315].map(a => L(0, 0, Math.cos(rad(a)) * m * .5, Math.sin(rad(a)) * m * .5, `stroke="#2B2B2B" stroke-width="2.4" stroke-linecap="round"`)).join('') +
      `<circle r="${m * .4}" fill="url(#dk-dark)" ${O}/><circle r="${m * .32}" fill="url(#dk-cushion)" ${O}/><circle cx="${-m * .08}" cy="${-m * .08}" r="${m * .1}" fill="#FFFFFF" fill-opacity=".8"/>`);
    case 'tvstand': {
      let t = R(x, y, w, h, `rx="2" fill="url(#dk-wood)" ${O}`) + grain(1);
      const n = Math.max(2, Math.round(w / 55));
      for (let i = 1; i < n; i++) t += L(x + w * i / n, y + h * .35, x + w * i / n, y + h);
      for (let i = 0; i < n; i++) t += R(x + w * (i + .5) / n - 5, y + h * .8, 10, Math.max(2, h * .07), `rx="1" fill="url(#dk-metal)" ${O}`);
      t += R(x + w * .12, y + h * .08, w * .76, Math.max(4, h * .16), `rx="1.5" fill="url(#dk-dark)" ${O} filter="url(#dk-sh2)"`);
      t += R(-w * .08, y + h * .2, w * .16, h * .1, `rx="1" fill="#2B2B2B"`);
      return SH(t);
    }
    default: return SH(R(x, y, w, h, `rx="${m * .06}" fill="url(#dk-wood)" ${O}`) + R(x + m * .07, y + m * .07, w - m * .14, h - m * .14, `rx="${m * .04}" ${HL(.55)}`) + grain(3));
  }
}
function rigSvg(rig) {
  const leg = (a, r) => { const x2 = Math.cos(rad(a)) * r, y2 = Math.sin(rad(a)) * r; return `<line x1="0" y1="0" x2="${x2}" y2="${y2}" stroke="#2B2B2B" stroke-width="3.2" stroke-linecap="round"/><circle cx="${x2}" cy="${y2}" r="3" fill="url(#dk-metal)" ${O}/>`; };
  switch (rig) {
    case 'dolly': return `<g filter="url(#dk-sh)"><rect x="-36" y="-30" width="72" height="82" rx="7" fill="url(#dk-dark)" ${O}/>` +
      `<rect x="-30" y="-24" width="60" height="70" rx="4" fill="none" stroke="#FFFFFF" stroke-opacity=".12" stroke-width="1" vector-effect="non-scaling-stroke"/>` +
      [[-31, -24], [31, -24], [-31, 46], [31, 46]].map(([a, b]) => `<rect x="${a - 5}" y="${b - 8}" width="10" height="16" rx="3" fill="url(#dk-metal)" ${O}/>`).join('') +
      `<circle cx="22" cy="36" r="9" fill="url(#dk-fabricD)" ${O}/><rect x="-26" y="44" width="52" height="5" rx="2.5" fill="${ACC}"/></g>`;
    case 'gimbal': return `<g filter="url(#dk-sh2)"><ellipse rx="26" ry="34" fill="none" stroke="#2B2B2B" stroke-width="4"/><ellipse rx="26" ry="34" fill="none" stroke="#FFFFFF" stroke-opacity=".25" stroke-width="1" vector-effect="non-scaling-stroke"/>` +
      `<rect x="-36" y="-4" width="10" height="22" rx="4" fill="url(#dk-dark)" ${O}/><rect x="26" y="-4" width="10" height="22" rx="4" fill="url(#dk-dark)" ${O}/><circle cx="-31" cy="0" r="2" fill="${ACC}"/></g>`;
    case 'handheld': return `<g filter="url(#dk-sh2)"><rect x="-14" y="30" width="28" height="14" rx="7" fill="url(#dk-fabricD)" ${O}/><rect x="-30" y="-6" width="60" height="5" rx="2.5" fill="#2B2B2B"/><rect x="-34" y="-10" width="9" height="14" rx="4" fill="url(#dk-dark)" ${O}/><rect x="25" y="-10" width="9" height="14" rx="4" fill="url(#dk-dark)" ${O}/></g>`;
    case 'crane': return `<g filter="url(#dk-sh)"><rect x="-5" y="10" width="10" height="150" rx="3" fill="url(#dk-cylL)" ${O}/>` +
      [40, 70, 100, 130].map(v => `<line x1="-5" y1="${v}" x2="5" y2="${v + 15}" stroke="#2B2B2B" stroke-width="1.5"/>`).join('') +
      `<circle cx="0" cy="110" r="14" fill="url(#dk-metal)" ${O}/><rect x="-16" y="150" width="32" height="26" rx="4" fill="url(#dk-dark)" ${O}/><rect x="-16" y="150" width="32" height="4" fill="${ACC}"/></g>`;
    case 'drone': return '';
    default: return `<g>${leg(-30, 46)}${leg(90, 46)}${leg(210, 46)}<circle r="8" fill="url(#dk-dark)" ${O}/></g>`;
  }
}
// Sony FX30 / FX3 tampak atas (bodi identik) + lensa sinema. Lensa menghadap -Y.
function fxBodySvg(name, badge) {
  const c = (cx, cy, r, f, ex = '') => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${f}" ${ex}/>`;
  const thread = (cx, cy) => c(cx, cy, 1.6, '#B8BBBF', O) + c(cx, cy, .8, '#1E1E1E');
  return `<g filter="url(#dk-sh)">` +
    // lensa sinema: rumah depan, laras, gear iris & fokus, skala
    `<rect x="-7.5" y="-37" width="15" height="36" fill="url(#dk-cyl)" ${O}/>` +
    `<rect x="-8.6" y="-30" width="17.2" height="4" rx=".6" fill="url(#dk-gear)" ${O}/>` +
    `<rect x="-8.9" y="-22.5" width="17.8" height="5.5" rx=".6" fill="url(#dk-gear)" ${O}/>` +
    [-6, -3.5, 3.5, 6].map(x => `<rect x="${x - .2}" y="-16" width=".4" height="1.4" fill="#FFFFFF"/>`).join('') +
    `<rect x="-.25" y="-16.4" width=".5" height="2.2" fill="#F5C400"/>` +
    `<rect x="-9.6" y="-42" width="19.2" height="5.5" rx="1" fill="#111111" ${O}/><rect x="-7.6" y="-41.2" width="15.2" height="1.3" fill="#2E3A48"/>` +
    `<ellipse cx="0" cy="-42" rx="6.5" ry="1.6" fill="url(#dk-lens)"/>` +
    // mount
    `<rect x="-9.5" y="-2" width="19" height="3.4" rx="1" fill="#0D0D0D" ${O}/>` + c(0, -2.6, .55, '#D22222') +
    // grip kanan
    `<path d="M13 1 L13 -4 Q13 -8 17 -8 L21 -8 Q25 -8 25 -4 L25 1 Z" fill="url(#dk-dark)" ${O}/>` +
    c(19.2, -4, 2.4, '#3A3A3A', O) + c(19.2, -4, 1, '#1A1A1A') + c(15, -.6, .9, '#0B0B0B', `stroke="#666" stroke-width=".3"`) +
    // pengait tali
    `<rect x="-21.6" y="4.5" width="2.8" height="5.5" rx=".8" fill="#A4A7AB" ${O}/><rect x="24.8" y="4.5" width="2.8" height="5.5" rx=".8" fill="#A4A7AB" ${O}/>` +
    // pelat atas abu-abu
    `<rect x="-19" y="1" width="44" height="14" rx="1.2" fill="url(#dk-fx)" ${O}/>` +
    thread(-14.5, 5.6) + thread(-9, 5.6) + thread(8, 5.6) +
    `<rect x="-3.6" y="2.6" width="7.2" height="6.6" rx=".5" fill="#1B1B1B"/><rect x="-2.4" y="3.8" width="4.8" height="4.2" fill="#D0D0D0"/>` + c(0, 5.9, .8, '#777') +
    c(12.4, 8, 2.3, '#1B1B1B') + c(12.4, 8, 1.7, '#C21B1B') +
    c(15.4, 3.4, 1.2, '#111111') + c(19.6, 3.4, 1.2, '#111111') +
    c(19.6, 9, 2.2, '#2A2A2A', `stroke="#111" stroke-width=".4" stroke-dasharray=".5 .4"`) +
    `<text x="-17.3" y="10.6" font-size="1.9" fill="#EEEEEE">Cinema Line</text><text x="-17.3" y="13.3" font-size="2.3" font-weight="700" fill="#FFFFFF">${esc(name)}</text>` +
    // sisi belakang hitam
    `<rect x="-19" y="14.6" width="44" height="7" rx="1.2" fill="#141414" ${O}/>` +
    `<text x="-15" y="19.4" font-size="3" font-weight="800" font-family="Georgia, 'Times New Roman', serif" letter-spacing=".3" fill="#F0F0F0">SONY</text>` +
    `<rect x="1" y="16.4" width="9" height="2.4" rx=".6" fill="#252525"/>` +
    badge.replace('cx="0" cy="9"', 'cx="0" cy="28"').replace('x="0" y="9.4"', 'x="0" y="28.4"') + `</g>`;
}
function cameraSvg(rig, letter = 'A', body = 'fx30') {
  const badge = `<circle cx="0" cy="9" r="7" fill="${ACC}" ${O}/><text x="0" y="9.4" font-size="${letter.length > 1 ? 7 : 9}" font-weight="800" text-anchor="middle" dominant-baseline="central" fill="${INK}">${esc(letter)}</text>`;
  if (rig === 'drone') {
    const rot = (x, y) => `<line x1="0" y1="0" x2="${x}" y2="${y}" stroke="#2B2B2B" stroke-width="4" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="14" fill="#FFFFFF" fill-opacity=".35" stroke="${INK}" stroke-opacity=".45" stroke-width="1" vector-effect="non-scaling-stroke"/><ellipse cx="${x}" cy="${y}" rx="13" ry="2" fill="#555" transform="rotate(${x * y > 0 ? 35 : -35} ${x} ${y})"/><circle cx="${x}" cy="${y}" r="3" fill="url(#dk-dark)"/>`;
    return `<g filter="url(#dk-sh)">${rot(-34, -34)}${rot(34, -34)}${rot(-34, 34)}${rot(34, 34)}<rect x="-16" y="-18" width="32" height="36" rx="8" fill="url(#dk-dark)" ${O}/></g>` +
      `<g transform="scale(.82)">${fxBodySvg((BODIES[body] || BODIES.fx30)[2], badge)}</g>`;
  }
  return rigSvg(rig) + fxBodySvg((BODIES[body] || BODIES.fx30)[2], badge);
}
function cobSvg(mod) {
  let m = '';
  switch (mod) {
    case 'dome': m = `<path d="M-13 -8 L-40 -36 L40 -36 L13 -8Z" fill="url(#dk-dark)" ${O}/><path d="M-13 -8 L-40 -36 L-30 -36 L-9 -8Z" fill="#FFFFFF" fill-opacity=".08"/>` +
      `<rect x="-42" y="-41" width="84" height="6" rx="2" fill="#FFFFFF" ${O}/>` + [-28, -14, 0, 14, 28].map(v => `<line x1="${v}" y1="-41" x2="${v}" y2="-35" stroke="${INK}" stroke-opacity=".22" stroke-width=".8" vector-effect="non-scaling-stroke"/>`).join(''); break;
    case 'lantern': m = `<path d="M-11 -8 L-15 -14 L15 -14 L11 -8Z" fill="url(#dk-dark)" ${O}/><circle cx="0" cy="-36" r="24" fill="url(#dk-paper)" ${O}/>` +
      `<circle cx="0" cy="-36" r="15" fill="url(#dk-lamp)" fill-opacity=".55"/><ellipse cx="-8" cy="-44" rx="6" ry="4" fill="#FFFFFF" fill-opacity=".8"/>` +
      [-14, 0, 14].map(v => `<path d="M${v} -12 Q${v * 1.7} -36 ${v} -60" fill="none" stroke="${INK}" stroke-opacity=".12" stroke-width=".8" vector-effect="non-scaling-stroke"/>`).join(''); break;
    case 'fresnel': m = `<rect x="-15" y="-30" width="30" height="22" rx="4" fill="url(#dk-cyl)" ${O}/><rect x="-15" y="-34" width="30" height="5" rx="2" fill="url(#dk-lamp)" ${O}/>` +
      `<rect x="15" y="-24" width="5" height="8" rx="1.5" fill="url(#dk-metal)" ${O}/><line x1="-12" y1="-22" x2="12" y2="-22" stroke="#FFFFFF" stroke-opacity=".25" stroke-width="1" vector-effect="non-scaling-stroke"/>`; break;
    case 'spot': m = `<rect x="-10" y="-44" width="20" height="36" rx="3" fill="url(#dk-cyl)" ${O}/><rect x="-11" y="-28" width="22" height="4" fill="${ACC}"/>` +
      `<rect x="10" y="-34" width="5" height="7" rx="1.5" fill="url(#dk-metal)" ${O}/><ellipse cx="0" cy="-45" rx="8.5" ry="2.6" fill="url(#dk-lens)"/>`; break;
    case 'none': m = `<ellipse cx="0" cy="-10" rx="9" ry="3" fill="url(#dk-lamp)" ${O}/>`; break;
    default: m = `<path d="M-13 -8 L-24 -26 L24 -26 L13 -8Z" fill="url(#dk-metal)" ${O}/><ellipse cx="0" cy="-26" rx="23" ry="4.5" fill="url(#dk-lamp)" ${O}/><path d="M-13 -8 L-24 -26 L-18 -26 L-9 -8Z" fill="#FFFFFF" fill-opacity=".45"/>`;
  }
  const fins = [-1, 3, 7, 11, 15].map(v => `<line x1="-12" y1="${v}" x2="12" y2="${v}" stroke="#000000" stroke-opacity=".45" stroke-width="1" vector-effect="non-scaling-stroke"/>`).join('');
  return `<g filter="url(#dk-sh)"><path d="M20 26 Q30 16 12 8" fill="none" stroke="#2B2B2B" stroke-width="1.8"/>` +
    `<rect x="16" y="22" width="16" height="22" rx="2.5" fill="url(#dk-dark)" ${O}/><rect x="18.5" y="25" width="11" height="6" rx="1" fill="${ACC}" fill-opacity=".85"/><circle cx="24" cy="37" r="3" fill="url(#dk-metal)" ${O}/>` +
    `<path d="M-15 2 A15 15 0 0 0 15 2" fill="none" stroke="#2B2B2B" stroke-width="2.6"/>` +
    `<rect x="-13" y="-6" width="26" height="25" rx="6" fill="url(#dk-cyl)" ${O}/>${fins}` +
    `<rect x="-15" y="-10" width="30" height="5" rx="2" fill="url(#dk-metal)" ${O}/><circle cx="0" cy="22" r="2" fill="${ACC}"/>${m}</g>`;
}
function lightSvg(kind, spot, mod) {
  const stand = `<g>${[-30, 90, 210].map(a => `<line x1="0" y1="0" x2="${Math.cos(rad(a)) * 30}" y2="${Math.sin(rad(a)) * 30}" stroke="#2B2B2B" stroke-width="2.4" stroke-linecap="round"/>`).join('')}<circle r="5" fill="url(#dk-dark)"/></g>`;
  const glow = `<circle r="30" fill="url(#dk-glow)"/>`;
  switch (kind) {
    case 'cob': return glow + stand + cobSvg(mod);
    case 'mini': return glow + `<g filter="url(#dk-sh)"><rect x="-6" y="-8" width="12" height="16" rx="2" fill="url(#dk-dark)" ${O}/><rect x="-5" y="-9.5" width="10" height="3" rx="1" fill="url(#dk-lamp)"/><rect x="-3" y="2" width="6" height="3" rx=".8" fill="${ACC}"/></g>`;
    case 'hmi': return glow + stand + `<g filter="url(#dk-sh)"><rect x="-12" y="34" width="24" height="14" rx="2" fill="url(#dk-dark)" ${O}/><path d="M0 34 Q8 22 0 12" fill="none" stroke="#2B2B2B" stroke-width="2"/>` +
      `<rect x="-16" y="-12" width="32" height="30" rx="5" fill="url(#dk-cyl)" ${O}/><rect x="-16" y="-17" width="32" height="6" rx="2" fill="url(#dk-lamp)" ${O}/>` +
      `<path d="M-16 -17 L-27 -30 L-23 -32 L-13 -18Z M16 -17 L27 -30 L23 -32 L13 -18Z" fill="url(#dk-dark)" ${O}/><rect x="-9" y="-4" width="18" height="2" fill="${ACC}"/></g>`;
    case 'softbox': return glow + stand + `<g filter="url(#dk-sh)"><rect x="-7" y="2" width="14" height="10" rx="2" fill="url(#dk-dark)" ${O}/><path d="M-7 4 L-34 -18 L34 -18 L7 4Z" fill="url(#dk-dark)" ${O}/>` +
      `<rect x="-35" y="-22" width="70" height="5" rx="1.5" fill="#FFFFFF" ${O}/>` + [-20, -7, 7, 20].map(v => `<line x1="${v}" y1="-22" x2="${v}" y2="-17" stroke="${INK}" stroke-opacity=".25" stroke-width=".8" vector-effect="non-scaling-stroke"/>`).join('') + `</g>`;
    case 'led': return glow + stand + `<g filter="url(#dk-sh)"><path d="M-24 -4 Q-30 6 -18 8 M24 -4 Q30 6 18 8" fill="none" stroke="#2B2B2B" stroke-width="2.4"/><rect x="-24" y="-10" width="48" height="11" rx="2" fill="url(#dk-dark)" ${O}/>` +
      `<rect x="-23" y="-12" width="46" height="4" rx="1" fill="url(#dk-lamp)"/>` + Array.from({ length: 8 }, (_, i) => `<circle cx="${-19.5 + i * 5.6}" cy="-4.5" r="1.1" fill="${ACC}"/>`).join('') + `</g>`;
    case 'tube': return glow + `<g filter="url(#dk-sh)"><rect x="-34" y="-3.5" width="68" height="7" rx="3.5" fill="url(#dk-lamp)" ${O}/><rect x="-36" y="-4.5" width="6" height="9" rx="2" fill="url(#dk-dark)"/><rect x="30" y="-4.5" width="6" height="9" rx="2" fill="url(#dk-dark)"/></g>`;
    case 'practical': return glow + `<g filter="url(#dk-sh)"><circle r="14" fill="url(#dk-paper)" ${O}/><circle r="10" fill="none" stroke="${INK}" stroke-opacity=".15" stroke-width="1" vector-effect="non-scaling-stroke"/><circle r="5.5" fill="url(#dk-lamp)" ${O}/><circle cx="-1.5" cy="-1.5" r="1.6" fill="#FFFFFF"/></g>`;
    default: return glow + stand + `<g filter="url(#dk-sh)"><path d="M-9 4 A12 12 0 0 0 9 4" fill="none" stroke="#2B2B2B" stroke-width="2.6"/>` +
      `<rect x="-11" y="-10" width="22" height="22" rx="4" fill="url(#dk-cyl)" ${O}/><rect x="-11" y="-14" width="22" height="5" rx="2" fill="url(#dk-lamp)" ${O}/>` +
      `<path d="M-11 -14 L-20 -25 L-17 -27 L-8 -15Z M11 -14 L20 -25 L17 -27 L8 -15Z" fill="url(#dk-dark)" ${O}/><circle cx="0" cy="3" r="2.2" fill="${ACC}"/></g>`;
  }
}
function personSvg(role) {
  const crew = role === 'crew';
  return `<g filter="url(#dk-sh)">` +
    `<ellipse cx="-17" cy="-6" rx="5" ry="6" fill="#F3D3A6" ${O}/><ellipse cx="17" cy="-6" rx="5" ry="6" fill="#F3D3A6" ${O}/>` +
    `<ellipse rx="24" ry="12" fill="${crew ? 'url(#dk-dark)' : 'url(#dk-blanket)'}" ${O}/><ellipse cx="0" cy="-3" rx="13" ry="6" fill="#FFFFFF" fill-opacity="${crew ? .08 : .18}"/>` +
    `<circle r="10" fill="url(#dk-hair)" ${O}/><ellipse cx="-3" cy="-3" rx="3.5" ry="2.2" fill="#FFFFFF" fill-opacity=".25"/>` +
    (crew ? `<path d="M-10 0 A10 10 0 0 1 10 0" fill="none" stroke="${ACC}" stroke-width="2"/><circle cx="-10" cy="0" r="2.5" fill="${ACC}"/><circle cx="10" cy="0" r="2.5" fill="${ACC}"/>` : '') +
    `<path d="M-6 -13 L0 -20 L6 -13" fill="none" stroke="${crew ? '#FFFFFF' : ACC}" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></g>`;
}
function pathSvg(it, o) {
  if (!it.path || !it.path.length) return '';
  const s = 1 / o.Z, k = kOf(o.Z), pts = [[it.x, it.y], ...it.path], col = it.type === 'camera' ? INK : ACC;
  let h = `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="${col}" stroke-width="2.5" stroke-dasharray="9 6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    h += arrowHead(ax, ay, (ax + bx) / 2, (ay + by) / 2, 13 * s, col);
  }
  const [lx, ly] = pts[pts.length - 1], [px, py] = pts[pts.length - 2];
  const ang = deg(Math.atan2(ly - py, lx - px)) + 90;
  h += `<g transform="translate(${lx} ${ly}) rotate(${ang}) scale(${k})" opacity=".38" pointer-events="none">${it.type === 'camera' ? cameraSvg(it.rig, camLetter(it), bodyOf(it)) : personSvg(it.role)}</g>`;
  it.path.forEach(([x, y], i) => {
    h += `<g pointer-events="none"><circle cx="${x + 16 * s}" cy="${y - 16 * s}" r="${8 * s}" fill="${col}" stroke="${col === INK ? PAPER : INK}" stroke-width="1.2" vector-effect="non-scaling-stroke"/>${T(x + 16 * s, y - 16 * s, String(i + 1), 9 * s, { weight: 800, halo: false, fill: col === INK ? PAPER : INK })}</g>`;
  });
  return h;
}
// ---------- Matahari ----------
function todayISO() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function sunDefaults(sc) { return Object.assign({ on: false, city: 'jakarta', date: todayISO(), time: '15:00', north: 0 }, sc.sun || {}); }
function sunPos(ms, lat, lon) {
  const n = (ms - 946728000000) / 86400000;
  const L = (280.46 + 0.9856474 * n) % 360, g = rad((357.528 + 0.9856003 * n) % 360);
  const lam = rad(L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)), eps = rad(23.439 - 4e-7 * n);
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(eps) * Math.sin(lam));
  const gmst = ((18.697374558 + 24.06570982441908 * n) % 24 + 24) % 24;
  const H = rad(gmst * 15 + lon) - ra, la = rad(lat);
  const el = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(H));
  return { az: (deg(az) + 360) % 360, el: deg(el) };
}
function sunInfo(sc) {
  const sv = sunDefaults(sc), c = CITIES[sv.city] || CITIES.jakarta;
  const [y, mo, d] = String(sv.date || todayISO()).split('-').map(Number), [hh, mm] = String(sv.time || '12:00').split(':').map(Number);
  const base = Date.UTC(y, (mo || 1) - 1, d || 1) - c[3] * 3600000;
  const at = min => sunPos(base + min * 60000, c[1], c[2]);
  const now = at((hh || 0) * 60 + (mm || 0));
  let rise = null, set = null, gm = [null, null], ge = [null, null], prev = at(0).el;
  for (let t = 2; t <= 1440; t += 2) {
    const e = at(t).el;
    if (prev < -0.833 && e >= -0.833) rise = t;
    if (prev >= -0.833 && e < -0.833) set = t;
    if (prev < -4 && e >= -4) gm[0] = t;
    if (prev < 6 && e >= 6) gm[1] = t;
    if (prev >= 6 && e < 6) ge[0] = t;
    if (prev >= -4 && e < -4) ge[1] = t;
    prev = e;
  }
  return { ...now, sv, city: c[0], rise, set, gm, ge };
}
const fmtT = m => m == null ? '–' : String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
function sunBoxHtml(sc) {
  const i = sunInfo(sc);
  const state = i.el < -0.833 ? 'Matahari sudah terbenam' : i.el < 6 ? 'Golden hour ✨' : 'Matahari di atas';
  return `<div class="sun-now"><b>${state}</b><span>Azimut ${num(i.az, 0)}° · elevasi ${num(i.el, 1)}°</span></div>
    <div class="stats"><div class="stat"><b>${fmtT(i.rise)}</b><span>Terbit</span></div><div class="stat"><b>${fmtT(i.set)}</b><span>Terbenam</span></div>
    <div class="stat acc"><b>${fmtT(i.gm[0])}–${fmtT(i.gm[1])}</b><span>Golden hour pagi</span></div><div class="stat acc"><b>${fmtT(i.ge[0])}–${fmtT(i.ge[1])}</b><span>Golden hour sore</span></div></div>`;
}
function sunSvg(sc, Z) {
  if (!sc.sun || !sc.sun.on) return '';
  const i = sunInfo(sc), s = 1 / Z;
  const b = contentBounds(sc, Z, false) || { x: 0, y: 0, w: 600, h: 400 };
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, R = Math.hypot(b.w, b.h) / 2 + 60 * s;
  const th = rad(i.az + (+i.sv.north || 0)), dx = Math.sin(th), dy = -Math.cos(th);
  const sx = cx + dx * R, sy = cy + dy * R, up = i.el > -0.833;
  let h = '<g pointer-events="none">';
  if (up) {
    for (let k = -1; k <= 1; k++) {
      const ox = -dy * k * 70 * s, oy = dx * k * 70 * s;
      const x1 = sx + ox - dx * 34 * s, y1 = sy + oy - dy * 34 * s, x2 = sx + ox - dx * R * .55, y2 = sy + oy - dy * R * .55;
      h += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${ACC}" stroke-width="2" stroke-dasharray="10 7" vector-effect="non-scaling-stroke"/>` + arrowHead(x1, y1, x2, y2, 12 * s, ACC);
    }
    h += Array.from({ length: 12 }, (_, k) => { const a = k * Math.PI / 6; return `<line x1="${sx + Math.cos(a) * 26 * s}" y1="${sy + Math.sin(a) * 26 * s}" x2="${sx + Math.cos(a) * 36 * s}" y2="${sy + Math.sin(a) * 36 * s}" stroke="${ACC}" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`; }).join('');
    h += `<circle cx="${sx}" cy="${sy}" r="${21 * s}" fill="url(#dk-lamp)" stroke="${ACC}" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  } else {
    h += `<circle cx="${sx}" cy="${sy}" r="${18 * s}" fill="${INK}" fill-opacity=".25" stroke="${INK}" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>`;
  }
  h += T(sx, sy + 50 * s, `${up ? 'Matahari' : 'Di bawah horizon'} · ${i.sv.time} · ${num(i.el, 0)}°`, 11 * s, { weight: 800 });
  const nx = b.x - 50 * s, ny = b.y - 10 * s;
  h += `<g transform="translate(${nx} ${ny}) rotate(${+i.sv.north || 0})"><circle r="${20 * s}" fill="${PAPER}" stroke="${INK}" stroke-width="1.5" vector-effect="non-scaling-stroke"/><path d="M0 ${-16 * s} L${6 * s} ${4 * s} L0 0 L${-6 * s} ${4 * s}Z" fill="${INK}"/>${T(0, 9 * s, 'U', 9 * s, { weight: 800, halo: false })}</g>`;
  return h + '</g>';
}
function conePath(half, r) {
  const a = rad(half);
  return `M0 0 L${-r * Math.sin(a)} ${-r * Math.cos(a)} A${r} ${r} 0 0 1 ${r * Math.sin(a)} ${-r * Math.cos(a)} Z`;
}
function arrowHead(x1, y1, x2, y2, size, color) {
  const a = Math.atan2(y2 - y1, x2 - x1), s = size;
  const p1 = [x2 - Math.cos(a - .45) * s, y2 - Math.sin(a - .45) * s], p2 = [x2 - Math.cos(a + .45) * s, y2 - Math.sin(a + .45) * s];
  return `<path d="M${x2} ${y2} L${p1[0]} ${p1[1]} L${p2[0]} ${p2[1]} Z" fill="${color}"/>`;
}
function measureSvg(it, s, fs, color = INK) {
  const { x1, y1, x2, y2 } = it, L = Math.hypot(x2 - x1, y2 - y1);
  const a = Math.atan2(y2 - y1, x2 - x1), nx = -Math.sin(a) * 7 * s, ny = Math.cos(a) * 7 * s;
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="transparent" stroke-width="${12 * s}"/>` +
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>` +
    `<line x1="${x1 - nx}" y1="${y1 - ny}" x2="${x1 + nx}" y2="${y1 + ny}" stroke="${color}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>` +
    `<line x1="${x2 - nx}" y1="${y2 - ny}" x2="${x2 + nx}" y2="${y2 + ny}" stroke="${color}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>` +
    T(mx, my, fmtM(L), fs, { weight: 700 });
}

function renderItem(it, o) {
  const s = 1 / o.Z, fs = 11 * s, k = kOf(o.Z);
  const tf = `translate(${it.x} ${it.y}) rotate(${it.rot || 0})`;
  let body = '', lab = '';
  switch (it.type) {
    case 'room': {
      const t = it.t ?? 15;
      body = `<g transform="${tf}"><rect x="${-it.w / 2}" y="${-it.h / 2}" width="${it.w}" height="${it.h}" fill="${ACC}" fill-opacity=".07" stroke="${INK}" stroke-width="${t}" pointer-events="visibleStroke"/></g>`;
      if (o.labels) lab = T(it.x, it.y, `${it.label || 'Ruangan'}\n${fmtM2(roomArea(it))}`, fs * 1.2, { weight: 700, pe: true, sub: true });
      break;
    }
    case 'wall': {
      const t = it.t ?? 15;
      body = `<line x1="${it.x1}" y1="${it.y1}" x2="${it.x2}" y2="${it.y2}" stroke="${INK}" stroke-width="${t}" stroke-linecap="square"/>` +
        `<line x1="${it.x1}" y1="${it.y1}" x2="${it.x2}" y2="${it.y2}" stroke="transparent" stroke-width="${Math.max(t, 12 * s)}"/>`;
      break;
    }
    case 'door': {
      const w = it.w, f = it.flip ? -1 : 1, g = it.h ?? 21;
      let d = `<rect x="${-w / 2}" y="${-g / 2}" width="${w}" height="${g}" fill="${PAPER}"/>` +
        `<line x1="${-w / 2}" y1="${-g / 2}" x2="${-w / 2}" y2="${g / 2}" ${SK}/><line x1="${w / 2}" y1="${-g / 2}" x2="${w / 2}" y2="${g / 2}" ${SK}/>`;
      const leaf = (hx, len, dir) => `<rect x="${dir > 0 ? hx : hx - 7}" y="${f === 1 ? -len : 0}" width="7" height="${len}" rx="1" fill="url(#dk-wood)" ${O} filter="url(#dk-sh2)"/>` +
        `<circle cx="${hx + dir * 3.5}" cy="${-f * len * .1}" r="2.4" fill="url(#dk-metal)" ${O}/>`;
      if (it.sliding) {
        d += `<rect x="${-w / 2}" y="-5" width="${w * .55}" height="5" rx="1" fill="url(#dk-glass)" ${O}/><rect x="${-w * .05}" y="0" width="${w * .55}" height="5" rx="1" fill="url(#dk-glass)" ${O}/>`;
        d += `<line x1="${-w * .3}" y1="${g / 2 + 6}" x2="${w * .3}" y2="${g / 2 + 6}" stroke="${ACC}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>${arrowHead(-w * .3, g / 2 + 6, w * .3, g / 2 + 6, 6, ACC)}`;
      } else if (it.double) {
        const r = w / 2;
        d += `<path d="M${-w / 2} 0 L${-w / 2} ${-f * r} A${r} ${r} 0 0 ${f === 1 ? 1 : 0} 0 0" fill="${ACC}" fill-opacity=".24" stroke="${INK}" stroke-opacity=".8" stroke-dasharray="5 3" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
        d += `<path d="M${w / 2} 0 L${w / 2} ${-f * r} A${r} ${r} 0 0 ${f === 1 ? 0 : 1} 0 0" fill="${ACC}" fill-opacity=".24" stroke="${INK}" stroke-opacity=".8" stroke-dasharray="5 3" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
        d += leaf(-w / 2, r, 1) + leaf(w / 2, r, -1);
      } else {
        d += `<path d="M${-w / 2} 0 L${-w / 2} ${-f * w} A${w} ${w} 0 0 ${f === 1 ? 1 : 0} ${w / 2} 0" fill="${ACC}" fill-opacity=".24" stroke="${INK}" stroke-opacity=".8" stroke-dasharray="5 3" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;
        d += leaf(-w / 2, w, 1);
      }
      body = `<g transform="${tf}${it.mirror ? ' scale(-1 1)' : ''}"><g class="hz">${d}</g></g>`;
      break;
    }
    case 'window': {
      const w = it.w, h = it.h;
      body = `<g transform="${tf}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" fill="url(#dk-stone)" ${O}/>` +
        `<rect x="${-w / 2 + 3}" y="${-h * .22}" width="${w - 6}" height="${h * .44}" fill="url(#dk-glass)" ${O}/>` +
        `<line x1="0" y1="${-h * .22}" x2="0" y2="${h * .22}" ${O}/>` +
        `<line x1="${-w * .4}" y1="${-h * .1}" x2="${-w * .3}" y2="${h * .1}" stroke="#FFFFFF" stroke-width="1" vector-effect="non-scaling-stroke"/></g>`;
      break;
    }
    case 'furn': {
      body = `<g transform="${tf}"><g class="hz">${shapeSvg(it.shape, it.w, it.h, it.paint)}</g></g>`;
      if (o.labels && Math.min(it.w, it.h) * o.Z > 28 && !['column', 'tv'].includes(it.shape)) lab = T(it.x, it.y, it.label, fs * .95);
      break;
    }
    case 'camera': {
      let c = '';
      if (o.fov) {
        const lc = lensBand(it.lens, it.sensor)[2];
        c += `<path d="${conePath(fovOf(it.lens, it.sensor) / 2, it.range)}" fill="${lc}" fill-opacity=".18" stroke="${lc}" stroke-width="1.5" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
        c += `<line x1="0" y1="0" x2="0" y2="${-it.range}" stroke="${lc}" stroke-width="1" stroke-dasharray="6 5" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
      }
      c += `<g transform="scale(${k})"><g class="hz">${cameraSvg(it.rig, camLetter(it), bodyOf(it))}</g></g>`;
      body = pathSvg(it, o) + `<g transform="${tf}">${c}</g>`;
      if (o.labels) lab = T(it.x, it.y + 56 * k, `${it.shotNo ? it.shotNo + ' · ' : ''}${it.label}${it.rig !== 'drone' && BODIES[bodyOf(it)][2] ? ' · ' + BODIES[bodyOf(it)][2] : ''} · ${r1(it.lens)}mm${it.shot ? ' · ' + it.shot : ''}`, fs, { weight: 700, pe: true });
      break;
    }
    case 'light': {
      let c = '';
      const op = (it.dim ?? 100) / 100;
      if (o.fov) c += it.angle > 0
        ? `<path d="${conePath(it.angle / 2, it.range)}" fill="${ACC}" fill-opacity="${(.15 * op).toFixed(3)}" stroke="${ACC}" stroke-dasharray="5 4" stroke-width="1.2" vector-effect="non-scaling-stroke" pointer-events="none"/>`
        : `<circle r="${it.range}" fill="${ACC}" fill-opacity="${(.1 * op).toFixed(3)}" stroke="${ACC}" stroke-dasharray="5 4" stroke-width="1.2" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
      c += `<g transform="scale(${k})"><g class="hz">${lightSvg(it.kind || (it.angle > 0 ? 'fresnel' : 'practical'), it.angle > 0, it.mod)}</g></g>`;
      body = `<g transform="${tf}">${c}</g>`;
      if (o.labels) lab = T(it.x, it.y + 34 * k, `${it.label}${it.kelvin ? ' · ' + it.kelvin + 'K' : ''}`, fs * .95, { weight: 600 });
      break;
    }
    case 'person': {
      body = pathSvg(it, o) + `<g transform="${tf}"><g transform="scale(${k})"><g class="hz">${personSvg(it.role)}</g></g></g>`;
      if (o.labels) lab = T(it.x, it.y + 26 * k, it.label, fs, { weight: 800, pe: true });
      break;
    }
    case 'text': {
      const d = dims(it, o.Z);
      body = `<g transform="${tf}"><rect x="${-d.w / 2}" y="${-d.h / 2}" width="${d.w}" height="${d.h}" fill="transparent"/>${T(0, 0, it.text || 'Teks', it.size, { weight: it.bold ? 700 : 500, fill: it.color || INK, halo: false })}</g>`;
      break;
    }
    case 'note': {
      const { w, h } = it, c = it.color || ACC, tc = c === INK ? PAPER : INK, size = 16, lh = size * 1.3;
      const lines = wrap(it.text, Math.max(4, Math.floor((w - 20) / (size * .55)))).slice(0, Math.max(1, Math.floor((h - 16) / lh)));
      const tx = lines.map((l, i) => `<tspan x="${-w / 2 + 10}" dy="${i ? lh : 0}">${esc(l) || ' '}</tspan>`).join('');
      body = `<g transform="${tf}"><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="3" fill="${c}" ${SK}/>` +
        `<path d="M${w / 2 - 18} ${h / 2} L${w / 2} ${h / 2 - 18} L${w / 2 - 18} ${h / 2 - 18} Z" fill="${INK}" fill-opacity=".18"/>` +
        `<text x="${-w / 2 + 10}" y="${-h / 2 + 10 + size * .5}" font-size="${size}" font-weight="500" fill="${tc}" dominant-baseline="central" pointer-events="none">${tx}</text></g>`;
      break;
    }
    case 'comment': {
      const r = 11 * s, n = (o.cnum || {})[it.id] || '•', c = it.done ? PAPER : ACC;
      body = `<g transform="translate(${it.x} ${it.y})"><path d="M0 0 L${-r * .55} ${-r * 1.15} A${r} ${r} 0 1 1 ${r * .55} ${-r * 1.15} Z" fill="${c}" ${SK}/>${T(0, -r * 1.7, String(n), r * 1.05, { weight: 800, halo: false })}</g>`;
      break;
    }
    case 'measure': body = measureSvg(it, s, fs); break;
    case 'line': {
      const c = it.color || INK;
      body = `<line x1="${it.x1}" y1="${it.y1}" x2="${it.x2}" y2="${it.y2}" stroke="transparent" stroke-width="${12 * s}"/>` +
        `<line x1="${it.x1}" y1="${it.y1}" x2="${it.x2}" y2="${it.y2}" stroke="${c}" stroke-width="2.5" stroke-linecap="round" vector-effect="non-scaling-stroke"/>` +
        (it.arrow ? arrowHead(it.x1, it.y1, it.x2, it.y2, 14 * s, c) : '');
      break;
    }
    case 'pen': {
      const pts = it.pts.map(p => p.join(',')).join(' '), c = it.color || INK;
      body = `<polyline points="${pts}" fill="none" stroke="transparent" stroke-width="${12 * s}"/><polyline points="${pts}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
      break;
    }
    case 'shape': {
      const c = it.color || INK, a = `fill="${c}" fill-opacity=".06" stroke="${c}" stroke-width="2.5" vector-effect="non-scaling-stroke"`;
      body = `<g transform="${tf}">${it.shape === 'ellipse' ? `<ellipse rx="${it.w / 2}" ry="${it.h / 2}" ${a}/>` : `<rect x="${-it.w / 2}" y="${-it.h / 2}" width="${it.w}" height="${it.h}" ${a}/>`}</g>`;
      break;
    }
  }
  return `<g data-id="${it.id}" class="it${it.locked ? ' locked' : ''}">${body}${lab}</g>`;
}

function selSvg(it) {
  const s = 1 / V.z, hs = 9 * s;
  const H = (x, y, name, cur) => `<rect data-handle="${name}" data-hid="${it.id}" x="${x - hs / 2}" y="${y - hs / 2}" width="${hs}" height="${hs}" fill="${PAPER}" stroke="${INK}" stroke-width="1.5" vector-effect="non-scaling-stroke" style="cursor:${cur}"/>`;
  const C = (x, y, name, cur) => `<circle data-handle="${name}" data-hid="${it.id}" cx="${x}" cy="${y}" r="${hs * .62}" fill="${ACC}" stroke="${INK}" stroke-width="1.5" vector-effect="non-scaling-stroke" style="cursor:${cur}"/>`;
  const dash = `fill="none" stroke="${ACC}" stroke-width="2" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"`;
  if (it.locked) { const b = bbox(it); return `<rect x="${b.x - 4 * s}" y="${b.y - 4 * s}" width="${b.w + 8 * s}" height="${b.h + 8 * s}" fill="none" stroke="${INK}" stroke-width="1.5" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"/>`; }
  if (isPoint(it)) {
    let g = `<line x1="${it.x1}" y1="${it.y1}" x2="${it.x2}" y2="${it.y2}" stroke="${ACC}" stroke-width="3" vector-effect="non-scaling-stroke" stroke-opacity=".8"/>` + C(it.x1, it.y1, 'p1', 'crosshair') + C(it.x2, it.y2, 'p2', 'crosshair');
    if (it.type === 'wall') {
      const a = Math.atan2(it.y2 - it.y1, it.x2 - it.x1), off = ((it.t ?? 15) / 2 + 14 * s);
      g += T((it.x1 + it.x2) / 2 - Math.sin(a) * off, (it.y1 + it.y2) / 2 + Math.cos(a) * off, fmtM(segLen(it)), 11 * s, { weight: 700 });
    }
    return g;
  }
  if (it.type === 'pen' || it.type === 'comment') { const b = bbox(it); return `<rect x="${b.x - 4 * s}" y="${b.y - 4 * s}" width="${b.w + 8 * s}" height="${b.h + 8 * s}" ${dash}/>`; }
  const { w, h } = dims(it), p = 4 * s;
  let g = `<rect x="${-w / 2 - p}" y="${-h / 2 - p}" width="${w + 2 * p}" height="${h + 2 * p}" ${dash}/>`;
  if (['room', 'furn', 'window', 'note', 'shape', 'door'].includes(it.type)) g += H(w / 2 + p, h / 2 + p, 'resize', 'nwse-resize');
  const ry = -h / 2 - 28 * s;
  g += `<line x1="0" y1="${-h / 2 - p}" x2="0" y2="${ry}" stroke="${ACC}" stroke-width="1.5" vector-effect="non-scaling-stroke"/>` + C(0, ry, 'rotate', 'grab');
  if (it.type === 'camera' || it.type === 'light') g += C(0, -it.range, 'range', 'move');
  let extra = '';
  if (it.type === 'room' || it.type === 'furn' || it.type === 'shape') {
    extra = T(0, -h / 2 - 12 * s, fmtM(w), 10.5 * s, { weight: 700, fill: INK }) + `<g transform="translate(${-w / 2 - 14 * s} 0) rotate(-90)">${T(0, 0, fmtM(h), 10.5 * s, { weight: 700 })}</g>`;
    if (it.type === 'room') extra = extra.replace(`y="${-h / 2 - 12 * s}"`, `y="${-h / 2 - 12 * s - (it.t ?? 15) / 2}"`);
  }
  if (it.type === 'door' || it.type === 'window') extra = T(0, h / 2 + p + 13 * s, fmtM(w), 10.5 * s, { weight: 700, fill: INK });
  const ph = (it.path || []).map(([px, py], i) => `<circle data-handle="pt" data-i="${i}" data-hid="${it.id}" cx="${px}" cy="${py}" r="${hs * .7}" fill="${ACC}" stroke="${INK}" stroke-width="1.5" vector-effect="non-scaling-stroke" style="cursor:move"/>`).join('');
  return `<g transform="translate(${it.x} ${it.y}) rotate(${it.rot || 0})">${g}${extra}</g>${ph}`;
}

function renderOverlay() {
  const s = 1 / V.z, o = { Z: V.z, fov: st.fov, labels: st.labels };
  let h = selItems().filter(it => !st.hidden.has(CAT_OF[it.type])).map(selSvg).join('');
  const t = st.temp;
  if (t) {
    if (t.kind === 'marquee') { const r = normRect(t.a, t.b); h += `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${ACC}" fill-opacity=".1" stroke="${ACC}" stroke-width="1.5" stroke-dasharray="5 4" vector-effect="non-scaling-stroke"/>`; }
    if (t.kind === 'room') { const r = normRect(t.a, t.b); h += renderItem({ id: 'tmp', type: 'room', x: r.x + r.w / 2, y: r.y + r.h / 2, w: r.w, h: r.h, t: 15, label: `${num(r.w / 100)} × ${num(r.h / 100)} m` }, o); }
    if (t.kind === 'shape') { const r = normRect(t.a, t.b); h += renderItem({ id: 'tmp', type: 'shape', shape: t.shape, x: r.x + r.w / 2, y: r.y + r.h / 2, w: r.w, h: r.h, color: st.drawColor }, o); }
    if (t.kind === 'measure') h += measureSvg(t, s, 12 * s, t.done ? ACC : INK).replace(/stroke="#0B0B0B"/g, `stroke="${t.done ? ACC : INK}"`);
    if (t.kind === 'line') h += renderItem({ id: 'tmp', type: 'line', ...t, arrow: st.drawSub === 'arrow', color: st.drawColor }, o);
    if (t.kind === 'pen') h += renderItem({ id: 'tmp', type: 'pen', pts: t.pts, color: st.drawColor }, o);
  }
  if (st.tool === 'wall' && st.chain) {
    const b = st.cursorSnap || st.cursor;
    h += `<line x1="${st.chain.x}" y1="${st.chain.y}" x2="${b.x}" y2="${b.y}" stroke="${INK}" stroke-opacity=".55" stroke-width="15" stroke-linecap="square"/>`;
    h += `<circle cx="${st.chain.x}" cy="${st.chain.y}" r="${5 * s}" fill="${ACC}"/>`;
    h += T((st.chain.x + b.x) / 2, (st.chain.y + b.y) / 2 - 16 * s, fmtM(Math.hypot(b.x - st.chain.x, b.y - st.chain.y)), 12 * s, { weight: 700 });
  }
  const sh = st.snapHint;
  if (sh && (st.drag || st.tool === 'measure' || (st.tool === 'wall' && st.chain))) {
    if (sh.seg) h += `<line x1="${sh.seg[0].x}" y1="${sh.seg[0].y}" x2="${sh.seg[1].x}" y2="${sh.seg[1].y}" stroke="${ACC}" stroke-width="3" stroke-opacity=".7" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
    if (sh.pt) h += `<circle cx="${sh.pt.x}" cy="${sh.pt.y}" r="${7 * s}" fill="${ACC}" fill-opacity=".25" stroke="${ACC}" stroke-width="2" vector-effect="non-scaling-stroke" pointer-events="none"/><circle cx="${sh.pt.x}" cy="${sh.pt.y}" r="${2.5 * s}" fill="${ACC}" pointer-events="none"/>`;
    else {
      const G = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${ACC}" stroke-width="1" stroke-dasharray="4 3" vector-effect="non-scaling-stroke" pointer-events="none"/>`;
      if (sh.gx) h += G(sh.gx.x, sh.gx.y, sh.at.x, sh.at.y) + `<circle cx="${sh.gx.x}" cy="${sh.gx.y}" r="${3 * s}" fill="${ACC}" pointer-events="none"/>`;
      if (sh.gy) h += G(sh.gy.x, sh.gy.y, sh.at.x, sh.at.y) + `<circle cx="${sh.gy.x}" cy="${sh.gy.y}" r="${3 * s}" fill="${ACC}" pointer-events="none"/>`;
    }
  }
  if (st.placing) {
    const g = makeFromLib(st.placing, sn(st.cursor.x), sn(st.cursor.y));
    if ((g.type === 'door' || g.type === 'window') && st.snap) applyWallSnap(g);
    h += `<g opacity=".55">${renderItem(g, o)}</g>`;
  }
  return h;
}

function render() {
  const sc = scene();
  bgG.innerHTML = sc.bg ? bgSvg(sc.bg) : '';
  const o = { Z: V.z, fov: st.fov, labels: st.labels, cnum: commentNums(sc) };
  itemsG.innerHTML = sortByLayer(visibleItems(sc)).map(it => renderItem(it, o)).join('') + sunSvg(sc, V.z);
  overG.innerHTML = renderOverlay();
  updateStatus();
  queue3D();
}
let q3 = 0;
function queue3D() { if (window.DK3D && window.DK3D.isOpen()) { clearTimeout(q3); q3 = setTimeout(() => window.DK3D.refresh(), 90); } }
const renderOverlayOnly = () => { overG.innerHTML = renderOverlay(); };
const bgSvg = bg => `<image href="${bg.src}" x="${bg.x}" y="${bg.y}" width="${bg.w}" height="${bg.w * bg.ar}" opacity="${bg.opacity}" preserveAspectRatio="none" pointer-events="none"/>`;

// ============ Tampilan (zoom/geser) ============
function updateView(full = true) {
  world.setAttribute('transform', `translate(${V.x} ${V.y}) scale(${V.z})`);
  const r = svg.getBoundingClientRect();
  gridR.setAttribute('x', -V.x / V.z); gridR.setAttribute('y', -V.y / V.z);
  gridR.setAttribute('width', r.width / V.z); gridR.setAttribute('height', r.height / V.z);
  $$('.gridline').forEach(el => el.setAttribute('stroke-width', 1 / V.z));
  $('#gMinorPath').style.display = V.z < 0.25 ? 'none' : '';
  gridR.style.display = st.grid && V.z > 0.05 ? '' : 'none';
  $('#zoomPct').textContent = Math.round(V.z / 0.5 * 100) + '%';
  // skala
  const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50, 100];
  const m = steps.find(m => m * 100 * V.z >= 70) || 100;
  $('#scalebar i').style.width = (m * 100 * V.z) + 'px';
  $('#scalebar span').textContent = (m < 1 ? (m * 100) + ' cm' : m + ' m');
  if (full) render();
}
function zoomAt(f, cx, cy) {
  const nz = clamp(V.z * f, 0.03, 6);
  const px = (cx - V.x) / V.z, py = (cy - V.y) / V.z;
  V.z = nz; V.x = cx - px * nz; V.y = cy - py * nz;
  updateView();
}
function zoomCenter(f) { const r = svg.getBoundingClientRect(); zoomAt(f, r.width / 2, r.height / 2); }
function contentBounds(sc, Z, withCones = true) {
  let b = null;
  const add = r => { if (r) b = b ? union(b, r) : { ...r }; };
  visibleItems(sc).forEach(it => { add(bbox(it, Z)); if (withCones && st.fov) add(coneBox(it)); });
  if (sc.bg) add({ x: sc.bg.x, y: sc.bg.y, w: sc.bg.w, h: sc.bg.w * sc.bg.ar });
  return b;
}
function fit() {
  const r = svg.getBoundingClientRect();
  let b = contentBounds(scene(), V.z, false);
  if (b && scene().sun && scene().sun.on) { const e = Math.max(b.w, b.h) * .45; b = { x: b.x - e, y: b.y - e, w: b.w + 2 * e, h: b.h + 2 * e }; }
  if (!b || r.width < 10) { V.z = 0.5; V.x = 80; V.y = 80; updateView(); return; }
  const pad = 70;
  V.z = clamp(Math.min((r.width - pad * 2) / Math.max(b.w, 50), (r.height - pad * 2) / Math.max(b.h, 50)), 0.03, 3);
  V.x = r.width / 2 - (b.x + b.w / 2) * V.z;
  V.y = r.height / 2 - (b.y + b.h / 2) * V.z;
  updateView();
}
function toPlan(e) {
  const r = svg.getBoundingClientRect();
  return { x: (e.clientX - r.left - V.x) / V.z, y: (e.clientY - r.top - V.y) / V.z };
}

// ============ Perubahan ============
function changed() { render(); renderProps(); scheduleSave(); renderSceneCounts(); }
function refreshSel() { render(); renderProps(); }
function addItem(it, select = true) {
  snapshot();
  it.id = it.id || uid();
  scene().items.push(it);
  if (select) { st.sel.clear(); st.sel.add(it.id); }
  changed();
  return it;
}
function deleteSel() {
  const ids = st.sel; if (!ids.size) return;
  snapshot();
  scene().items = scene().items.filter(i => !ids.has(i.id));
  st.sel = new Set();
  changed();
}
function duplicateItems(list, offset = 20) {
  const gmap = {};
  return list.map(o => {
    const c = clone(o); c.id = uid(); c.locked = false;
    if (c.groupId) c.groupId = gmap[c.groupId] || (gmap[c.groupId] = uid());
    Object.assign(c, movedProps(c, offset, offset));
    return c;
  });
}
function pasteItems(list, offset) {
  if (!list || !list.length) return;
  snapshot();
  const copies = duplicateItems(list, offset);
  scene().items.push(...copies);
  st.sel = new Set(copies.map(c => c.id));
  changed();
}
function copySel() { const l = selItems(); if (l.length) { st.clip = clone(l); toast(`${l.length} objek disalin`); } }
function duplicateSel() { pasteItems(selItems(), 20); }
function toggleLock() {
  const l = selItems(); if (!l.length) return;
  snapshot();
  const lock = l.some(i => !i.locked);
  l.forEach(i => { i.locked = lock; });
  changed();
  toast(lock ? 'Objek dikunci' : 'Kunci dibuka');
}
function groupSel() {
  const l = selItems(); if (l.length < 2) return;
  snapshot(); const g = uid(); l.forEach(i => { i.groupId = g; }); changed(); toast('Objek dikelompokkan');
}
function ungroupSel() {
  const l = selItems(); if (!l.some(i => i.groupId)) return;
  snapshot(); l.forEach(i => { delete i.groupId; }); changed(); toast('Kelompok dipisahkan');
}
function reorder(front) {
  const l = selItems(); if (!l.length) return;
  snapshot();
  const sc = scene(), rest = sc.items.filter(i => !st.sel.has(i.id));
  sc.items = front ? rest.concat(l) : l.concat(rest);
  changed();
}
function nudge(dx, dy) {
  const l = selItems().filter(i => !i.locked); if (!l.length) return;
  snapshot();
  l.forEach(i => Object.assign(i, movedProps(i, dx, dy)));
  changed();
}
function align(mode) {
  const its = selItems().filter(i => !i.locked); if (its.length < 2) return;
  snapshot();
  const bs = its.map(i => bbox(i));
  const L = Math.min(...bs.map(b => b.x)), R = Math.max(...bs.map(b => b.x + b.w));
  const Tp = Math.min(...bs.map(b => b.y)), B = Math.max(...bs.map(b => b.y + b.h));
  its.forEach((it, i) => {
    const b = bs[i]; let dx = 0, dy = 0;
    if (mode === 'left') dx = L - b.x;
    if (mode === 'center') dx = (L + R) / 2 - (b.x + b.w / 2);
    if (mode === 'right') dx = R - (b.x + b.w);
    if (mode === 'top') dy = Tp - b.y;
    if (mode === 'middle') dy = (Tp + B) / 2 - (b.y + b.h / 2);
    if (mode === 'bottom') dy = B - (b.y + b.h);
    Object.assign(it, movedProps(it, dx, dy));
  });
  changed();
}
function distribute(axis) {
  const its = selItems().filter(i => !i.locked); if (its.length < 3) { toast('Pilih minimal 3 objek untuk disebar'); return; }
  snapshot();
  const X = axis === 'h';
  const arr = its.map(it => ({ it, b: bbox(it) })).sort((a, b) => X ? a.b.x - b.b.x : a.b.y - b.b.y);
  const start = X ? arr[0].b.x : arr[0].b.y;
  const end = X ? Math.max(...arr.map(a => a.b.x + a.b.w)) : Math.max(...arr.map(a => a.b.y + a.b.h));
  const total = arr.reduce((n, a) => n + (X ? a.b.w : a.b.h), 0);
  const gap = (end - start - total) / (arr.length - 1);
  let cur = start;
  arr.forEach(({ it, b }) => {
    const d = cur - (X ? b.x : b.y);
    Object.assign(it, movedProps(it, X ? d : 0, X ? 0 : d));
    cur += (X ? b.w : b.h) + gap;
  });
  changed();
}

// ============ Alat ============
const HINTS = {
  select: 'Klik untuk memilih · seret area kosong untuk memilih banyak · Spasi+seret untuk menggeser denah · roda mouse untuk zoom',
  room: 'Seret untuk menggambar ruangan · Shift = persegi · Alt = tanpa snap',
  wall: 'Klik titik awal, lalu klik tiap sudut · klik dua kali atau Esc untuk selesai · Shift = 45°',
  measure: 'Seret untuk mengukur · hasil langsung tersimpan · menempel ke dinding & barang (tahan Alt untuk bebas)',
  text: 'Klik di denah untuk menambah teks',
  note: 'Klik di denah untuk menempel catatan',
  comment: 'Klik di denah untuk menyematkan komentar',
  pan: 'Seret untuk menggeser denah ke mana saja · roda mouse untuk zoom · F atau V untuk kembali memilih',
  draw: 'Pena (P) · Panah (A) · Garis (L) · Kotak (R) · Elips (E) · Shift = lurus / persegi',
};
function updateHint(t) {
  $('#stHint').textContent = t || (st.placing ? `Klik untuk menaruh “${st.placing.name}” · Shift+klik untuk menaruh banyak · Esc untuk batal` : HINTS[st.tool]);
}
function setTool(t) {
  st.tool = t; st.placing = null; st.chain = null; st.pathFor = null;
  if (t !== 'measure' && st.temp && st.temp.kind === 'measure') st.temp = null;
  $$('#tools button').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  $('#drawSub').hidden = t !== 'draw';
  stage.className = 'stage tool-' + t;
  renderLibItems();
  updateHint();
  render();
}
function setPlacing(def) {
  if (st.tool !== 'select') { st.tool = 'select'; st.chain = null; $('#drawSub').hidden = true; }
  st.placing = st.placing === def ? null : def;
  $$('#tools button').forEach(b => b.classList.toggle('on', st.placing ? (b.dataset.place === 'camera' && def === CAMERA_DEF) : b.dataset.tool === 'select'));
  stage.className = 'stage tool-select' + (st.placing ? ' placing' : '');
  renderLibItems(); updateHint(); renderOverlayOnly();
}
function startPath(it) { setTool('select'); st.pathFor = it.id; stage.classList.add('placing'); updateHint('Klik di denah untuk menambah titik gerakan (beat) · Enter atau Esc untuk selesai'); renderProps(); }
function endPath() { st.pathFor = null; stage.classList.remove('placing'); updateHint(); renderProps(); }
function cancelPlacing() { if (st.placing) setPlacing(st.placing); }
function setDrawSub(s) { st.drawSub = s; $$('[data-sub]').forEach(b => b.classList.toggle('on', b.dataset.sub === s)); }

// ============ Pointer ============
function startPan(e) { st.drag = { kind: 'pan', sx: e.clientX, sy: e.clientY, vx: V.x, vy: V.y }; stage.classList.add('panning'); }

svg.addEventListener('pointerdown', e => {
  hideCtx(); closeMenus();
  if (e.button !== 2) e.preventDefault();
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
  const p = toPlan(e);
  if (e.button === 1 || (e.button === 0 && (st.space || st.tool === 'pan'))) { e.preventDefault(); startPan(e); return; }
  if (e.button !== 0) return;
  const hEl = e.target.closest('[data-handle]');
  const iEl = e.target.closest('#items [data-id]');
  if (e.altKey && !iEl && !hEl && st.tool === 'select' && !st.placing) { startPan(e); return; }
  if (st.pathFor) {
    const it = byId(st.pathFor);
    if (it) { const b = snapP(p, e); snapshot(); (it.path = it.path || []).push([b.x, b.y]); changed(); }
    return;
  }
  if (st.placing) { placeAt(p, e); return; }
  switch (st.tool) {
    case 'select': selectDown(e, p, hEl, iEl); break;
    case 'room': { const a = snapP(p, e); st.drag = { kind: 'room', a }; st.temp = { kind: 'room', a, b: a }; break; }
    case 'wall': wallClick(p, e); break;
    case 'measure': { const a = snapP(p, e); st.drag = { kind: 'measure', a }; st.temp = { kind: 'measure', x1: a.x, y1: a.y, x2: a.x, y2: a.y }; break; }
    case 'text': addItem({ type: 'text', x: sn(p.x), y: sn(p.y), rot: 0, text: 'Teks baru', size: 30, bold: false, color: INK }); setTool('select'); focusField('text'); break;
    case 'note': addItem({ type: 'note', x: sn(p.x), y: sn(p.y), rot: 0, w: 180, h: 120, text: 'Catatan…', color: ACC }); setTool('select'); focusField('text'); break;
    case 'comment': addItem({ type: 'comment', x: r1(p.x), y: r1(p.y), text: '', done: false, created: Date.now() }); setTool('select'); focusField('text'); break;
    case 'draw': {
      const a = st.drawSub === 'pen' ? { x: r1(p.x), y: r1(p.y) } : snapP(p, e);
      if (st.drawSub === 'pen') { st.drag = { kind: 'pen' }; st.temp = { kind: 'pen', pts: [[a.x, a.y]] }; }
      else if (st.drawSub === 'rect' || st.drawSub === 'ellipse') { st.drag = { kind: 'shape', a }; st.temp = { kind: 'shape', shape: st.drawSub, a, b: a }; }
      else { st.drag = { kind: 'line', a }; st.temp = { kind: 'line', x1: a.x, y1: a.y, x2: a.x, y2: a.y }; }
      break;
    }
  }
  renderOverlayOnly();
});

function selectDown(e, p, hEl, iEl) {
  if (hEl) {
    const it = byId(hEl.dataset.hid); if (!it) return;
    st.drag = { kind: hEl.dataset.handle, id: it.id, idx: +(hEl.dataset.i || 0), orig: clone(it), start: p, moved: false };
    return;
  }
  if (iEl && !st.sKey) {
    const it = byId(iEl.dataset.id); if (!it) return;
    const ids = groupIds(it);
    if (e.shiftKey) {
      const has = st.sel.has(it.id);
      ids.forEach(id => has ? st.sel.delete(id) : st.sel.add(id));
      refreshSel(); return;
    }
    if (!st.sel.has(it.id)) { st.sel.clear(); ids.forEach(id => st.sel.add(id)); }
    refreshSel();
    const movable = selItems().filter(x => !x.locked);
    if (!movable.length) return;
    st.drag = { kind: 'move', start: p, primary: it.id, orig: movable.map(clone), moved: false, sx: e.clientX, sy: e.clientY };
    return;
  }
  if (!e.shiftKey) st.sel.clear();
  st.drag = { kind: 'marquee' };
  st.temp = { kind: 'marquee', a: p, b: p };
  refreshSel();
}

// Taruh objek langsung di tempat kosong terdekat dari tengah layar yang terlihat
function placeCentered(def) {
  if (st.placing) setPlacing(st.placing);
  if (st.tool !== 'select') setTool('select');
  const r = svg.getBoundingClientRect();
  const c = { x: (r.width / 2 - V.x) / V.z, y: (r.height / 2 - V.y) / V.z };
  const probe = makeFromLib(def, 0, 0);
  const pb = bbox(probe, V.z) || { x: -30, y: -30, w: 60, h: 60 };
  const boxes = visibleItems(scene()).map(it => bbox(it, V.z)).filter(Boolean);
  const gap = 20;
  const free = (x, y) => {
    const b = { x: pb.x + x - gap, y: pb.y + y - gap, w: pb.w + gap * 2, h: pb.h + gap * 2 };
    return !boxes.some(o => b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h);
  };
  const step = Math.max(pb.w, pb.h, 40) + gap;
  let spot = { x: c.x, y: c.y };
  search: for (let ring = 0; ring <= 12; ring++) {
    for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
      const x = c.x + i * step, y = c.y + j * step;
      if (free(x, y)) { spot = { x, y }; break search; }
    }
  }
  const it = makeFromLib(def, sn(spot.x), sn(spot.y));
  addItem(it);
}

function placeAt(p, e) {
  const it = makeFromLib(st.placing, sn(p.x), sn(p.y));
  if ((it.type === 'door' || it.type === 'window') && useSnap(e)) applyWallSnap(it);
  addItem(it);
  if (!e.shiftKey) setPlacing(st.placing);
}

function wallClick(p, e) {
  let b = snapP(p, e);
  if (!st.chain) { st.chain = b; st.cursorSnap = b; updateHint('Klik untuk titik berikutnya · klik dua kali / Esc untuk selesai'); return; }
  if (e.shiftKey) b = snap45(st.chain, b);
  if (Math.hypot(b.x - st.chain.x, b.y - st.chain.y) < 5) { st.chain = null; updateHint(); render(); return; }
  addItem({ type: 'wall', x1: st.chain.x, y1: st.chain.y, x2: b.x, y2: b.y, t: 15 }, false);
  st.chain = b;
}

window.addEventListener('pointermove', e => {
  if (!st.drag && !(e.target && e.target.closest && e.target.closest('#svg'))) return;
  const p = toPlan(e);
  st.cursor = p;
  $('#stCoords').textContent = `X ${fmtM(p.x)} · Y ${fmtM(p.y)}`;
  const d = st.drag;
  if (!d) {
    if (st.tool === 'wall' && st.chain) { let b = snapP(p, e); if (e.shiftKey) b = snap45(st.chain, b); st.cursorSnap = b; renderOverlayOnly(); }
    else if (st.tool === 'measure' && !(st.temp && st.temp.done)) { snapP(p, e); renderOverlayOnly(); }
    else if (st.placing) renderOverlayOnly();
    return;
  }
  const HANDLES = ['resize', 'rotate', 'p1', 'p2', 'range', 'pt'];
  if (HANDLES.includes(d.kind) && !d.moved) { snapshot(); d.moved = true; }
  const it = d.id ? byId(d.id) : null, o = d.orig;
  switch (d.kind) {
    case 'pan':
      V.x = d.vx + e.clientX - d.sx; V.y = d.vy + e.clientY - d.sy; updateView(); return;
    case 'move': {
      if (!d.moved) { if (Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 3) return; snapshot(); d.moved = true; }
      let dx = p.x - d.start.x, dy = p.y - d.start.y;
      const po = d.orig.find(x => x.id === d.primary) || d.orig[0];
      const ax = isPoint(po) ? po.x1 : po.type === 'pen' ? po.pts[0][0] : po.x;
      const ay = isPoint(po) ? po.y1 : po.type === 'pen' ? po.pts[0][1] : po.y;
      if (useSnap(e) && po.type !== 'pen' && po.type !== 'comment') { dx = sn(ax + dx) - ax; dy = sn(ay + dy) - ay; }
      for (const ob of d.orig) { const t = byId(ob.id); if (t) Object.assign(t, movedProps(ob, dx, dy)); }
      if (d.orig.length === 1 && (po.type === 'door' || po.type === 'window') && useSnap(e)) applyWallSnap(byId(po.id));
      render(); return;
    }
    case 'resize': {
      const a = rad(o.rot || 0), c = Math.cos(a), s = Math.sin(a);
      const vx = p.x - o.x, vy = p.y - o.y, lx = vx * c + vy * s, ly = -vx * s + vy * c;
      const ox = -o.w / 2, oy = -o.h / 2;
      let nw = Math.max(10, lx - ox), nh = Math.max(10, ly - oy);
      if (useSnap(e)) { nw = Math.max(10, Math.round(nw / 5) * 5); nh = Math.max(10, Math.round(nh / 5) * 5); }
      if (e.shiftKey) { const r = o.w / o.h; if (nw / nh > r) nh = nw / r; else nw = nh * r; }
      if (o.type === 'door') nh = o.h;
      const cx = ox + nw / 2, cy = oy + nh / 2;
      it.w = r1(nw); it.h = r1(nh);
      it.x = r1(o.x + cx * c - cy * s); it.y = r1(o.y + cx * s + cy * c);
      render(); return;
    }
    case 'rotate': {
      let ang = deg(Math.atan2(p.y - o.y, p.x - o.x)) + 90;
      ang = e.shiftKey ? Math.round(ang / 15) * 15 : Math.round(ang);
      it.rot = ((ang % 360) + 360) % 360;
      render(); return;
    }
    case 'p1': case 'p2': {
      const other = d.kind === 'p1' ? { x: it.x2, y: it.y2 } : { x: it.x1, y: it.y1 };
      let b = snapP(p, e, it.id); b = e.shiftKey ? snap45(other, b) : it.type === 'measure' ? axisLock(other, b, e) : b;
      if (d.kind === 'p1') { it.x1 = b.x; it.y1 = b.y; } else { it.x2 = b.x; it.y2 = b.y; }
      render(); return;
    }
    case 'range': {
      const vx = p.x - it.x, vy = p.y - it.y;
      it.range = Math.max(30, Math.round(Math.hypot(vx, vy) / 10) * 10);
      if (e.shiftKey) {
        const fwd = rad((it.rot || 0) - 90);
        const off = Math.abs(normDeg(deg(Math.atan2(vy, vx) - fwd)));
        const full = clamp(off * 2, 4, 160);
        if (it.type === 'camera') it.lens = r1(clamp(lensOf(full, it.sensor), 4, 400));
        else if (it.angle > 0) it.angle = Math.round(full);
      }
      render(); return;
    }
    case 'pt': { const b = snapP(p, e); if (it.path) it.path[d.idx] = [b.x, b.y]; render(); return; }
    case 'marquee': st.temp.b = p; renderOverlayOnly(); return;
    case 'room': case 'shape': {
      let b = snapP(p, e);
      if (e.shiftKey) { const s = Math.max(Math.abs(b.x - d.a.x), Math.abs(b.y - d.a.y)); b = { x: d.a.x + Math.sign(b.x - d.a.x || 1) * s, y: d.a.y + Math.sign(b.y - d.a.y || 1) * s }; }
      st.temp.b = b; renderOverlayOnly(); return;
    }
    case 'measure': case 'line': {
      let b = snapP(p, e); b = e.shiftKey ? snap45(d.a, b) : d.kind === 'measure' ? axisLock(d.a, b, e) : b;
      if (d.kind === 'measure' && !e.shiftKey && st.snapHint && st.snapHint.seg) {
        const [s1, s2] = st.snapHint.seg, ang = Math.abs(deg(Math.atan2(p.y - d.a.y, p.x - d.a.x))) % 180;
        const hz = ang < 8 || ang > 172, vt = Math.abs(ang - 90) < 8;
        if (hz || vt) {
          const ex = s2.x - s1.x, ey = s2.y - s1.y;
          if (hz && Math.abs(ey) > .01) { const t = (d.a.y - s1.y) / ey; if (t >= 0 && t <= 1) { b = { x: r1(s1.x + ex * t), y: d.a.y }; st.snapHint.pt = b; } }
          if (vt && Math.abs(ex) > .01) { const t = (d.a.x - s1.x) / ex; if (t >= 0 && t <= 1) { b = { x: d.a.x, y: r1(s1.y + ey * t) }; st.snapHint.pt = b; } }
        }
      }
      st.temp.x2 = b.x; st.temp.y2 = b.y; renderOverlayOnly(); return;
    }
    case 'pen': {
      const last = st.temp.pts[st.temp.pts.length - 1];
      if (Math.hypot(p.x - last[0], p.y - last[1]) > 3 / V.z) st.temp.pts.push([r1(p.x), r1(p.y)]);
      renderOverlayOnly(); return;
    }
  }
});

window.addEventListener('pointerup', e => {
  const d = st.drag; if (!d) return;
  st.drag = null; st.snapHint = null;
  stage.classList.remove('panning');
  const t = st.temp;
  if (!t && ['marquee', 'room', 'shape', 'measure', 'line', 'pen'].includes(d.kind)) { render(); return; }
  switch (d.kind) {
    case 'move': case 'resize': case 'rotate': case 'p1': case 'p2': case 'range': case 'pt':
      if (d.moved) changed(); break;
    case 'marquee': {
      const r = normRect(t.a, t.b); st.temp = null;
      if (r.w * V.z > 3 || r.h * V.z > 3) for (const it of visibleItems()) if (intersects(bbox(it), r)) groupIds(it).forEach(id => st.sel.add(id));
      refreshSel(); break;
    }
    case 'room': {
      const r = normRect(t.a, t.b); st.temp = null;
      if (r.w >= 30 && r.h >= 30) addItem({ type: 'room', x: r1(r.x + r.w / 2), y: r1(r.y + r.h / 2), w: r1(r.w), h: r1(r.h), rot: 0, t: 15, label: nextName('room', 'Ruangan') });
      else render();
      break;
    }
    case 'shape': {
      const r = normRect(t.a, t.b); st.temp = null;
      if (r.w >= 5 && r.h >= 5) addItem({ type: 'shape', shape: t.shape, x: r1(r.x + r.w / 2), y: r1(r.y + r.h / 2), w: r1(r.w), h: r1(r.h), rot: 0, color: st.drawColor });
      else render();
      break;
    }
    case 'measure':
      st.temp = null;
      if (segLen(t) < 2) { renderOverlayOnly(); break; }
      addItem({ type: 'measure', x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2 }, false);
      updateHint(`Tersimpan: ${fmtM(segLen(t))} · ukur lagi, Ctrl+Z untuk batal, atau V lalu pilih ukuran untuk menghapus`);
      break;
    case 'line':
      st.temp = null;
      if (segLen(t) > 3) addItem({ type: 'line', x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2, arrow: st.drawSub === 'arrow', color: st.drawColor }); else render();
      break;
    case 'pen':
      st.temp = null;
      if (t.pts.length > 1) addItem({ type: 'pen', pts: t.pts, color: st.drawColor }); else render();
      break;
  }
});

svg.addEventListener('dblclick', e => {
  if (st.tool === 'wall') { st.chain = null; updateHint(); render(); return; }
  if (st.tool === 'select') {
    const iEl = e.target.closest('#items [data-id]'); if (!iEl) return;
    const it = byId(iEl.dataset.id); if (!it) return;
    if (['text', 'note', 'comment'].includes(it.type)) focusField('text');
    else focusField('label');
  }
});

svg.addEventListener('wheel', e => {
  e.preventDefault();
  const r = svg.getBoundingClientRect();
  if (e.shiftKey && !e.ctrlKey) { V.x -= e.deltaY; updateView(); return; }
  zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
}, { passive: false });

// Drag & drop dari pustaka
stage.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
stage.addEventListener('drop', e => {
  e.preventDefault();
  const def = DEFS[e.dataTransfer.getData('text/plain')]; if (!def) return;
  const p = toPlan(e);
  const it = makeFromLib(def, sn(p.x), sn(p.y));
  if ((it.type === 'door' || it.type === 'window') && st.snap) applyWallSnap(it);
  if (st.placing) setPlacing(st.placing);
  addItem(it);
});

// ============ Menu konteks ============
const ctx = $('#ctx');
function hideCtx() { ctx.hidden = true; }
svg.addEventListener('contextmenu', e => {
  e.preventDefault();
  const iEl = e.target.closest('#items [data-id]');
  if (iEl) { const it = byId(iEl.dataset.id); if (it && !st.sel.has(it.id)) { st.sel = new Set(groupIds(it)); refreshSel(); } }
  else { st.sel.clear(); refreshSel(); }
  const has = st.sel.size > 0;
  const B = (act, label, key = '') => `<button data-ctx="${act}">${label}<kbd>${key}</kbd></button>`;
  ctx.innerHTML = has
    ? B('dup', 'Duplikat', 'D') + B('copy', 'Salin', 'Ctrl+C') + B('paste', 'Tempel', 'Ctrl+V') + '<hr>' +
      B('lock', selItems().some(i => !i.locked) ? 'Kunci' : 'Buka kunci', 'Ctrl+Shift+L') +
      (st.sel.size > 1 ? B('group', 'Kelompokkan', 'Ctrl+G') : '') + (selItems().some(i => i.groupId) ? B('ungroup', 'Pisahkan kelompok', 'Ctrl+Shift+G') : '') +
      B('front', 'Bawa ke depan') + B('back', 'Kirim ke belakang') + '<hr>' + B('del', 'Hapus', 'Del')
    : B('paste', 'Tempel', 'Ctrl+V') + B('all', 'Pilih semua', 'Ctrl+A') + B('fit', 'Pas ke layar', '0');
  const r = stage.getBoundingClientRect();
  ctx.hidden = false;
  ctx.style.left = Math.min(e.clientX - r.left, r.width - 200) + 'px';
  ctx.style.top = Math.min(e.clientY - r.top, r.height - ctx.offsetHeight - 8) + 'px';
});
ctx.addEventListener('click', e => {
  const b = e.target.closest('[data-ctx]'); if (!b) return;
  hideCtx();
  ({ dup: duplicateSel, copy: copySel, paste: () => pasteItems(st.clip, 20), lock: toggleLock, group: groupSel, ungroup: ungroupSel,
    front: () => reorder(true), back: () => reorder(false), del: deleteSel, all: selectAll, fit })[b.dataset.ctx]();
});
function selectAll() { st.sel = new Set(visibleItems().map(i => i.id)); refreshSel(); }

// ============ Keyboard ============
const isTyping = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
document.addEventListener('keydown', e => {
  if (!$('#mProjects').hidden || !$('#mHelp').hidden) { if (e.key === 'Escape') closeModals(); return; }
  if (isTyping(e)) { if (e.key === 'Escape') e.target.blur(); return; }
  if (window.DK3D && window.DK3D.isOpen()) {
    if (e.key === 'Escape' || e.key === '3') window.DK3D.close();
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.shiftKey ? redo() : undo(); e.preventDefault(); }
    return;
  }
  if (e.key === '3' && !e.ctrlKey && !e.metaKey && !e.altKey) { const c = selItems().find(i => i.type === 'camera'); if (window.DK3D) window.DK3D.open(c && c.id); return; }
  const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), hasSel = st.sel.size > 0;
  if (e.code === 'Space') { if (!st.space) { st.space = true; stage.classList.add('panning'); } e.preventDefault(); return; }
  if (mod) {
    if (k === 'z') { e.shiftKey ? redo() : undo(); e.preventDefault(); }
    else if (k === 'y') { redo(); e.preventDefault(); }
    else if (k === 'c') { copySel(); e.preventDefault(); }
    else if (k === 'x') { copySel(); deleteSel(); e.preventDefault(); }
    else if (k === 'v') { pasteItems(st.clip, 20); e.preventDefault(); }
    else if (k === 'a') { selectAll(); e.preventDefault(); }
    else if (k === 'd') { duplicateSel(); e.preventDefault(); }
    else if (k === 'g') { e.shiftKey ? ungroupSel() : groupSel(); e.preventDefault(); }
    else if (k === 'l' && e.shiftKey) { toggleLock(); e.preventDefault(); }
    else if (k === 's') { saveNow(); toast('Proyek tersimpan'); e.preventDefault(); }
    return;
  }
  if (e.altKey) {
    const A = { a: 'left', h: 'center', d: 'right', w: 'top', v: 'middle', s: 'bottom' };
    const code = e.code.replace('Key', '').toLowerCase();
    if (e.shiftKey && code === 'h') distribute('h');
    else if (e.shiftKey && code === 'v') distribute('v');
    else if (A[code]) align(A[code]);
    e.preventDefault(); return;
  }
  switch (e.key) {
    case 'Escape':
      if (st.pathFor) { endPath(); return; }
      if (st.placing) cancelPlacing();
      else if (st.chain) { st.chain = null; updateHint(); render(); }
      else if (st.temp) { st.temp = null; updateHint(); render(); }
      else if (st.tool !== 'select') setTool('select');
      else if (hasSel) { st.sel.clear(); refreshSel(); }
      hideCtx(); return;
    case 'Enter':
      if (st.pathFor) { endPath(); e.preventDefault(); return; }
      if (st.temp && st.temp.kind === 'measure' && st.temp.done) {
        const t = st.temp; st.temp = null;
        addItem({ type: 'measure', x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2 }, false); updateHint(); toast('Ukuran disematkan');
      } else if (st.sel.size === 1) {
        const it = selItems()[0];
        focusField(['text', 'note', 'comment'].includes(it.type) ? 'text' : 'label');
      }
      e.preventDefault(); return;
    case 'Delete': case 'Backspace': deleteSel(); e.preventDefault(); return;
    case 'ArrowUp': case 'ArrowDown': case 'ArrowLeft': case 'ArrowRight': {
      e.preventDefault();
      if (hasSel) {
        const s = e.shiftKey ? 50 : 5;
        nudge(e.key === 'ArrowLeft' ? -s : e.key === 'ArrowRight' ? s : 0, e.key === 'ArrowUp' ? -s : e.key === 'ArrowDown' ? s : 0);
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const i = proj.scenes.findIndex(s => s.id === proj.active);
        const n = clamp(i + (e.key === 'ArrowDown' ? 1 : -1), 0, proj.scenes.length - 1);
        if (n !== i) switchScene(proj.scenes[n].id);
      } else {
        st.libQ = ''; $('#libSearch').value = '';
        st.libCat = (st.libCat + (e.key === 'ArrowRight' ? 1 : -1) + LIB.length) % LIB.length;
        renderLibTabs(); renderLibItems();
      }
      return;
    }
    case '?': openModal('mHelp'); return;
    case '/': openProjects(); e.preventDefault(); return;
    case '+': case '=': zoomCenter(1.25); return;
    case '-': case '_': zoomCenter(0.8); return;
    case '0': fit(); return;
  }
  if (st.tool === 'draw') {
    const sub = { p: 'pen', a: 'arrow', l: 'line', r: 'rect', e: 'ellipse' }[k];
    if (sub) { setDrawSub(sub); return; }
  }
  switch (k) {
    case 'v': setTool('select'); break;
    case 'r': setTool('room'); break;
    case 'w': setTool('wall'); break;
    case 'm': setTool('measure'); break;
    case 't': setTool('text'); break;
    case 'n': setTool('note'); break;
    case 'c': setTool('comment'); break;
    case 'k': setPlacing(CAMERA_DEF); break;
    case 'd': if (hasSel) duplicateSel(); break;
    case 'f': setTool(st.tool === 'pan' ? 'select' : 'pan'); break;
    case 'j': toggle('fov'); break;
    case 'h': toggle('labels'); break;
    case 'g': toggle('grid'); break;
    case 's': st.sKey = true; break;
  }
});
document.addEventListener('keyup', e => {
  if (e.code === 'Space') { st.space = false; if (!st.drag) stage.classList.remove('panning'); }
  if (e.key.toLowerCase() === 's') st.sKey = false;
});
window.addEventListener('blur', () => { st.space = false; st.sKey = false; stage.classList.remove('panning'); });

function toggle(name) {
  st[name] = !st[name];
  $$(`[data-toggle="${name}"]`).forEach(b => b.classList.toggle('on', st[name]));
  updateView();
}

// ============ Panel properti ============
const Fm = {
  num: (label, k, v, o = {}) => `<label class="f"><span>${label}</span><input type="number" data-k="${k}" data-t="n" value="${r1(v ?? 0)}" step="${o.step || 1}"${o.min != null ? ` min="${o.min}"` : ''}>${o.unit ? `<em>${o.unit}</em>` : ''}</label>`,
  text: (label, k, v) => `<label class="f"><span>${label}</span><input type="text" data-k="${k}" data-t="s" value="${esc(v)}"></label>`,
  area: (label, k, v, ph = '') => `<label class="f col"><span>${label}</span><textarea data-k="${k}" data-t="s" rows="3" placeholder="${esc(ph)}">${esc(v)}</textarea></label>`,
  check: (label, k, v) => `<label class="chk"><input type="checkbox" data-k="${k}" data-t="b"${v ? ' checked' : ''}><span>${label}</span></label>`,
  ro: (label, id, v) => `<div class="f ro"><span>${label}</span><b data-ro="${id}">${v}</b></div>`,
  colors: (k, v, opts) => `<div class="f"><span>Warna</span><div class="swatches">${opts.map(c => `<button class="sw${c === v ? ' on' : ''}" data-sw="${k}" data-c="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div></div>`,
  row: (...fs) => `<div class="row">${fs.join('')}</div>`,
  sel: (label, k, v, opts) => `<label class="f"><span>${label}</span><select data-k="${k}" data-t="s">${opts.map(([val, txt]) => `<option value="${esc(val)}"${String(val) === String(v) ? ' selected' : ''}>${esc(txt)}</option>`).join('')}</select></label>`,
};
function readouts(it) {
  const r = {};
  if (it.type === 'room') r.area = fmtM2(roomArea(it));
  if (it.type === 'camera') { r.fov = num(fovOf(it.lens, it.sensor), 1) + '°'; r.band = lensBand(it.lens, it.sensor)[1]; r.fw = fmtM(frameW(it.lens, 300, it.sensor)); r.fw2 = fmtM(frameW(it.lens, it.range, it.sensor)); }
  return r;
}
function updateReadouts(it) {
  const r = readouts(it);
  for (const k in r) { const el = $(`[data-ro="${k}"]`, propsEl); if (el) el.textContent = r[k]; }
  $('[data-lens]', propsEl).forEach(b => b.classList.toggle('on', +b.dataset.lens === +it.lens));
  if (it.type === 'camera') { const el = $('.lens-band i', propsEl); if (el) el.style.background = lensBand(it.lens, it.sensor)[2]; $('[data-lens] i', propsEl).forEach(d => { d.style.background = lensBand(+d.parentNode.dataset.lens, it.sensor)[2]; }); }
}

function propsFor(it) {
  const Tp = it.type, ro = readouts(it);
  let h = `<div class="ph"><span class="tag">${TYPE_NAMES[Tp]}</span>${it.locked ? '<span class="tag dark">Terkunci</span>' : ''}${it.groupId ? '<span class="tag dark">Kelompok</span>' : ''}</div>`;
  if (!['text', 'note', 'comment', 'measure', 'line', 'pen', 'shape', 'wall'].includes(Tp)) h += Fm.text('Nama', 'label', it.label || '');
  if (Tp === 'text' || Tp === 'note') h += Fm.area('Isi teks', 'text', it.text);
  if (Tp === 'comment') h += Fm.area('Komentar', 'text', it.text, 'Tulis komentar untuk tim…');
  if (isPoint(it)) {
    h += Fm.row(Fm.num('Panjang', 'len', segLen(it), { unit: 'cm', min: 1 }), Tp === 'wall' ? Fm.num('Tebal', 't', it.t ?? 15, { unit: 'cm', min: 1 }) : '');
    h += Fm.row(Fm.num('X1', 'x1', it.x1), Fm.num('Y1', 'y1', it.y1)) + Fm.row(Fm.num('X2', 'x2', it.x2), Fm.num('Y2', 'y2', it.y2));
  }
  if (['room', 'furn', 'window', 'note', 'shape'].includes(Tp)) h += Fm.row(Fm.num('Lebar', 'w', it.w, { unit: 'cm', min: 1 }), Fm.num('Panjang', 'h', it.h, { unit: 'cm', min: 1 }));
  if (Tp === 'furn' && VEH_PAINT[it.shape]) h += Fm.colors('paint', it.paint || VEH_PAINT[it.shape], VEH_COLORS);
  if (Tp === 'door') {
    h += Fm.row(Fm.num('Lebar', 'w', it.w, { unit: 'cm', min: 10 }), Fm.num('Tbl. dinding', 'h', it.h, { unit: 'cm', min: 1 }));
    const pres = it.sliding ? [120, 150, 180, 240, 300] : it.double ? [120, 140, 160, 180, 200] : [70, 80, 90, 100, 120];
    h += `<div class="chips">${pres.map(v => `<button class="chip${v === +it.w ? ' on' : ''}" data-dw="${v}">${v} cm</button>`).join('')}</div>`;
  }
  if (Tp === 'room') h += Fm.num('Tbl. dinding', 't', it.t ?? 15, { unit: 'cm', min: 0 }) + Fm.ro('Luas dalam', 'area', ro.area);
  if (Tp === 'door') h += Fm.check('Pintu ganda', 'double', it.double) + Fm.check('Pintu geser', 'sliding', it.sliding) + Fm.check('Buka ke arah sebaliknya', 'flip', it.flip) + Fm.check('Engsel di sisi kanan', 'mirror', it.mirror);
  if (Tp === 'camera') {
    h += `<div class="sec">Shot</div>`;
    h += Fm.text('No. shot', 'shotNo', it.shotNo || '');
    h += Fm.sel('Ukuran', 'shot', it.shot || 'MS', SHOT_SIZES.map(([c, n]) => [c, `${c} — ${n}`]));
    h += Fm.sel('Gerakan', 'move', it.move || 'Statis', MOVES.map(m => [m, m]));
    h += Fm.sel('Rig', 'rig', it.rig || 'tripod', Object.entries(RIGS));
    h += `<div class="sec">Lensa &amp; sensor</div>`;
    if (it.rig !== 'drone') h += Fm.sel('Bodi', 'body', bodyOf(it), Object.entries(BODIES).map(([key, v]) => [key, v[0]]));
    h += Fm.sel('Sensor', 'sensor', it.sensor || 's35', Object.entries(SENSORS).map(([key, v]) => [key, v.name]));
    h += Fm.row(Fm.num('Lensa', 'lens', it.lens, { unit: 'mm', min: 4 }), Fm.num('Jarak', 'range', it.range, { unit: 'cm', min: 30, step: 10 }));
    h += `<div class="chips">${LENSES.map(l => `<button class="chip${l === +it.lens ? ' on' : ''}" data-lens="${l}"><i class="ldot" style="background:${lensBand(l, it.sensor)[2]}"></i>${l}mm</button>`).join('')}</div>`;
    h += `<p class="lens-band"><i style="background:${lensBand(it.lens, it.sensor)[2]}"></i><b data-ro="band">${ro.band}</b><span>${LENS_BANDS.map(b => `<em style="--c:${b[2]}">${b[1]}</em>`).join('')}</span></p>`;
    h += Fm.ro('Sudut pandang', 'fov', ro.fov) + Fm.ro('Lebar frame 3 m', 'fw', ro.fw) + Fm.ro('Lebar di ujung', 'fw2', ro.fw2);
    h += `<p class="hint">Seret titik kuning di ujung kerucut untuk jarak. Tahan Shift sambil menyeret untuk mengubah sudut pandang.</p>`;
    h += `<div class="sec">3D</div>` + Fm.row(Fm.num('Tinggi', 'elev', it.elev ?? CAM_ELEV[it.rig] ?? 150, { unit: 'cm', min: 0, step: 10 }), Fm.num('Tilt', 'tilt', it.tilt || 0, { unit: '°', step: 1 }));
    h += `<div class="acts tight"><button data-act="view3d">Lihat dari kamera (3D)</button></div><p class="hint">Tilt + = mendongak, − = menunduk. Di tampilan kamera: seret untuk pan/tilt, roda mouse untuk ganti lensa.</p>`;
    h += `<div class="sec">Storyboard</div>` + (it.board ? `<img class="board" src="${it.board}" alt="Frame storyboard">` : '<p class="hint">Belum ada frame storyboard untuk shot ini.</p>') +
      `<div class="acts tight"><button data-act="board-up">${it.board ? 'Ganti frame' : 'Unggah frame'}</button>${it.board ? '<button data-act="board-del">Hapus frame</button>' : ''}</div>`;
    h += `<div class="sec">Gerakan kamera</div>` + pathButtons(it);
    h += Fm.area('Catatan', 'notes', it.notes || '', 'mis. fokus pindah dari Rani ke Bayu saat ia masuk');
  }
  if (Tp === 'light') {
    h += Fm.sel('Jenis', 'kind', it.kind || 'fresnel', Object.entries(LIGHT_KINDS));
    if (it.kind === 'cob') h += Fm.sel('Modifier', 'mod', it.mod || 'reflector', Object.entries(MODIFIERS).map(([key, v]) => [key, v[0]]));
    h += Fm.row(Fm.num('Daya', 'watt', it.watt || 0, { unit: 'W', min: 0, step: 50 }), Fm.num('Suhu', 'kelvin', it.kelvin || 5600, { unit: 'K', min: 1000, step: 100 }));
    h += `<div class="chips">${[2700, 3200, 4300, 5600, 6500].map(kv => `<button class="chip${kv === +it.kelvin ? ' on' : ''}" data-kelvin="${kv}">${kv}K</button>`).join('')}</div>`;
    h += Fm.row(Fm.num('Sudut', 'angle', it.angle, { unit: '°', min: 0 }), Fm.num('Jangkauan', 'range', it.range, { unit: 'cm', min: 20, step: 10 }));
    h += Fm.num('Tinggi (3D)', 'elev', it.elev ?? (it.kind === 'practical' ? 230 : it.kind === 'tube' || it.kind === 'mini' ? 120 : 210), { unit: 'cm', min: 0, step: 10 });
    h += Fm.num('Intensitas', 'dim', it.dim ?? 100, { unit: '%', min: 0 });
    h += `<p class="hint">Sudut 0° = cahaya menyebar ke segala arah. 3200K = tungsten (hangat), 5600K = daylight.</p>`;
    h += Fm.area('Catatan', 'notes', it.notes || '', 'mis. key light, pakai gel CTO ½ dan difusi 216');
  }
  if (Tp === 'person') {
    h += Fm.sel('Peran', 'role', it.role || 'actor', [['actor', 'Aktor / pemeran'], ['crew', 'Kru']]);
    h += `<div class="sec">Blocking / gerakan</div>` + pathButtons(it);
    h += Fm.area('Catatan', 'notes', it.notes || '', 'mis. masuk dari pintu, duduk di meja pada dialog ke-3');
  }
  if (Tp === 'text') h += Fm.num('Ukuran huruf', 'size', it.size, { unit: 'cm', min: 4 }) + Fm.check('Huruf tebal', 'bold', it.bold) + Fm.colors('color', it.color || INK, [INK, ACC]);
  if (Tp === 'note') h += Fm.colors('color', it.color || ACC, [ACC, PAPER, INK]);
  if (['line', 'pen', 'shape'].includes(Tp)) h += Fm.colors('color', it.color || INK, [INK, ACC]);
  if (Tp === 'line') h += Fm.check('Panah di ujung', 'arrow', it.arrow);
  if (Tp === 'comment') h += Fm.check('Tandai selesai', 'done', it.done) + `<p class="hint">Dibuat ${new Date(it.created || Date.now()).toLocaleString('id-ID')}</p>`;
  h += `<div class="acts"><button data-act="dup">Duplikat</button><button data-act="lock">${it.locked ? 'Buka kunci' : 'Kunci'}</button><button data-act="front">Ke depan</button><button data-act="back">Ke belakang</button><button data-act="del" class="danger" style="grid-column:span 2">Hapus</button></div>`;
  return h;
}
function pathButtons(it) {
  const n = (it.path || []).length, on = st.pathFor === it.id;
  return `<p class="hint">${on ? 'Klik di denah untuk menambah titik. Enter atau Esc untuk selesai.' : n ? n + ' titik gerakan (beat). Seret titik kuning untuk memindahkan.' : 'Belum ada gerakan.'}</p>
    <div class="acts tight"><button data-act="path"${on ? ' class="on"' : ''}>${on ? '✓ Selesai' : '+ Tambah gerakan'}</button>${n ? '<button data-act="path-del">Hapus gerakan</button>' : ''}</div>`;
}
function propsMulti(list) {
  let h = `<div class="ph"><span class="tag">${list.length} objek dipilih</span></div>`;
  h += `<div class="sec" style="border:0;padding:0;margin-top:0">Ratakan</div><div class="align-grid">
    <button data-al="left">⇤ Kiri</button><button data-al="center">↔ Tengah</button><button data-al="right">⇥ Kanan</button>
    <button data-al="top">⤒ Atas</button><button data-al="middle">↕ Tengah</button><button data-al="bottom">⤓ Bawah</button></div>
    <div class="align-grid" style="grid-template-columns:1fr 1fr"><button data-dist="h">Sebar horizontal</button><button data-dist="v">Sebar vertikal</button></div>`;
  const counts = {};
  list.forEach(i => { counts[TYPE_NAMES[i.type]] = (counts[TYPE_NAMES[i.type]] || 0) + 1; });
  h += `<p class="hint">${Object.entries(counts).map(([k, v]) => `${v} ${k.toLowerCase()}`).join(' · ')}</p>`;
  h += `<div class="acts"><button data-act="group">Kelompokkan</button><button data-act="ungroup">Pisahkan</button><button data-act="dup">Duplikat</button><button data-act="lock">Kunci / buka</button><button data-act="del" class="danger" style="grid-column:span 2">Hapus semua</button></div>`;
  return h;
}
function propsScene() {
  const sc = scene(), items = sc.items;
  let h = `<div class="ph"><span class="tag">Adegan ${proj.scenes.indexOf(sc) + 1}</span></div>`;
  h += `<input class="sc-title" type="text" data-sk="name" value="${esc(sc.name)}" placeholder="Judul adegan, mis. INT. KAFE - MALAM" aria-label="Judul adegan">`;
  h += `<textarea class="sc-syn" data-sk="synopsis" rows="5" placeholder="Sinopsis singkat (opsional)…" aria-label="Sinopsis">${esc(sc.synopsis || '')}</textarea>`;
  const rooms = items.filter(i => i.type === 'room');
  const area = rooms.reduce((n, r) => n + roomArea(r), 0);
  const cnt = t => items.filter(i => i.type === t).length;
  const openC = items.filter(i => i.type === 'comment' && !i.done).length;
  const pill = (n, l, acc) => `<span class="pill${acc ? ' acc' : ''}"><b>${n}</b> ${l}</span>`;
  h += `<div class="pills">${pill(cnt('camera'), 'kamera', true)}${pill(items.filter(i => i.type === 'person' && i.role !== 'crew').length, 'aktor')}${pill(cnt('light'), 'lampu')}${openC ? pill(openC, 'komentar') : ''}${rooms.length ? `<span class="pill">${fmtM2(area)}</span>` : ''}</div>`;
  const fold = (key, title, note, body) => `<details class="fold" data-fold="${key}"${st.openFold.has(key) ? ' open' : ''}><summary><span>${title}</span>${note ? `<em>${note}</em>` : ''}</summary><div class="fold-b">${body}</div></details>`;
  {
    const sv = sunDefaults(sc);
    h += fold('sun', 'Matahari &amp; lokasi', `${esc((CITIES[sv.city] || [''])[0])} · ${sv.time}`, `
      <label class="chk"><input type="checkbox" data-sun="on"${sv.on ? ' checked' : ''}><span>Tampilkan arah matahari di denah</span></label>
      <label class="f"><span>Kota</span><select data-sun="city">${Object.entries(CITIES).map(([key, v]) => `<option value="${key}"${key === sv.city ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></label>
      <label class="f"><span>Tanggal</span><input type="date" data-sun="date" value="${sv.date}"></label>
      ${Fm.row(`<label class="f"><span>Jam</span><input type="time" data-sun="time" value="${sv.time}"></label>`, `<label class="f"><span>Utara</span><input type="number" data-sun="north" value="${sv.north}"><em>°</em></label>`)}
      <div id="sunbox">${sunBoxHtml(sc)}</div>`);
  }
  let bgh = '';
  if (sc.bg) {
    bgh = `<label class="f"><span>Lebar asli</span><input type="number" data-bk="w" value="${r1(sc.bg.w / 100)}" step="0.1" min="0.1"><em>m</em></label>
      ${Fm.row(`<label class="f"><span>X</span><input type="number" data-bk="x" value="${r1(sc.bg.x)}"><em>cm</em></label>`, `<label class="f"><span>Y</span><input type="number" data-bk="y" value="${r1(sc.bg.y)}"><em>cm</em></label>`)}
      <label class="f"><span>Transparansi</span><input type="range" data-bk="opacity" min="0.05" max="1" step="0.05" value="${sc.bg.opacity}"></label>
      <div class="acts" style="margin-top:4px"><button data-act="bg-up">Ganti gambar</button><button data-act="bg-del" class="danger">Hapus latar</button></div>`;
  } else {
    bgh = `<button class="btn-line" data-act="bg-up">Unggah denah lama / foto lokasi</button><p class="hint">Jiplak gambar denah atau foto dari atas, lalu atur lebar aslinya (meter) agar skalanya pas.</p>`;
  }
  h += fold('bg', 'Gambar latar', sc.bg ? 'ada' : '', bgh);
  h += fold('vis', 'Tampilkan', st.hidden.size ? `${st.hidden.size} disembunyikan` : '', Object.entries(CAT_LABELS).map(([c, l]) => `<label class="chk"><input type="checkbox" data-vis="${c}"${st.hidden.has(c) ? '' : ' checked'}><span>${l}</span></label>`).join(''));
  const cn = commentNums(sc);
  h += fold('list', 'Daftar objek', String(items.length), items.length ? `<ul class="objlist">${sortByLayer(items).reverse().map(i => {
    const name = i.type === 'comment' ? `#${cn[i.id]} ${i.text || '(kosong)'}` : (i.label || i.text || TYPE_NAMES[i.type]);
    return `<li data-pick="${i.id}" class="${i.type === 'comment' && i.done ? 'done' : ''}"><i>${TYPE_NAMES[i.type]}</i><span>${esc(String(name).split('\n')[0])}</span></li>`;
  }).join('')}</ul>` : `<p class="hint">Belum ada objek. Gambar set dengan <b>Ruangan (R)</b>, lalu taruh kamera (K), lampu dan aktor dari pustaka.</p>`);
  if (!items.length) h += `<p class="hint start">Mulai: gambar <b>Ruangan (R)</b>, lalu taruh <b>Kamera (K)</b>, lampu dan aktor dari pustaka.</p>`;
  return h;
}
function renderProps() {
  const l = selItems();
  propsEl.innerHTML = !l.length ? propsScene() : l.length === 1 ? propsFor(l[0]) : propsMulti(l);
}
function focusField(k) {
  renderProps();
  setTimeout(() => {
    const el = $(`[data-k="${k}"]`, propsEl);
    if (el) { el.focus(); if (el.select) el.select(); }
  }, 0);
}
let editSnap = false;
propsEl.addEventListener('focusin', () => { editSnap = false; });
function propEdit(fn) { if (!editSnap) { snapshot(); editSnap = true; } fn(); render(); scheduleSave(); }
function setProp(it, k, v) {
  if (k === 'len') { const L = segLen(it) || 1, f = v / L; it.x2 = r1(it.x1 + (it.x2 - it.x1) * f); it.y2 = r1(it.y1 + (it.y2 - it.y1) * f); return; }
  if (k === 'rot') v = ((v % 360) + 360) % 360;
  if (k === 'mod' && MODIFIERS[v]) it.angle = MODIFIERS[v][1];
  if (k === 'body' && BODIES[v]) it.sensor = BODIES[v][1];
  if (['w', 'h', 'range', 'size', 'lens'].includes(k) && !(v > 0)) return;
  it[k] = v;
}
function onPropInput(e) {
  const el = e.target;
  if (el.dataset.k) {
    const l = selItems(); if (l.length !== 1) return;
    const it = l[0], t = el.dataset.t;
    let v = t === 'n' ? parseFloat(el.value) : t === 'b' ? el.checked : el.value;
    if (t === 'n' && !isFinite(v)) return;
    propEdit(() => setProp(it, el.dataset.k, v));
    if (['mod', 'kind', 'body'].includes(el.dataset.k)) { renderProps(); return; }
    updateReadouts(it);
  } else if (el.dataset.sk) {
    scene()[el.dataset.sk] = el.value; renderScenes(); scheduleSave();
  } else if (el.dataset.sun) {
    const sc = scene(), sv = sc.sun = sunDefaults(sc), key = el.dataset.sun;
    sv[key] = key === 'on' ? el.checked : key === 'north' ? (parseFloat(el.value) || 0) : el.value;
    const box = $('#sunbox', propsEl); if (box) box.innerHTML = sunBoxHtml(sc);
    render(); scheduleSave();
  } else if (el.dataset.bk) {
    const bg = scene().bg, v = parseFloat(el.value); if (!bg || !isFinite(v)) return;
    if (el.dataset.bk === 'w') { if (v > 0) bg.w = v * 100; } else bg[el.dataset.bk] = v;
    render(); scheduleSave();
  } else if (el.dataset.vis) {
    el.checked ? st.hidden.delete(el.dataset.vis) : st.hidden.add(el.dataset.vis);
    st.sel = new Set([...st.sel].filter(id => { const i = byId(id); return i && !st.hidden.has(CAT_OF[i.type]); }));
    render();
  }
}
propsEl.addEventListener('input', e => { if (e.target.type !== 'checkbox') onPropInput(e); });
propsEl.addEventListener('change', e => { if (e.target.type === 'checkbox') onPropInput(e); });
propsEl.addEventListener('click', e => {
  const b = e.target.closest('button, li[data-pick]'); if (!b) return;
  const l = selItems(), it = l[0];
  if (b.dataset.pick) { st.sel = new Set([b.dataset.pick]); refreshSel(); return; }
  if (b.dataset.sw) { snapshot(); l.forEach(i => { i[b.dataset.sw] = b.dataset.c; }); changed(); return; }
  if (b.dataset.lens) { snapshot(); it.lens = +b.dataset.lens; render(); updateReadouts(it); scheduleSave(); $$('[data-k="lens"]', propsEl).forEach(x => { x.value = it.lens; }); return; }
  if (b.dataset.dw) { snapshot(); it.w = +b.dataset.dw; changed(); return; }
  if (b.dataset.kelvin) { snapshot(); it.kelvin = +b.dataset.kelvin; changed(); return; }
  if (b.dataset.al) { align(b.dataset.al); return; }
  if (b.dataset.dist) { distribute(b.dataset.dist); return; }
  switch (b.dataset.act) {
    case 'dup': duplicateSel(); break;
    case 'lock': toggleLock(); break;
    case 'front': reorder(true); break;
    case 'back': reorder(false); break;
    case 'del': deleteSel(); break;
    case 'group': groupSel(); break;
    case 'ungroup': ungroupSel(); break;
    case 'bg-up': $('#fileBg').click(); break;
    case 'path': st.pathFor === it.id ? endPath() : startPath(it); break;
    case 'path-del': snapshot(); it.path = []; changed(); break;
    case 'board-up': st.boardFor = it.id; $('#fileBoard').click(); break;
    case 'board-del': snapshot(); it.board = null; changed(); break;
    case 'view3d': if (window.DK3D) window.DK3D.open(it.id); break;
    case 'bg-del': if (confirm('Hapus gambar latar dari adegan ini?')) { scene().bg = null; changed(); } break;
  }
});

// Frame storyboard
$('#fileBoard').addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    const img = new Image();
    img.onload = () => {
      const sc = Math.min(1, 800 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const it = byId(st.boardFor); if (!it) return;
      snapshot(); it.board = c.toDataURL('image/jpeg', 0.82); changed(); toast('Frame storyboard ditambahkan');
    };
    img.src = rd.result;
  };
  rd.readAsDataURL(f);
});

// Gambar latar
$('#fileBg').addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    const img = new Image();
    img.onload = () => {
      const max = 2000, sc = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const s = scene(), old = s.bg;
      s.bg = { src: c.toDataURL('image/jpeg', 0.82), ar: img.height / img.width, w: old ? old.w : 1000, x: old ? old.x : 0, y: old ? old.y : 0, opacity: old ? old.opacity : 0.5 };
      changed(); fit(); toast('Gambar latar ditambahkan — atur lebar aslinya di panel kanan');
    };
    img.src = rd.result;
  };
  rd.readAsDataURL(f);
});

// ============ Denah / lantai (scene) ============
function renderScenes() {
  renderSceneTabs();
  $('#scenes').innerHTML = proj.scenes.map((s, i) => `<li class="${s.id === proj.active ? 'on' : ''}" data-scene="${s.id}" title="Klik dua kali untuk mengganti nama"><span class="num">${i + 1}</span><span class="nm">${esc(s.name)}</span><span class="cnt">${s.items.length}</span><button data-sact="up" title="Pindah ke atas"><svg class="lu" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg></button><button data-sact="dup" title="Duplikat"><svg class="lu" viewBox="0 0 24 24" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg></button><button data-sact="del" title="Hapus"><svg class="lu" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg></button></li>`).join('');
}
const shortScene = n => String(n || '').replace(/^\s*adegan\s*\d+\s*[—–-]\s*/i, '') || n || 'Tanpa judul';
function renderSceneTabs() {
  const i = proj.scenes.findIndex(s => s.id === proj.active), s = proj.scenes[i];
  $('#sceneTabs').innerHTML = `<button class="stab on" data-stab="${s.id}" title="${esc(s.name)} · klik untuk lihat semua adegan, klik dua kali untuk ganti nama"><b>${i + 1}</b><span>${esc(shortScene(s.name))}</span><em>${proj.scenes.length > 1 ? '/' + proj.scenes.length : ''}</em><svg class="lu chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 15 5 5 5-5"/><path d="m7 9 5-5 5 5"/></svg></button>`;
}
$('#sceneTabs').addEventListener('click', e => { e.stopPropagation(); const h = $('#scenesMenu').hidden; closeMenus(); $('#scenesMenu').hidden = !h; });
$('#sceneTabs').addEventListener('dblclick', e => {
  const b = e.target.closest('[data-stab]'); if (!b) return;
  if (b.dataset.stab !== proj.active) switchScene(b.dataset.stab);
  st.sel.clear(); renderProps(); const el = $('[data-sk="name"]', propsEl); el.focus(); el.select();
});
function renderSceneCounts() {
  $$('#scenes li').forEach(li => { const s = proj.scenes.find(x => x.id === li.dataset.scene); if (s) $('.cnt', li).textContent = s.items.length; });
}
function switchScene(id) {
  proj.active = id; st.sel.clear(); st.temp = null; st.chain = null;
  renderScenes(); render(); renderProps(); scheduleSave();
}
$('#scenes').addEventListener('click', e => {
  const li = e.target.closest('li'); if (!li) return;
  const id = li.dataset.scene, b = e.target.closest('[data-sact]');
  if (!b) { closeMenus(); if (id !== proj.active) switchScene(id); return; }
  const i = proj.scenes.findIndex(s => s.id === id);
  if (b.dataset.sact === 'dup') {
    const c = clone(proj.scenes[i]); c.id = uid(); c.name += ' (salinan)';
    c.items.forEach(it => { it.id = uid(); });
    proj.scenes.splice(i + 1, 0, c); switchScene(c.id);
  } else if (b.dataset.sact === 'del') {
    if (proj.scenes.length < 2) { toast('Proyek minimal punya satu adegan'); return; }
    if (!confirm(`Hapus adegan “${proj.scenes[i].name}”? Tindakan ini tidak bisa dibatalkan.`)) return;
    proj.scenes.splice(i, 1);
    undoStack = undoStack.filter(u => u.sid !== id); redoStack = redoStack.filter(u => u.sid !== id);
    switchScene(proj.scenes[Math.max(0, i - 1)].id);
  } else if (b.dataset.sact === 'up' && i > 0) {
    [proj.scenes[i - 1], proj.scenes[i]] = [proj.scenes[i], proj.scenes[i - 1]];
    renderScenes(); scheduleSave();
  }
});
$('#scenes').addEventListener('dblclick', e => {
  const li = e.target.closest('li'); if (!li) return;
  if (li.dataset.scene !== proj.active) switchScene(li.dataset.scene);
  st.sel.clear(); renderProps();
  closeMenus(); const el = $('[data-sk="name"]', propsEl); el.focus(); el.select();
});
$('#addScene').addEventListener('click', () => {
  closeMenus();
  const s = newScene('ADEGAN ' + (proj.scenes.length + 1) + ' — INT. LOKASI - SIANG');
  proj.scenes.push(s); switchScene(s.id); fit();
});

// ============ Pustaka UI ============
function previewSvg(d) {
  const it = makeFromLib(d, 0, 0);
  let vb;
  if (it.type === 'camera') { it.range = 95; vb = it.rig === 'crane' ? [-95, -110, 190, 290] : [-80, -112, 160, 175]; }
  else if (it.type === 'light') { it.range = 62; vb = [-70, -75, 140, 130]; }
  else if (it.type === 'person') vb = [-40, -40, 80, 80];
  else if (it.type === 'door') { const w = it.w; vb = it.sliding ? [-w / 2 - 10, -w / 2 - 10, w + 20, w + 20] : [-w / 2 - 8, -w - 8, w + 16, w + 24]; }
  else { const e = Math.max(it.w, it.h) * .58 + 6 + (it.shape === 'table' || it.shape === 'roundtable' ? 34 : 0); vb = [-e, -e, e * 2, e * 2]; }
  const Z = it.type === 'camera' || it.type === 'light' || it.type === 'person' ? 1 : 60 / Math.max(vb[2], vb[3]);
  return `<svg viewBox="${vb.join(' ')}" preserveAspectRatio="xMidYMid meet">${renderItem(it, { Z, fov: true, labels: false })}</svg>`;
}
const sizeTxt = d => d.type === 'camera' ? 'rig ' + RIGS[d.rig].toLowerCase() : d.type === 'light' ? `${d.watt}W · ${d.kelvin}K` : d.type === 'person' ? (d.role === 'crew' ? 'kru produksi' : 'pemeran') : d.h ? `${d.w}×${d.h} cm` : `lebar ${d.w} cm`;
function renderLibTabs() { $('#libTabs').innerHTML = LIB.map((c, i) => `<button class="${i === st.libCat && !st.libQ ? 'on' : ''}" data-cat="${i}">${c.cat}</button>`).join(''); }
const previewCache = {};
function renderLibItems() {
  const q = st.libQ.trim().toLowerCase();
  const list = q ? LIB.flatMap(c => c.items).filter(d => d.name.toLowerCase().includes(q)) : LIB[st.libCat].items;
  $('#libItems').innerHTML = list.length ? list.map(d => `<button class="card${st.placing === d ? ' on' : ''}" draggable="true" data-def="${d.key}" title="${esc(d.name)}">${previewCache[d.key] || (previewCache[d.key] = previewSvg(d))}<span>${esc(d.name)}</span><small>${sizeTxt(d)}</small></button>`).join('')
    : '<p class="hint" style="grid-column:span 2">Tidak ditemukan.</p>';
}
$('#libTabs').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (!b) return; st.libCat = +b.dataset.cat; st.libQ = ''; $('#libSearch').value = ''; renderLibTabs(); renderLibItems(); });
$('#libSearch').addEventListener('input', e => { st.libQ = e.target.value; renderLibTabs(); renderLibItems(); });
$('#libItems').addEventListener('click', e => { const b = e.target.closest('[data-def]'); if (b) placeCentered(DEFS[b.dataset.def]); });
$('#libItems').addEventListener('dragstart', e => { const b = e.target.closest('[data-def]'); if (b) e.dataTransfer.setData('text/plain', b.dataset.def); });

// ============ Toolbar ============
$('#tools').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.place === 'camera') placeCentered(CAMERA_DEF); else setTool(b.dataset.tool);
});
$('#drawSub').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sub) setDrawSub(b.dataset.sub);
  if (b.dataset.dcolor) { st.drawColor = b.dataset.dcolor; $$('[data-dcolor]').forEach(x => x.classList.toggle('on', x === b)); }
});
$$('[data-toggle]').forEach(b => b.addEventListener('click', () => toggle(b.dataset.toggle)));
$('#btnUndo').onclick = undo;
$('#btnRedo').onclick = redo;
$('#btnZoomIn').onclick = () => zoomCenter(1.25);
$('#btnZoomOut').onclick = () => zoomCenter(0.8);
$('#btnFit').onclick = fit;
$('#btnHelp').onclick = () => openModal('mHelp');
$('#projectName').addEventListener('input', e => { proj.name = e.target.value || 'Proyek tanpa nama'; document.title = proj.name + ' — DenahKu'; scheduleSave(); });
$('#projectName').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });

function closeMenus() { $('#exportMenu').hidden = true; $('#moreMenu').hidden = true; $('#scenesMenu').hidden = true; }
$('#btnExport').addEventListener('click', e => { e.stopPropagation(); const h = $('#exportMenu').hidden; closeMenus(); $('#exportMenu').hidden = !h; });
$('#btnMore').addEventListener('click', e => { e.stopPropagation(); const h = $('#moreMenu').hidden; closeMenus(); $('#moreMenu').hidden = !h; });
$('#moreMenu').addEventListener('click', e => { if (e.target.closest('[data-toggle]')) e.stopPropagation(); });
$('#btnProjects').addEventListener('click', closeMenus); $('#btnHelp').addEventListener('click', closeMenus);
document.addEventListener('click', e => { if (!e.target.closest('.menu')) closeMenus(); if (!e.target.closest('#ctx')) hideCtx(); });
$('#exportMenu').addEventListener('click', e => {
  const b = e.target.closest('[data-exp]'); if (!b) return;
  closeMenus();
  ({ pdf: () => exportPdf(false), pdfall: () => exportPdf(true), png: exportPng, svg: exportSvgFile, csv: exportCsv, shots: exportShots, json: exportJson, import: () => $('#fileJson').click(), script: () => $('#fileScript').click() })[b.dataset.exp]();
});

// ============ Ekspor ============
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'denah';
function download(name, data, type) {
  const url = data instanceof Blob ? URL.createObjectURL(data) : data.startsWith('data:') ? data : URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  if (!url.startsWith('data:')) setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function buildExportSvg(sc, scale) {
  const dpr = 2, Z = scale / dpr;
  let b = contentBounds(sc, Z) || { x: 0, y: 0, w: 600, h: 400 };
  const m = 40 / Z, head = 46 / Z;
  b = { x: b.x - m, y: b.y - m - head, w: b.w + 2 * m, h: b.h + 2 * m + head };
  const W = Math.round(b.w * scale), H = Math.round(b.h * scale);
  const o = { Z, fov: st.fov, labels: st.labels, cnum: commentNums(sc) };
  const s = 1 / Z;
  const steps = [0.5, 1, 2, 5, 10, 20, 50];
  const sm = steps.find(x => x * 100 * Z >= 70) || 50, smw = sm * 100;
  const tx = b.x + 20 * s, ty = b.y + 24 * s;
  const title = T(tx, ty, `${proj.name} — ${sc.name}`, 16 * s, { anchor: 'start', weight: 800, halo: false }) +
    `<rect x="${tx}" y="${ty + 14 * s}" width="${40 * s}" height="${4 * s}" fill="${ACC}"/>` +
    `<g transform="translate(${b.x + b.w - 20 * s - smw} ${ty})"><path d="M0 ${-4 * s} V0 H${smw} V${-4 * s}" fill="none" stroke="${INK}" stroke-width="${2 * s}"/>${T(smw / 2, -12 * s, sm + ' m', 11 * s, { weight: 700, halo: false })}</g>`;
  const body = `<defs>${DEFS_SVG}</defs><rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${PAPER}"/>${sc.bg ? bgSvg(sc.bg) : ''}${sortByLayer(visibleItems(sc)).map(it => renderItem(it, o)).join('')}${sunSvg(sc, Z)}${title}`;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${b.x} ${b.y} ${b.w} ${b.h}" font-family="Inter, Segoe UI, Roboto, Helvetica, Arial, sans-serif">${body}</svg>`, W, H };
}
function pickScale(sc) {
  const b = contentBounds(sc, 1) || { w: 600, h: 400 };
  return clamp(Math.min(2, 6000 / Math.max(b.w, b.h, 1)), 0.2, 2);
}
function svgToPng(svgStr, W, H) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d'); g.fillStyle = PAPER; g.fillRect(0, 0, W, H); g.drawImage(img, 0, 0, W, H);
      res(c.toDataURL('image/png'));
    };
    img.onerror = rej;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
  });
}
async function exportPng() {
  const sc = scene(), { svg: s, W, H } = buildExportSvg(sc, pickScale(sc));
  try { download(`${slug(proj.name)}-${slug(sc.name)}.png`, await svgToPng(s, W, H)); toast('PNG diunduh'); }
  catch { toast('Gagal membuat PNG'); }
}
function exportSvgFile() {
  const sc = scene(), { svg: s } = buildExportSvg(sc, 1);
  download(`${slug(proj.name)}-${slug(sc.name)}.svg`, s, 'image/svg+xml'); toast('SVG diunduh');
}
async function exportPdf(all) {
  const w = window.open('', '_blank');
  if (!w) { toast('Pop-up diblokir browser — izinkan pop-up untuk mencetak PDF'); return; }
  w.document.write('<p style="font-family:sans-serif;padding:20px">Menyiapkan PDF…</p>');
  const scenes = all ? proj.scenes : [scene()];
  const pages = [];
  for (const sc of scenes) { const { svg: s, W, H } = buildExportSvg(sc, pickScale(sc)); pages.push({ sc, png: await svgToPng(s, W, H) }); }
  const date = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  const table = (head, rows) => rows.length ? `<table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '';
  const page = ({ sc, png }) => {
    const items = sc.items, cn = commentNums(sc);
    const rooms = items.filter(i => i.type === 'room').map(r => [r.label, `${num(r.w / 100)} × ${num(r.h / 100)} m`, fmtM2(roomArea(r))]);
    const camList = items.filter(i => i.type === 'camera');
    const shots = camList.length ? `<div class="full"><h2>Daftar shot</h2><table><thead><tr><th>Shot</th><th>Kamera</th><th>Rig</th><th>Lensa</th><th>Ukuran</th><th>Gerakan</th><th>Catatan</th><th>Storyboard</th></tr></thead><tbody>${camList.map(c => `<tr><td>${esc(c.shotNo || '')}</td><td>${esc(c.label)}</td><td>${RIGS[c.rig] || ''}</td><td>${r1(c.lens)}mm · ${num(fovOf(c.lens, c.sensor), 1)}°</td><td>${esc(c.shot || '')}</td><td>${esc(c.move || '')}</td><td>${esc(c.notes || '')}</td><td>${c.board ? `<img class="sb" src="${c.board}">` : ''}</td></tr>`).join('')}</tbody></table></div>` : '';
    const cast = items.filter(i => i.type === 'person').map(p => [p.label, p.role === 'crew' ? 'Kru' : 'Aktor', (p.path || []).length + ' titik', p.notes || '']);
    const lights = items.filter(i => i.type === 'light').map(l => [l.label, LIGHT_KINDS[l.kind] || '', (l.watt || '') + 'W', (l.kelvin || '') + 'K', (l.dim ?? 100) + '%', l.notes || '']);
    const furnMap = {};
    items.filter(i => i.type === 'furn').forEach(f => { const k = f.label + '|' + f.w + '×' + f.h; furnMap[k] = (furnMap[k] || 0) + 1; });
    const furn = Object.entries(furnMap).map(([k, n]) => { const [nm, sz] = k.split('|'); return [nm, sz + ' cm', n]; });
    const coms = items.filter(i => i.type === 'comment').map(c => ['#' + cn[c.id], c.text || '', c.done ? 'Selesai' : 'Terbuka']);
    return `<section class="pg"><header><div><small>${esc(proj.name)}</small><h1>${esc(sc.name)}</h1></div><small>${date}</small></header>
      ${sc.synopsis ? `<p class="syn">${esc(sc.synopsis)}</p>` : ''}
      <img src="${png}">
      <div class="cols">
        ${shots}
        ${cast.length ? `<div><h2>Aktor &amp; kru</h2>${table(['Nama', 'Peran', 'Gerakan', 'Catatan'], cast)}</div>` : ''}
        ${lights.length ? `<div><h2>Lampu</h2>${table(['Nama', 'Jenis', 'Daya', 'Suhu', 'Intensitas', 'Catatan'], lights)}</div>` : ''}
        ${rooms.length ? `<div><h2>Ruangan</h2>${table(['Nama', 'Ukuran', 'Luas dalam'], rooms)}</div>` : ''}
        ${furn.length ? `<div><h2>Properti set</h2>${table(['Barang', 'Ukuran', 'Jumlah'], furn)}</div>` : ''}
        ${coms.length ? `<div><h2>Komentar</h2>${table(['No', 'Komentar', 'Status'], coms)}</div>` : ''}
      </div></section>`;
  };
  w.document.open();
  w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>${esc(proj.name)}</title><style>
    @page{size:A4 landscape;margin:12mm}
    body{font-family:"Segoe UI",Roboto,Arial,sans-serif;color:#0B0B0B;margin:0}
    .pg{page-break-after:always;padding:4mm}
    .pg:last-child{page-break-after:auto}
    header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #F5A524;padding-bottom:4px;margin-bottom:5mm}
    h1{font-size:18pt;margin:0} h2{font-size:10pt;text-transform:uppercase;letter-spacing:.05em;margin:5mm 0 2mm}
    small{color:#555}
    img{display:block;max-width:100%;max-height:120mm;margin:0 auto;border:1px solid #0B0B0B}
    .cols{display:grid;grid-template-columns:1fr 1fr;gap:0 8mm}
    table{width:100%;border-collapse:collapse;font-size:9pt}
    th{background:#0B0B0B;color:#fff;text-align:left;padding:3px 6px;font-weight:600}
    td{border-bottom:1px solid #ddd;padding:3px 6px;vertical-align:top}
    .tip{font:13px sans-serif;background:#F5A524;padding:8px 12px;margin-bottom:10px}
    .full{grid-column:1/-1} img.sb{width:42mm;max-height:none;margin:0;border:1px solid #0B0B0B} .syn{margin:0 0 4mm;font-size:10pt;color:#333}
    @media print{.tip{display:none}}
  </style></head><body><div class="tip">Pilih <b>“Simpan sebagai PDF”</b> pada jendela cetak untuk menyimpan file PDF.</div>${pages.map(page).join('')}
  <script>window.onload=()=>setTimeout(()=>window.print(),400)<\/script></body></html>`);
  w.document.close();
}
function exportCsv() {
  const rows = [['Adegan', 'Jenis', 'Nama', 'Lebar (cm)', 'Panjang (cm)', 'X (cm)', 'Y (cm)', 'Rotasi (°)', 'Luas (m²)', 'Lensa (mm)', 'Sudut pandang (°)', 'Jarak (cm)', 'Catatan']];
  for (const sc of proj.scenes) for (const it of sc.items) {
    if (['pen', 'line', 'shape', 'measure'].includes(it.type)) continue;
    const name = it.label || it.text || '';
    rows.push([sc.name, TYPE_NAMES[it.type], name,
      it.type === 'wall' ? r1(segLen(it)) : it.w ?? '', it.type === 'wall' ? it.t ?? 15 : it.h ?? '',
      r1(isPoint(it) ? it.x1 : it.x), r1(isPoint(it) ? it.y1 : it.y), it.rot ?? '',
      it.type === 'room' ? num(roomArea(it) / 10000) : '',
      it.type === 'camera' ? it.lens : '', it.type === 'camera' ? num(fovOf(it.lens, it.sensor), 1) : '', it.range ?? '', it.notes || (it.type === 'comment' ? (it.done ? 'Selesai' : 'Terbuka') : '')]);
  }
  const csv = '﻿' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""').replace(/\n/g, ' ')}"`).join(';')).join('\r\n');
  download(`${slug(proj.name)}-daftar-item.csv`, csv, 'text/csv;charset=utf-8'); toast('Daftar item diunduh (buka dengan Excel)');
}
function exportShots() {
  const rows = [['No. adegan', 'Adegan', 'Shot', 'Kamera', 'Rig', 'Sensor', 'Lensa (mm)', 'Sudut pandang (°)', 'Ukuran shot', 'Gerakan', 'Jarak (cm)', 'Storyboard', 'Catatan']];
  proj.scenes.forEach((sc, si) => sc.items.filter(i => i.type === 'camera').forEach(c => rows.push([si + 1, sc.name, c.shotNo || '', c.label, RIGS[c.rig] || '', (SENSORS[c.sensor] || SENSORS.s35).name, c.lens, num(fovOf(c.lens, c.sensor), 1), c.shot || '', c.move || '', c.range, c.board ? 'Ada' : '', c.notes || ''])));
  if (rows.length < 2) { toast('Belum ada kamera di proyek ini'); return; }
  const csv = '\uFEFF' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""').replace(/\n/g, ' ')}"`).join(';')).join('\r\n');
  download(`${slug(proj.name)}-daftar-shot.csv`, csv, 'text/csv;charset=utf-8'); toast('Daftar shot diunduh (buka dengan Excel)');
}
// ---------- Impor naskah ----------
function parseScript(text, fname) {
  const out = []; let cur = null;
  const push = hd => { cur = { heading: hd.replace(/\s+/g, ' ').trim(), chars: [], action: '' }; out.push(cur); };
  const addChar = raw => { const n = raw.replace(/\(.*?\)/g, '').replace(/[\^@]/g, '').replace(/\s+/g, ' ').trim(); if (n && n.length <= 40 && !cur.chars.includes(n)) cur.chars.push(n); };
  if (/\.fdx$/i.test(fname) || /<FinalDraft/i.test(text)) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    doc.querySelectorAll('Paragraph').forEach(p => {
      const t = p.getAttribute('Type'), str = Array.from(p.querySelectorAll('Text')).map(x => x.textContent).join('').trim();
      if (!str) return;
      if (t === 'Scene Heading') push(str.toUpperCase());
      else if (cur && t === 'Character') addChar(str);
      else if (cur && t === 'Action' && !cur.action) cur.action = str;
    });
    return out;
  }
  const lines = text.replace(/\r/g, '').split('\n');
  const HEAD = /^(\.(?!\.)|(INT|EXT|EST|INT\.?\/EXT|I\/E)[.\s])/i;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim(), prevBlank = i === 0 || !lines[i - 1].trim(), next = (lines[i + 1] || '').trim();
    if (!l) continue;
    if (prevBlank && HEAD.test(l)) { push(l.replace(/^\./, '').replace(/#.*#\s*$/, '').toUpperCase()); continue; }
    if (!cur) continue;
    const cue = l.replace(/^@/, '').replace(/\s*\^$/, '');
    const bare = cue.replace(/\(.*?\)/g, '').trim();
    const isCue = l.startsWith('@') || (bare && bare === bare.toUpperCase() && /[A-Z]/.test(bare) && bare.length <= 30 && !/[.!?:,]$/.test(bare) && !/^(FADE|CUT|DISSOLVE|SMASH|MATCH)/.test(bare));
    if (prevBlank && next && isCue) { addChar(cue); continue; }
    if (!cur.action && prevBlank && !isCue) cur.action = l;
  }
  return out;
}
function importScriptText(text, fname) {
  const parsed = parseScript(text, fname);
  if (!parsed.length) { toast('Tidak ada adegan ditemukan. Judul adegan harus diawali INT. atau EXT.'); return; }
  if (proj.scenes.length === 1 && !proj.scenes[0].items.length) proj.scenes = [];
  const start = proj.scenes.length;
  let actors = 0;
  parsed.forEach((p, i) => {
    const sc = newScene(p.heading); sc.synopsis = p.action || '';
    p.chars.forEach((c, j) => { actors++; sc.items.push({ id: uid(), type: 'person', role: 'actor', label: c, x: 100 + (j % 6) * 120, y: 150 + Math.floor(j / 6) * 140, rot: 0, notes: '', path: [] }); });
    if (!p.chars.length) sc.items.push({ id: uid(), type: 'note', x: 200, y: 100, w: 260, h: 120, rot: 0, text: p.action || 'Tambahkan set, kamera & aktor untuk adegan ini.', color: ACC });
    proj.scenes.push(sc);
  });
  switchScene(proj.scenes[start].id); renderScenes(); fit();
  toast(`${parsed.length} adegan & ${actors} aktor diimpor dari naskah`);
}
$('#fileScript').addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (/\.pdf$/i.test(f.name)) { toast('PDF belum didukung — simpan naskah sebagai .fountain, .fdx atau .txt'); return; }
  const rd = new FileReader();
  rd.onload = () => importScriptText(String(rd.result), f.name);
  rd.readAsText(f);
});
function exportJson() {
  saveNow();
  download(`${slug(proj.name)}.denah.json`, JSON.stringify({ app: 'DenahKu', version: 1, project: proj }, null, 1), 'application/json');
  toast('Cadangan proyek diunduh');
}
$('#fileJson').addEventListener('change', e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const data = JSON.parse(rd.result), p = data.project || data;
      if (!p || !Array.isArray(p.scenes) || !p.scenes.length) throw new Error('format');
      p.id = uid(); p.name = (p.name || 'Proyek impor') + ' (impor)';
      p.scenes.forEach(s => { s.id = s.id || uid(); s.items = Array.isArray(s.items) ? s.items : []; });
      p.active = p.scenes[0].id;
      saveNow(); storeProject(p); openProject(p); toast('Proyek berhasil diimpor');
    } catch { toast('File tidak valid — pilih file cadangan .denah.json'); }
  };
  rd.readAsText(f);
});

// ============ Proyek ============
function openModal(id) { $('#' + id).hidden = false; }
function closeModals() { $$('.modal').forEach(m => { m.hidden = true; }); }
$$('.modal').forEach(m => m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) closeModals(); }));
function timeAgo(t) {
  const d = (Date.now() - t) / 1000;
  if (d < 60) return 'baru saja';
  if (d < 3600) return Math.floor(d / 60) + ' menit lalu';
  if (d < 86400) return Math.floor(d / 3600) + ' jam lalu';
  return new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}
function renderProjectList() {
  const q = $('#projSearch').value.trim().toLowerCase();
  const list = readIndex().filter(p => p.name.toLowerCase().includes(q));
  $('#projList').innerHTML = list.length ? list.map(p => `<li data-pid="${p.id}" class="${p.id === proj.id ? 'on' : ''}"><div><b>${esc(p.name)}</b><small>${p.scenes} denah · ${p.items} objek · diubah ${timeAgo(p.updated)}</small></div><div class="pa">${p.id === proj.id ? '<button data-pact="close">Sedang dibuka</button>' : '<button data-pact="open">Buka</button>'}<button data-pact="dup">Duplikat</button><button data-pact="del">Hapus</button></div></li>`).join('')
    : '<li class="empty">Tidak ada proyek.</li>';
}
function openProjects() { saveNow(); renderProjectList(); openModal('mProjects'); $('#projSearch').value = ''; $('#projSearch').focus(); }
$('#btnProjects').onclick = openProjects;
$('#projSearch').addEventListener('input', renderProjectList);
$('#btnNewProj').onclick = () => {
  saveNow();
  const p = newProject($('#newProjName').value.trim() || 'Proyek baru');
  $('#newProjName').value = '';
  storeProject(p); openProject(p); closeModals(); toast('Proyek baru dibuat');
};
$('#newProjName').addEventListener('keydown', e => { if (e.key === 'Enter') $('#btnNewProj').click(); });
$('#projList').addEventListener('click', e => {
  const b = e.target.closest('[data-pact]'); if (!b) return;
  const id = b.closest('li').dataset.pid;
  if (b.dataset.pact === 'close') closeModals();
  if (b.dataset.pact === 'open') { saveNow(); const p = loadProject(id); if (p) { openProject(p); closeModals(); } }
  if (b.dataset.pact === 'dup') {
    saveNow(); const p = loadProject(id); if (!p) return;
    p.id = uid(); p.name += ' (salinan)'; storeProject(p); localStorage.setItem(LAST, proj.id); renderProjectList();
  }
  if (b.dataset.pact === 'del') {
    const meta = readIndex().find(x => x.id === id);
    if (!confirm(`Hapus proyek “${meta ? meta.name : ''}” secara permanen?`)) return;
    removeProject(id);
    if (id === proj.id) {
      const rest = readIndex();
      const p = rest.length ? loadProject(rest[0].id) : newProject('Proyek baru');
      if (!rest.length) storeProject(p);
      openProject(p);
    }
    renderProjectList();
  }
});

function migrate(p) {
  p.scenes.forEach(sc => sc.items.forEach(it => {
    if (it.type === 'camera') {
      if (!it.rig) it.rig = 'tripod';
      if (!it.sensor) it.sensor = 's35';
      if (!BODIES[it.body]) it.body = 'fx30';
      if (!it.shot) it.shot = 'MS';
      if (!it.move) it.move = 'Statis';
      if (!it.path) it.path = [];
      it.label = String(it.label || 'Kamera').replace(/CCTV/gi, 'Kamera');
      if (/cctv/i.test(it.notes || '')) it.notes = '';
    }
    if (it.type === 'light' && !it.kind) { it.kind = it.angle > 0 ? 'fresnel' : 'practical'; it.kelvin = it.kelvin || 3200; it.watt = it.watt || 0; it.dim = it.dim ?? 100; }
    if (it.type === 'person') { if (!it.role) it.role = 'actor'; if (!it.path) it.path = []; }
  }));
  return p;
}
function openProject(p) {
  proj = migrate(p);
  if (!proj.scenes.find(s => s.id === proj.active)) proj.active = proj.scenes[0].id;
  undoStack = []; redoStack = []; st.sel = new Set(); st.temp = null; st.chain = null;
  $('#projectName').value = p.name;
  document.title = p.name + ' — DenahKu';
  history.replaceState(null, '', '?p=' + p.id);
  try { storeProject(p); } catch { /* abaikan */ }
  renderScenes(); renderProps(); fit(); setSave('Tersimpan');
}

// ============ Contoh proyek ============
function demoProject() {
  const s1 = newScene('ADEGAN 12 — INT. KAFE KOPI - MALAM'), s2 = newScene('ADEGAN 13 — EXT. TERAS KAFE - SORE');
  s1.synopsis = 'Bayu datang terlambat dua jam. Rani sudah menunggu di meja dekat jendela. Mereka bertengkar pelan tentang rencana pindah ke Jogja.';
  s2.synopsis = 'Rani keluar ke teras. Bayu mengejarnya dan mereka berdamai di bawah cahaya sore.';
  const mk = arr => o => arr.push({ id: uid(), rot: 0, ...o });
  const I = [], add = mk(I);
  const F = (shape, label, x, y, w, h, rot = 0) => add({ type: 'furn', shape, label, x, y, w, h, rot });
  add({ type: 'room', label: 'Set: Kafe', x: 500, y: 400, w: 1000, h: 800, t: 20 });
  add({ type: 'room', label: 'Dapur', x: 850, y: 150, w: 300, h: 300, t: 15 });
  add({ type: 'door', label: 'Pintu Utama', x: 500, y: 800, w: 160, h: 26, double: true, flip: false, mirror: false });
  add({ type: 'door', label: 'Pintu Dapur', x: 700, y: 220, w: 90, h: 21, rot: 90, double: false, flip: false, mirror: false });
  add({ type: 'window', label: 'Jendela', x: 200, y: 800, w: 240, h: 20 });
  add({ type: 'window', label: 'Jendela', x: 820, y: 800, w: 200, h: 20 });
  add({ type: 'window', label: 'Jendela', x: 0, y: 420, w: 240, h: 20, rot: 90 });
  F('counter', 'Meja Bar', 400, 90, 320, 60);
  F('counter', 'Meja Kasir', 140, 90, 140, 60);
  F('machine', 'Mesin Kopi', 330, 88, 60, 45);
  F('fridge', 'Kulkas Display', 610, 60, 70, 70);
  [300, 360, 420, 480].forEach(x => F('round', 'Stool', x, 160, 35, 35));
  [[170, 420], [170, 620]].forEach(([x, y]) => { F('round', 'Meja Bundar', x, y, 70, 70); F('chair', 'Kursi', x - 60, y, 45, 45, 270); F('chair', 'Kursi', x + 60, y, 45, 45, 90); });
  F('rect', 'Meja Rani & Bayu', 450, 430, 120, 80);
  F('chair', 'Kursi', 420, 365, 45, 45, 0); F('chair', 'Kursi', 480, 365, 45, 45, 0);
  F('chair', 'Kursi', 420, 495, 45, 45, 180); F('chair', 'Kursi', 480, 495, 45, 45, 180);
  F('plant', 'Tanaman', 50, 750, 50, 50); F('plant', 'Tanaman', 640, 750, 50, 50); F('plant', 'Tanaman', 50, 250, 50, 50);
  F('stove', 'Kompor', 920, 45, 90, 60); F('sink', 'Bak Cuci', 790, 45, 100, 60);
  add({ type: 'person', role: 'actor', label: 'RANI', x: 420, y: 492, rot: 0, notes: 'Duduk sejak awal adegan, memutar-mutar cangkir.', path: [] });
  add({ type: 'person', role: 'actor', label: 'BAYU', x: 560, y: 740, rot: 0, notes: 'Masuk dari pintu utama, basah kehujanan.', path: [[640, 560], [580, 330], [482, 366]] });
  add({ type: 'person', role: 'actor', label: 'BARISTA', x: 420, y: 35, rot: 180, notes: 'Background action: membersihkan mesin kopi.', path: [] });
  add({ type: 'camera', rig: 'dolly', label: 'Kamera A', shotNo: '12A', x: 870, y: 640, rot: 295, lens: 24, sensor: 's35', range: 700, shot: 'WS', move: 'Dolly In', notes: 'Master shot. Dolly in pelan saat Bayu duduk.', board: null, path: [[760, 585]] });
  F('track', 'Rel Dolly', 812, 610, 240, 62, 27);
  add({ type: 'camera', rig: 'tripod', label: 'Kamera B', shotNo: '12B', x: 500, y: 270, rot: 202, lens: 50, sensor: 's35', range: 320, shot: 'OTS', move: 'Statis', notes: 'Over the shoulder Bayu ke Rani.', board: null, path: [] });
  add({ type: 'camera', rig: 'gimbal', label: 'Kamera C', shotNo: '12C', x: 700, y: 770, rot: 330, lens: 35, sensor: 's35', range: 450, shot: 'MS', move: 'Tracking', notes: 'Ikuti Bayu dari pintu sampai meja.', board: null, path: [[720, 560], [650, 320]] });
  add({ type: 'light', kind: 'fresnel', label: 'Key — Fresnel 650W', x: 250, y: 600, rot: 57, angle: 35, range: 400, watt: 650, kelvin: 3200, dim: 80, notes: 'Key untuk Rani, gel CTO ½.' });
  add({ type: 'light', kind: 'cob', mod: 'dome', label: 'Fill — Aputure LS 600d + Light Dome', x: 660, y: 400, rot: 249, angle: 90, range: 320, watt: 600, kelvin: 3200, dim: 40, notes: 'Pakai grid 40° supaya tidak tumpah ke dinding.' });
  add({ type: 'light', kind: 'hmi', label: 'HMI 1.8K (cahaya bulan)', x: 200, y: 930, rot: 0, angle: 30, range: 520, watt: 1800, kelvin: 5600, dim: 60, notes: 'Dari luar jendela, efek cahaya bulan.' });
  add({ type: 'light', kind: 'practical', label: 'Lampu gantung', x: 300, y: 520, rot: 0, angle: 0, range: 220, watt: 60, kelvin: 2700, dim: 100, notes: '' });
  add({ type: 'light', kind: 'practical', label: 'Lampu gantung', x: 640, y: 500, rot: 0, angle: 0, range: 220, watt: 60, kelvin: 2700, dim: 100, notes: '' });
  add({ type: 'light', kind: 'tube', label: 'Tube LED (bar)', x: 400, y: 20, rot: 180, angle: 120, range: 200, watt: 30, kelvin: 3200, dim: 70, notes: '' });
  add({ type: 'person', role: 'crew', label: 'Boom Operator', x: 270, y: 330, rot: 120, notes: '', path: [] });
  F('boom', 'Boom Mic', 345, 380, 24, 200, 125);
  F('reflector', 'Reflektor', 340, 560, 100, 10, 35);
  F('monitor', 'Monitor Sutradara', 1170, 560, 70, 60);
  F('dirchair', 'Kursi Sutradara', 1170, 650, 55, 50);
  add({ type: 'person', role: 'crew', label: 'Sutradara', x: 1170, y: 650, rot: 0, notes: '', path: [] });
  add({ type: 'person', role: 'crew', label: 'DOP', x: 1250, y: 650, rot: 0, notes: '', path: [] });
  F('slate', 'Clapperboard', 1100, 740, 30, 26);
  F('applebox', 'Apple Box', 1240, 740, 50, 30);
  add({ type: 'note', x: 1260, y: 230, w: 240, h: 150, text: 'Urutan ambil gambar: 12A master → 12C tracking → 12B OTS. Hujan buatan mulai sebelum Bayu masuk.', color: ACC });
  add({ type: 'comment', x: 200, y: 760, text: 'Cek pantulan HMI di kaca jendela saat Kamera A dolly in.', done: false, created: Date.now() });
  add({ type: 'measure', x1: 0, y1: 870, x2: 1000, y2: 870 });
  add({ type: 'text', x: 500, y: -90, text: 'ADEGAN 12 — INT. KAFE KOPI - MALAM', size: 38, bold: true, color: INK });
  s1.items = I;
  const J = [], add2 = mk(J);
  add2({ type: 'room', label: 'Teras', x: 500, y: 200, w: 1000, h: 400, t: 10 });
  [[200, 200], [800, 200]].forEach(([x, y]) => {
    add2({ type: 'furn', shape: 'round', label: 'Meja Bundar', x, y, w: 80, h: 80 });
    [0, 90, 180, 270].forEach(r => { const a = rad(r - 90); add2({ type: 'furn', shape: 'chair', label: 'Kursi', x: r1(x - Math.cos(a) * 70), y: r1(y - Math.sin(a) * 70), w: 45, h: 45, rot: r }); });
  });
  add2({ type: 'furn', shape: 'plant', label: 'Tanaman Besar', x: 60, y: 60, w: 90, h: 90 });
  add2({ type: 'furn', shape: 'plant', label: 'Tanaman Besar', x: 940, y: 60, w: 90, h: 90 });
  add2({ type: 'person', role: 'actor', label: 'RANI', x: 450, y: 60, rot: 180, notes: 'Keluar dari kafe, berhenti di tengah teras.', path: [[480, 230]] });
  add2({ type: 'person', role: 'actor', label: 'BAYU', x: 520, y: 40, rot: 180, notes: 'Menyusul Rani.', path: [[540, 220]] });
  add2({ type: 'camera', rig: 'tripod', label: 'Kamera A', shotNo: '13A', x: 500, y: 560, rot: 0, lens: 35, sensor: 's35', range: 600, shot: 'FS', move: 'Statis', notes: '', board: null, path: [] });
  add2({ type: 'camera', rig: 'drone', label: 'Kamera D', shotNo: '13D', x: 900, y: 520, rot: 315, lens: 24, sensor: 'm43', range: 900, shot: 'EWS', move: 'Crane Naik', notes: 'Drone naik pelan di akhir adegan.', board: null, path: [] });
  add2({ type: 'furn', shape: 'reflector', label: 'Reflektor', x: 380, y: 300, w: 100, h: 10, rot: 330 });
  s2.items = J;
  s2.sun = { on: true, city: 'yogyakarta', date: todayISO(), time: '16:30', north: 0 };
  return { id: uid(), name: 'Contoh: Film Pendek “Kopi Terakhir”', created: Date.now(), updated: Date.now(), active: s1.id, scenes: [s1, s2] };
}

// ============ Status & toast ============
function updateStatus() {
  const n = scene().items.length, s = st.sel.size;
  $('#stCount').textContent = `${n} objek${s ? ` · ${s} dipilih` : ''}`;
}
let toastT;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2400);
}

// ============ Mulai ============
const CAM_ELEV = { tripod: 150, dolly: 130, gimbal: 150, handheld: 160, crane: 300, drone: 1200 };
window.DK = {
  items: () => visibleItems(),
  corners: it => corners(it),
  fovOf, lensBand, esc,
  sensorName: sn => (SENSORS[sn] || SENSORS.s35).name,
  patch(id, props) { const it = byId(id); if (!it) return; snapshot(); Object.assign(it, props); changed(); },
  setBoard(id, url) { const it = byId(id); if (!it) return; snapshot(); it.board = url; st.sel = new Set([id]); changed(); toast('Frame disimpan ke storyboard ' + (it.shotNo || it.label)); },
};
propsEl.addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.fold) d.open ? st.openFold.add(d.dataset.fold) : st.openFold.delete(d.dataset.fold); }, true);
function init() {
  $("#svg defs").insertAdjacentHTML("beforeend", DEFS_SVG);
  const q = new URLSearchParams(location.search);
  let p = null;
  if (q.get('baru') !== null) { p = newProject('Proyek baru'); }
  else {
    const id = q.get('p') || localStorage.getItem(LAST);
    p = id && loadProject(id);
    if (!p) { const list = readIndex(); p = list.length ? loadProject(list[0].id) : null; }
    if (p && p.name === 'Contoh: Kafe Kopi') { removeProject(p.id); p = null; }
    if (!p) { const list = readIndex(); p = list.length ? loadProject(list[0].id) : null; }
    if (!p) p = demoProject();
  }
  openProject(p);
  renderLibTabs();
  setTool('select');
}
window.addEventListener('resize', () => updateView());
window.addEventListener('beforeunload', () => { try { storeProject(proj); } catch { /* abaikan */ } });
init();
})();
