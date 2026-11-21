// ساخت مدل سبک آناتومی برای صفحهٔ اصلی از دادهٔ BodyParts3D (مخزن human-atlas).
// خروجی: یک فایل دودویی gzip با سرآیند JSON؛ هر گروه یک مش ادغام‌شده با مختصات ۱۶ بیتی.
// اجرا: node build-model.mjs <پوشهٔ داده> <فایل خروجی> <hi|lo>
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;

const [dataDir, outFile, level = 'hi'] = process.argv.slice(2);
const LO = level === 'lo';
const atlas = JSON.parse(fs.readFileSync(dataDir + '/atlas.json', 'utf8'));
const chunks = atlas.chunks.map((c, i) => zlib.gunzipSync(fs.readFileSync(`${dataDir}/body-${i}.bin.gz`)));

const CARPAL = /capitate|hamate|lunate|pisiform|scaphoid|trapezium|trapezoid|triquetral|metacarpal|finger|thumb/i;
const TARSAL = /calcaneus|cuboid|cuneiform bone|navicular|talus|sesamoid|metatarsal|toe/i;
// [گروه، نسبت مثلث hi، نسبت lo، حداقل مثلث]
function classify(p) {
  const n = p.name, s = p.system;
  if (s === 'integumentary') return n === 'Skin' ? ['skin', 0.30, 0.14, 400] : null;
  if (s === 'cardiac') return /^Wall of/.test(n) ? ['heart', 0.55, 0.3, 200] : null;
  if (s !== 'skeletal') return null;
  if (/fibularis|iliotibial|tibialis|subscapularis|levator|Gingiva|Hyoid/i.test(n)) return null;
  if (/cartilage/i.test(n) && !/costal/i.test(n)) return null;
  if (/^Intervertebral dis[kc]/i.test(n)) return n === 'Intervertebral disk of fourth lumbar vertebra' ? ['disc', 0.6, 0.4, 200] : ['discs', 0.2, 0.1, 96];
  if (/tooth/i.test(n)) return ['skull', 0.06, 0.04, 40];
  if (/Ethmoid|Sphenoid|palatine|Vomer|concha|lacrimal/i.test(n)) return null;   // استخوان‌های داخلی جمجمه: سر را شلوغ می‌کردند
  if (/Frontal|parietal|Occipital|temporal|maxilla|Mandible|zygomatic|nasal bone/i.test(n)) return ['skull', 0.34, 0.16, 120];
  if (/^(Atlas|Axis)$|cervical vertebra$/i.test(n)) return ['cervical', 0.5, 0.26, 200];
  if (/thoracic vertebra$/i.test(n)) return ['thoracic', 0.42, 0.2, 200];
  if (/lumbar vertebra$/i.test(n)) return ['lumbar', 0.6, 0.3, 300];
  if (/ rib$|costal cartilage|sternum|Manubrium|Xiphoid/i.test(n)) return ['ribs', 0.42, 0.2, 120];
  if (/clavicle|scapula/i.test(n)) return ['shoulder', 0.3, 0.14, 200];
  if (/humerus|radius|ulna/i.test(n)) return ['arms', 0.8, 0.5, 200];
  if (CARPAL.test(n)) return ['arms', 0.45, 0.25, 36];
  if (/hip bone|Sacrum/i.test(n)) return ['pelvis', 0.6, 0.3, 300];
  if (n === 'Left patella') return ['knee', 1, 0.7, 120];
  if (/femur|tibia|fibula|patella/i.test(n)) return ['legs', 0.9, 0.6, 200];
  if (TARSAL.test(n)) return ['legs', 0.45, 0.25, 36];
  console.warn('unclassified skeletal:', n);
  return null;
}

// پوست: برجستگی ناحیهٔ تناسلی تا سطح صافِ پایین شکم عقب برده می‌شود (مدل خنثی)
const GROIN = [[0.745, 0.004], [0.77, 0.030], [0.80, 0.052], [0.84, 0.066], [0.878, 0.079]];
function smoothGroin(pos) {
  const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < pos.length; i += 3) {
    const x = Math.abs(pos[i]), y = pos[i + 1];
    if (x > 0.05 || y < GROIN[0][0] || y > GROIN[GROIN.length - 1][0]) continue;
    let k = 0; while (y > GROIN[k + 1][0]) k++;
    const f = (y - GROIN[k][0]) / (GROIN[k + 1][0] - GROIN[k][0]);
    const lim = GROIN[k][1] + (GROIN[k + 1][1] - GROIN[k][1]) * f + ss(0.026, 0.05, x) * 0.06;
    if (pos[i + 2] > lim) pos[i + 2] = lim;
  }
}

