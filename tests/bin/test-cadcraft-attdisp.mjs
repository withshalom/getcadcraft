#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * test-cadcraft-attdisp.mjs — ATTDISP and ATTMODE (attdisp-cmd.js): which attributes of block references are drawn, picked, measured and
 * plotted, and the setting in DXF and DWG.
 * Usage: node bin/test-cadcraft-attdisp.mjs        (npm test; or node tests/bin/test-cadcraft-attdisp.mjs from the clone)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIRROR = path.join(ROOT, 'public_html/assets/apps/cadcraft/dev');
const APP = fs.existsSync(MIRROR) ? MIRROR : path.join(ROOT, '..', 'app');
const load = (f) => import(pathToFileURL(path.join(APP, f)).href);
(await load('i18n.js')).init({ strings: JSON.parse(fs.readFileSync(path.join(APP, 'lang/en.json'), 'utf8')) });
const { Doc } = await load('doc.js');
const Cmd = await load('commands.js');
const { installLisp } = await load('lisp/install.js');
if (!installLisp.ctx) installLisp({ def: Cmd.commandRegistry.add, lookup: Cmd.lookup, commands: new Map(), aliases: new Map() });

await load('attdisp-cmd.js');
await load('cmdline-cmds.js');
const { attrTexts, entityBounds, distToEntity, prims, explodeEntity, blockExtents } = await load('geom.js');
const { walk } = await load('walk.js');
const { readDxf, writeDxf } = await load('dxf.js');
const { saveDwg } = await load('dwg-save.js');
const { importDwg } = await load('dwg-import.js');
const { readDwg } = await load('dwg/read.js');

