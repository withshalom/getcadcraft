#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-cadcraft-text-scale.mjs — formatted text at another size: the heights, indents and tab stops written inside it grow with the text
 * (mtext.js scaledCodes), with SCALE, in block references, on sheets and when the annotation scale changes.
 * Usage: node bin/test-cadcraft-text-scale.mjs        (npm test; or node tests/bin/test-cadcraft-text-scale.mjs from the clone)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'public_html/assets/apps/cadcraft/dev');
const APP = fs.existsSync(MIRROR) ? MIRROR : path.join(ROOT, '..', 'app');
const load = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await load('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const G = await load('geom.js');
const Mt = await load('mtext.js');
const { Doc } = await load('doc.js');
const { walk } = await load('walk.js');
const { withAnnotative, setAnnoScale } = await load('anno-scale-cad.js');

let passed = 0, failed = 0;
const same = (got, want, what) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) passed++; else { failed++; console.log(`  FAIL ${what}\n       wanted: ${w}\n       got:    ${g}`); } };
const text = (mt, o = {}) => ({ type: 'text', layer: '0', color: null, x: 0, y: 0, h: 100, rot: 0, s: Mt.plainOf(mt), mt, ha: 'left', va: 'top', wf: 1, ...o });
const size = (e, k = 1) => { const b = G.entityBounds(e, new Map()); return [(b.maxX - b.minX) / k, (b.maxY - b.minY) / k].map((v) => +v.toFixed(4)); };

// the codes
const code = (mt, k) => Mt.scaledCodes(text(mt), k);
for (const [mt, k, want, what] of [
  ['AB {\\H200;CD}', 0.5, 'AB {\\H100;CD}', 'a height in drawing units'],
  ['A\\H2x;B\\H.5;C', 3, 'A\\H2x;B\\H1.5;C', 'a height in text heights stays'],
  ['\\pi-2,l4,t4,8;A', 2, '\\pi-4,l8,t8,16;A', 'indents and tab stops'],
  ['\\pxi-2,l4,t4;A\\P\\pl3;B', 2, '\\pxi-2,l4,t4;A\\P\\pl3;B', 'in text heights after \\px: they stay, also in the paragraphs after it'],
  ['{\\pxl3;A}\\P\\pl3;B', 2, '{\\pxl3;A}\\P\\pl6;B', '\\px counts inside its braces only'],
  ['\\pqc,l2;A', 2, '\\pqc,l4;A', 'the alignment stays'],
  ['H200; \\\\H200; {\\C1;x}', 2, 'H200; \\\\H200; {\\C1;x}', 'words that look like a code'],
  ['\\H0.1;A', 1 / 3000, '\\H0.000033333333;A', 'very small'],
  ['\\H1;A', 1, '\\H1;A', 'the same size'],
]) same(code(mt, k), want, what);
same(Mt.plainOf(code('\\pi1,l2;A\\H5;B\\S1/2;\\PC^IDé', 7)), Mt.plainOf('\\pi1,l2;A\\H5;B\\S1/2;\\PC^IDé'), 'the words are the same');

// the object at another size has the same shape
const big = text('AB {\\H200;CD}\\P\\pi50,l100,t300;E^IF', { ww: 2000 }), want = size(big);
for (const k of [0.02, 0.5, 2, 1000]) same(size(G.txEntity(big, G.mScale(k)), k), want, 'scaled by ' + k);
same(G.txEntity(big, G.mTranslate(5, 5)).mt, big.mt, 'moved: the codes are as they were');
same(size(G.txEntity(G.txEntity(big, G.mScale(0.02)), G.mScale(50))), want, 'there and back');
same(size(G.txEntity(big, G.mMirror({ x: 0, y: 0 }, { x: 0, y: 1 }))), want, 'mirrored');

// drawn in a block reference, in a block in a block, on a sheet
{
  const d = new Doc();
  d.change('x', () => {
    d.defineBlock({ name: 'Note', base: { x: 0, y: 0 }, entities: [big] });
    d.defineBlock({ name: 'Two', base: { x: 0, y: 0 }, entities: [{ type: 'insert', layer: '0', color: null, block: 'Note', x: 0, y: 0, sx: 0.5, sy: 0.5, rot: 0 }] });
    for (const [block, s] of [['Note', 0.5], ['Two', 3]]) d.add({ type: 'insert', layer: '0', color: null, block, x: 0, y: 0, sx: s, sy: s, rot: 0 });
  });
  const drawn = (m) => { const out = []; walk(d, [...d.model.values()], { stroke() {}, fill() {}, point() {}, text: (c, e) => out.push(size(e, e.h / 100)) }, m ? { m } : {}); return out; };
  same(drawn(null), [want, want], 'in block references');
  same(drawn(G.mScale(0.02)), [want, want], 'on a sheet at 1:50');
  const [ref] = d.all(), part = G.explodeEntity(ref, d.blocks)[0];
  same([part.h, size(part, 0.5)], [50, want], 'exploded');
}

// another annotation scale
{
  const d = new Doc(); let id;
  d.change('x', () => { id = d.add(withAnnotative(d, { ...big }, true)).id; });
  setAnnoScale(d, 50);
  const e = d.get(id); same(size(e, e.h / 100), want, 'the annotation scale'); d.undo(); same([d.get(id).mt, d.get(id).h], [big.mt, 100], 'Undo');
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