const groups = new Map();
let srcTris = 0;
for (const p of atlas.parts) {
  const c = classify(p);
  if (!c) continue;
  const [g, rHi, rLo, minTris] = c, b = chunks[p.chunk];
  // کپی به آرایه‌های هم‌تراز
  const pos0 = new Float32Array(b.buffer.slice(b.byteOffset + p.positions, b.byteOffset + p.positions + p.vertexCount * 12));
  const idx0 = new Uint32Array(b.buffer.slice(b.byteOffset + p.indices, b.byteOffset + p.indices + p.indexCount * 4));
  // جوش‌دادن رأس‌های هم‌مکان (منبع رأس‌ها را در لبه‌ها تکرار کرده) تا ساده‌سازی و نرمال‌ها پیوسته شوند
  const wmap = new Map(), wre = new Uint32Array(p.vertexCount), wp = [];
  for (let i = 0; i < p.vertexCount; i++) {
    const k = Math.round(pos0[i * 3] * 20000) + ',' + Math.round(pos0[i * 3 + 1] * 20000) + ',' + Math.round(pos0[i * 3 + 2] * 20000);
    let w = wmap.get(k);
    if (w === undefined) { w = wp.length / 3; wmap.set(k, w); wp.push(pos0[i * 3], pos0[i * 3 + 1], pos0[i * 3 + 2]); }
    wre[i] = w;
  }
  const pos = new Float32Array(wp), tmp = [];
  if (g === 'skin') smoothGroin(pos);
  for (let i = 0; i < idx0.length; i += 3) { const A = wre[idx0[i]], B = wre[idx0[i + 1]], C = wre[idx0[i + 2]]; if (A !== B && B !== C && A !== C) tmp.push(A, B, C); }
  const idx = new Uint32Array(tmp);
  srcTris += idx.length / 3;
  const ratio = LO ? rLo : rHi;
  const target = Math.min(idx.length, Math.max(minTris * 3, Math.floor(idx.length * ratio / 3) * 3));
  let out = idx;
  if (target < idx.length) out = MeshoptSimplifier.simplify(idx, pos, 3, target, g === 'skin' ? 0.02 : 0.05)[0];
  if (!groups.has(g)) groups.set(g, { pos: [], idx: [], vc: 0 });
  const G = groups.get(g);
  // فشرده‌سازی رأس‌های بی‌استفاده
  const map = new Int32Array(pos.length / 3).fill(-1);
  for (let i = 0; i < out.length; i++) {
    const v = out[i];
    if (map[v] < 0) { map[v] = G.vc++; G.pos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); }
    G.idx.push(map[v]);
  }
  (G.parts ??= []).push({ name: p.name, bounds: p.bounds });
}

// محدودهٔ کلی برای کوانتیزه‌کردن
const bmin = [1e9, 1e9, 1e9], bmax = [-1e9, -1e9, -1e9];
for (const G of groups.values()) for (let i = 0; i < G.pos.length; i++) { const a = i % 3; if (G.pos[i] < bmin[a]) bmin[a] = G.pos[i]; if (G.pos[i] > bmax[a]) bmax[a] = G.pos[i]; }
const bsize = bmax.map((v, i) => v - bmin[i]);
const zig = d => { d = (d << 16) >> 16; return ((d << 1) ^ (d >> 15)) & 0xffff; };

const ORDER = ['skin', 'skull', 'cervical', 'thoracic', 'lumbar', 'discs', 'disc', 'ribs', 'shoulder', 'arms', 'pelvis', 'legs', 'knee', 'heart'];
const meta = [], blocks = [];
let tris = 0, verts = 0;
for (const name of ORDER) {
  const G = groups.get(name);
  if (!G) { console.warn('missing group', name); continue; }
  let idx = new Uint32Array(G.idx), pos = new Float32Array(G.pos);
  // مرتب‌سازی برای فشرده‌سازی بهتر و کش رأس
  const [remap, unique] = MeshoptEncoder.reorderMesh(idx, true, true);
  const npos = new Float32Array(unique * 3);
  for (let i = 0; i < remap.length; i++) { const n = remap[i]; if (n === 0xffffffff) continue; npos.set(pos.subarray(i * 3, i * 3 + 3), n * 3); }
  pos = npos;
  if (unique > 65535) throw new Error(`group ${name} has ${unique} vertices (>65535)`);
  const q = new Uint16Array(unique * 3), c = [0, 0, 0], mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
  const prev = [0, 0, 0];
  for (let i = 0; i < unique; i++) for (let a = 0; a < 3; a++) {
    const v = pos[i * 3 + a];
    c[a] += v; if (v < mn[a]) mn[a] = v; if (v > mx[a]) mx[a] = v;
    const qi = Math.round((v - bmin[a]) / bsize[a] * 65535);
    q[i * 3 + a] = zig(qi - prev[a]); prev[a] = qi;
  }
  const qi = new Uint16Array(idx.length);
  let pi = 0;
  for (let i = 0; i < idx.length; i++) { qi[i] = zig(idx[i] - pi); pi = idx[i]; }
  meta.push({ n: name, vc: unique, ic: idx.length, c: mn.map((v, a) => +((v + mx[a]) / 2).toFixed(4)), mn: mn.map(v => +v.toFixed(4)), mx: mx.map(v => +v.toFixed(4)) });
  blocks.push(Buffer.from(q.buffer), Buffer.from(qi.buffer));
  tris += idx.length / 3; verts += unique;
}

let json = JSON.stringify({ v: 1, src: 'BodyParts3D 4.0, (c) DBCLS, CC BY 4.0', bmin: bmin.map(v => +v.toFixed(5)), bsize: bsize.map(v => +v.toFixed(5)), groups: meta });
while ((8 + Buffer.byteLength(json)) % 4) json += ' ';
const head = Buffer.alloc(8); head.write('PZB1', 0, 'latin1'); head.writeUInt32LE(Buffer.byteLength(json), 4);
const raw = Buffer.concat([head, Buffer.from(json), ...blocks]);
const gz = zlib.gzipSync(raw, { level: 9 });
fs.writeFileSync(outFile, gz);
console.log(JSON.stringify({ level, srcTris, tris, verts, rawKB: Math.round(raw.length / 1024), gzKB: Math.round(gz.length / 1024) }));
for (const m of meta) console.log(m.n.padEnd(9), String(m.ic / 3).padStart(7), 'tris', String(m.vc).padStart(6), 'v  center', m.c.join(','), ' min', m.mn.join(','), ' max', m.mx.join(','));