let passed = 0, failed = 0;
const same = (got, want, what) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) passed++; else { failed++; console.log(`  FAIL ${what}\n       wanted: ${w}\n       got:    ${g}`); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const R = (v) => +(+v).toFixed(4) + 0;
const line = (x1, y1, x2, y2, o = {}) => ({ type: 'line', layer: '0', color: null, x1, y1, x2, y2, ...o });
const text = (x, y, s, o = {}) => ({ type: 'text', layer: '0', color: null, x, y, h: 2.5, rot: 0, s, ha: 'left', va: 'baseline', wf: 1, ...o });

function start(...objects) {
  const doc = new Doc(), said = [];
  const host = { cursor: { x: 0, y: 0 }, selection: new Set(), print: (s) => said.push(String(s)), prompt() {}, preview() {}, onCommand() {}, setSelection(s) { this.selection = new Set(s); }, hit: null, view: { scale: 1 }, pickAt() { return this.hit; } };
  const h = { doc, said, host, ids: [], eng: new Cmd.Engine(doc, host) };
  doc.change('x', () => { for (const e of objects) h.ids.push(doc.add(e).id); });
  return h;
}
/** A command with these answers: text, { pick: id }, or { select: [ids] } for a selection with Enter. → what it said */
async function run(h, name, ...answers) {
  const from = h.said.length;
  h.eng.run(name); await wait(2);
  for (const a of answers) {
    if (a.select) { for (const id of a.select) { h.host.hit = id; h.eng.click({ x: 0, y: 0 }); await wait(1); } h.eng.text(''); }
    else if (a.pick) { h.host.hit = a.pick; h.eng.click({ x: 0, y: 0 }); }
    else h.eng.text(a);
    await wait(2);
  }
  h.ask = h.eng.running ? h.eng.promptText() : '';
  if (h.ask) { h.eng.escape(); await wait(2); }
  return h.said.slice(from);
}
const lisp = async (h, code) => { installLisp.ctx.runHidden(h.eng, '_LISPEVAL', code, { kind: 'eval', text: code }); await wait(30); h.ask = h.eng.running ? h.eng.promptText() : ''; if (h.ask) { h.eng.escape(); await wait(2); } };
const kinds = (h) => h.doc.all().map((e) => e.type);


// a door with a visible number, an invisible price, an empty note and a constant maker; once in the drawing, once inside another block
const attdef = (tag, y, o = {}) => ({ tag, prompt: tag, def: '', x: 0, y, h: 1, rot: 0, ha: 'left', va: 'baseline', wf: 1, layer: '0', color: null, ...o });
function door() {
  const h = start();
  h.doc.change('x', () => {
    h.doc.defineBlock({ name: 'Door', base: { x: 0, y: 0 }, entities: [line(0, 0, 1, 0)], attdefs: [attdef('NO', 10), attdef('PRICE', 20, { invisible: true }), attdef('NOTE', 30), attdef('MAKER', -10, { constant: true, def: 'Acme' })] });
    h.ids.push(h.doc.add({ type: 'insert', layer: '0', color: null, block: 'Door', x: 0, y: 0, sx: 1, sy: 1, rot: 0, attrs: { NO: '12', PRICE: '99', NOTE: '' } }).id);
    h.doc.defineBlock({ name: 'Room', base: { x: 0, y: 0 }, entities: [{ type: 'insert', layer: '0', color: null, block: 'Door', x: 0, y: 0, sx: 1, sy: 1, rot: 0, attrs: { NO: '13', PRICE: '77' } }] });
  });
  return h;
}
const drawn = (h) => { const out = []; const sink = { stroke() {}, fill() {}, point() {}, viewport() {}, text: (color, e) => out.push(e.s) }; walk(h.doc, [...h.doc.model.values()], sink); return JSON.stringify(out); };   // the texts on the page
const seen = (h) => { const e = h.doc.get(h.ids[0]), b = entityBounds(e, h.doc.blocks), d = (x, y) => distToEntity(e, { x, y }, h.doc.blocks) < 0.5, s = drawn(h), r = blockExtents(h.doc.blocks.get('Room'), h.doc.blocks); return [R(b.minY), b.maxY > 19, d(0.3, 10.3), d(0.3, 20.3), s.includes('"12"'), s.includes('"99"'), s.includes('Acme'), r.maxY > 19]; };
const NORMAL = [-10, false, true, false, true, false, true, false], ON = [-10, true, true, true, true, true, true, true], OFF = [0, false, false, false, false, false, false, false];
{ const h = door(), steps = h.doc.undoStack.length; same(seen(h), NORMAL, 'to begin with: the visible ones are drawn, picked and measured'); const on = await run(h, 'ATTDISP', 'ON'); same([seen(h), on.at(-1)], [ON, 'All block attributes are shown, the invisible ones too.'], 'ATTDISP ON');
  await run(h, 'ATTDISP', 'OFF'); same(seen(h), OFF, 'OFF'); await run(h, 'ATTDISP', ''); same([seen(h), h.doc.undoStack.length - steps], [OFF, 2], 'Enter keeps it, without an undo step'); await run(h, 'ATTDISP', 'N'); same(seen(h), NORMAL, 'Normal');
  h.doc.undo(); same(seen(h), OFF, 'Undo'); h.doc.undo(); same(seen(h), ON, 'Undo again'); h.doc.redo(); same(seen(h), OFF, 'Redo'); }
{ const h = door(), e = h.doc.get(h.ids[0]), blk = h.doc.blocks.get('Door'); await run(h, 'ATTDISP', 'OFF'); same([explodeEntity(e, h.doc.blocks).filter((x) => x.type === 'text').map((x) => x.s).sort(), attrTexts(e, blk, true).length, attrTexts(e, blk).length], [['12', 'Acme'], 4, 2], 'EXPLODE and the values themselves do not depend on it'); await run(h, 'ATTDISP', 'ON'); same(attrTexts(e, blk, h.doc.blocks.attmode).some((x) => x.invisible), false, 'what is shown is not marked invisible'); }
{ const h = door(); await lisp(h, '(command "_.ATTDISP" "_ON")'); same([h.doc.blocks.attmode, h.ask], [2, ''], 'in a routine'); await lisp(h, '(setvar "ATTMODE" 0)'); same([h.doc.blocks.attmode, seen(h)], [0, OFF], 'ATTMODE from a routine'); const s = await run(h, 'ATTMODE', '1'); same([h.doc.blocks.attmode, h.doc.meta.attmode], [1, undefined], 'and by its name'); await lisp(h, '(setvar "ATTMODE" 5)'); same(h.doc.blocks.attmode, 1, 'no other number'); }

{ const h = door(), other = new Doc(); await run(h, 'ATTDISP', 'ON'); h.doc.swapContent(other); same([h.doc.blocks.attmode, other.blocks.attmode], [1, 2], 'another drawing tab has its own setting'); h.doc.swapContent(other); same([seen(h), other.blocks.attmode], [ON, 1], 'and back again'); }

// files
for (const [opt, n] of [['ON', 2], ['OFF', 0], ['N', 1]]) {
  const h = door(); await run(h, 'ATTDISP', opt); const a = new Doc(), b = new Doc(); a.load(readDxf(writeDxf(h.doc).text)); b.load(importDwg(readDwg(saveDwg(h.doc).bytes), { versionTag: 'AC1015' })); same([a.blocks.attmode, b.blocks.attmode], [n, n], opt + ' comes back from DXF and DWG');
}
{ const d = new Doc(); d.load({ meta: { attmode: 'x' } }); same(d.blocks.attmode, 1, 'nonsense in a file counts as Normal'); }

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
