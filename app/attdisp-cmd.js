/* SPDX-License-Identifier: Apache-2.0 */
/**
 * attdisp-cmd.js — ATTDISP: which attributes of block references are shown. Registered through commands.js's registry when imported
 * (cadcraft.js; Node tests).
 *
 * The choice is the drawing's (doc.meta.attmode, $ATTMODE in a file: 0 none, 1 as made, 2 all; absent = 1). doc.blocks.attmode hands it to
 * what draws, picks and measures (geom.js attrTexts). DOM-free.
 */
import { t } from './i18n.js';
import { commandRegistry } from './commands.js';

const def = commandRegistry.add, KEYS = ['OFF', 'N', 'ON'];   // by their number

def('ATTDISP', [], async (c) => {
  const now = c.doc.blocks.attmode;
  const k = await c.keyword(t('attdisp.ask'), { options: [commandRegistry.option('N', t('attdisp.normal')), commandRegistry.option('ON', 'ON'), commandRegistry.option('OFF', 'OFF')], default: KEYS[now] });
  const mode = KEYS.indexOf(k?.option || k);
  if (mode < 0) return;
  if (mode !== now) c.doc.change('ATTDISP', () => c.doc.setMeta({ attmode: mode === 1 ? undefined : mode }));
  c.print(t('attdisp.done.' + mode));
}, { noRepeat: true, keepSelection: true, help: () => t('attdisp.help') });
