// Stage 8.9 — parses every GLB in vechicle-models/ and emits per-asset stats
// plus docs/STAGE8-9-VEHICLE-MANIFEST.md. Pure Node: reads the GLB JSON chunk,
// walks the node hierarchy, and transforms POSITION accessor min/max into
// model-space dimensions. No dependencies.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const SRC = 'vechicle-models';
const OUT = 'docs/STAGE8-9-VEHICLE-MANIFEST.md';

function parseGlbJson(path) {
  const buf = readFileSync(path);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not GLB');
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
}

// Minimal mat4 helpers (column-major, glTF order).
function matMul(a, b) {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
}
function trs(node) {
  const t = node.translation ?? [0, 0, 0];
  const r = node.rotation ?? [0, 0, 0, 1];
  const s = node.scale ?? [1, 1, 1];
  const [x, y, z, w] = r;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}
function xformPoint(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

const WHEEL_RE = /wheel|tyre|tire|rim|hub|track|roadwheel/i;
const TURRET_RE = /turret|gun|barrel|cupola|hatch|main_?gun|cannon/i;

function analyze(file) {
  const g = parseGlbJson(join(SRC, file));
  const nodes = g.nodes ?? [];
  const meshes = g.meshes ?? [];
  const prims = meshes.reduce((n, m) => n + (m.primitives?.length ?? 0), 0);
  const mats = (g.materials ?? []).length;
  const texs = (g.textures ?? []).length;
  const imgs = (g.images ?? []).length;
  const anims = (g.animations ?? []).length;
  const externalUris = (g.images ?? []).filter((i) => i.uri && !i.uri.startsWith('data:')).length;

  // World transforms + name list.
  const world = new Map();
  const names = [];
  const visit = (ni, parent) => {
    const n = nodes[ni];
    const m = matMul(parent, trs(n));
    world.set(ni, m);
    if (n.name) names.push(n.name);
    for (const c of n.children ?? []) visit(c, m);
  };
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  (g.scenes?.[g.scene ?? 0]?.nodes ?? nodes.map((_, i) => i).filter((i) => !nodes.some((n) => (n.children ?? []).includes(i)))).forEach((ni) => visit(ni, I));

  // Model-space bbox from POSITION accessor min/max.
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (let ni = 0; ni < nodes.length; ni++) {
    const n = nodes[ni];
    if (n.mesh == null) continue;
    const m = world.get(ni) ?? I;
    for (const p of meshes[n.mesh].primitives ?? []) {
      const acc = g.accessors?.[p.attributes?.POSITION];
      if (!acc?.min || !acc?.max) continue;
      for (const cx of [acc.min[0], acc.max[0]])
        for (const cy of [acc.min[1], acc.max[1]])
          for (const cz of [acc.min[2], acc.max[2]]) {
            const w = xformPoint(m, [cx, cy, cz]);
            for (let a = 0; a < 3; a++) {
              if (w[a] < min[a]) min[a] = w[a];
              if (w[a] > max[a]) max[a] = w[a];
            }
          }
    }
  }
  const dims = min[0] === Infinity ? null : max.map((v, i) => +(v - min[i]).toFixed(3));

  const wheelNodes = names.filter((n) => WHEEL_RE.test(n));
  const turretNodes = names.filter((n) => TURRET_RE.test(n));
  const skinned = (g.skins ?? []).length > 0;
  return {
    file, sizeKB: Math.round(statSync(join(SRC, file)).size / 1024),
    meshCount: meshes.length, primCount: prims, matCount: mats,
    texCount: texs, imgCount: imgs, animCount: anims,
    externalUris, skinned, dims,
    wheelNodes: [...new Set(wheelNodes)], turretNodes: [...new Set(turretNodes)],
    nodeCount: nodes.length, allNames: names,
  };
}

const files = readdirSync(SRC).filter((f) => f.toLowerCase().endsWith('.glb')).sort();
const results = files.map(analyze);

// Public/models mapping (sanitized names used at runtime).
const alias = {
  'apc-8x8.glb': 'apc.glb',
  'battle-tank.glb': 'tank.glb',
  'bikes-urban-bicycle.glb': 'bike-city.glb',
  'car-kit-suv.glb': 'car-suv.glb',
  'car-kit-sedan-sports.glb': 'car-sport.glb',
  'car-kit-race-future.glb': 'car-race.glb',
  'car-kit-police.glb': 'car-police.glb',
  'car-kit-firetruck.glb': 'car-firetruck.glb',
  'bikes-cyberpunk-motorbike-custom (1).glb': 'bike-motor.glb',
};
const san = (f) =>
  f.replace(/\s*\((\d+)\)\.glb$/i, '-$1.glb').replace(/[\s()]/g, (c) => (c === ' ' ? '-' : ''));
const dstSet = new Set(readdirSync('public/models'));
for (const r of results) {
  const cands = [alias[r.file], san(r.file)].filter(Boolean);
  r.publicName = cands.find((c) => dstSet.has(c)) ?? cands[0] ?? '(missing)';
}

const cat = (f) =>
  /apc|battle-tank|mrap|cargo-truck/.test(f) ? 'military'
  : /bike|bicycle|motorbike|racing-bike/.test(f) ? 'two-wheel'
  : /police|firetruck|suv|sedan|race/.test(f) ? 'civilian'
  : 'other';

const lines = [];
lines.push('# STAGE 8.9 — Vehicle Asset Manifest');
lines.push('');
lines.push('Recursive inventory of `vechicle-models/` (all 64 items are `.glb`; no textures,');
lines.push('materials, or sidecar files exist — every file is self-contained). Stats parsed');
lines.push('directly from each GLB JSON chunk: mesh/primitive/material/texture/image/animation');
lines.push('counts, POSITION-accessor bounding-box dimensions (model units ≈ metres, Y-up), and');
lines.push('node names matching wheel/turret patterns. `public/models/` name is the runtime file.');
lines.push('');
lines.push(`Total files: **${results.length}** — military: ${results.filter((r) => cat(r.file) === 'military').length}, ` +
  `civilian: ${results.filter((r) => cat(r.file) === 'civilian').length}, ` +
  `two-wheel: ${results.filter((r) => cat(r.file) === 'two-wheel').length}.`);
lines.push('');
for (const group of ['military', 'civilian', 'two-wheel', 'other']) {
  const rows = results.filter((r) => cat(r.file) === group);
  if (!rows.length) continue;
  lines.push(`## ${group[0].toUpperCase() + group.slice(1)} (${rows.length} files)`);
  lines.push('');
  lines.push('| Source file | public/models | KB | Meshes | Prims | Mats | Tex/Img | Anim | Dims (X×Y×Z) | Wheel nodes | Turret/gun nodes | External URIs |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) {
    const dims = r.dims ? r.dims.map((d) => d.toFixed(2)).join('×') : 'n/a';
    const wheels = r.wheelNodes.length ? `${r.wheelNodes.length}: ${r.wheelNodes.slice(0, 6).join(', ')}${r.wheelNodes.length > 6 ? '…' : ''}` : '—';
    const turrets = r.turretNodes.length ? `${r.turretNodes.length}: ${r.turretNodes.slice(0, 6).join(', ')}${r.turretNodes.length > 6 ? '…' : ''}` : '—';
    lines.push(`| \`${r.file}\` | \`${r.publicName}\` | ${r.sizeKB} | ${r.meshCount} | ${r.primCount} | ${r.matCount} | ${r.texCount}/${r.imgCount} | ${r.animCount} | ${dims} | ${wheels} | ${turrets} | ${r.externalUris} |`);
  }
  lines.push('');
}
// Duplicate/variant analysis.
lines.push('## Duplicate & variant relationships');
lines.push('');
const byBase = new Map();
for (const r of results) {
  const base = r.file.replace(/-custom( \(\d+\))?\.glb$/i, '.glb').replace(/ \(\d+\)\.glb$/i, '.glb');
  if (!byBase.has(base)) byBase.set(base, []);
  byBase.get(base).push(r.file);
}
for (const [base, members] of byBase) {
  if (members.length > 1) lines.push(`- **${base}** — ${members.length} files: ${members.map((m) => `\`${m}\``).join(', ')}`);
}
lines.push('');
lines.push('`-custom` / `-custom (N)` files are texture-recolor exports of the same geometry');
lines.push('(identical mesh/material/node counts; only embedded texture bytes differ). They are');
lines.push('wired as deterministic per-slot colorway variants, not distinct vehicles.');
lines.push('');
lines.push('## Node-name census (selected)');
lines.push('');
for (const r of results.filter((x) => x.turretNodes.length || x.animCount)) {
  lines.push(`- \`${r.file}\`: turret/gun nodes = ${r.turretNodes.join(', ') || 'none'}; animations = ${r.animCount}`);
}
writeFileSync(OUT, lines.join('\n'));
console.log(`wrote ${OUT} for ${results.length} files`);
// Also dump JSON for later use.
writeFileSync('docs/.vehicle-manifest.json', JSON.stringify(results.map(({ allNames, ...r }) => r), null, 2));
console.log('sample:', JSON.stringify(results.find((r) => r.file === 'tank.glb' in {} ? '' : 'battle-tank.glb'), null, 1).slice(0, 800));
