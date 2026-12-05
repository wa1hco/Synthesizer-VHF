#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Print the R line for the Synthesizer-VHF board. Uses the same code as the setup
// page (docs/adf4351.js), so a script and the page always agree.
//
//   scripts/adf4351-regs.mjs 144.170
//   scripts/adf4351-regs.mjs 144.375 --mod 4000 --noise 3     (spur test, low spur mode)
//   scripts/adf4351-regs.mjs 144.170 --phase-deg 90           (R lines that move RF by 90°)
import { createRequire } from 'node:module';
const A = createRequire(import.meta.url)('../docs/adf4351.js');

const usage = `usage: adf4351-regs.mjs FREQ_MHz [options]
  --if MHZ  --high      operate at FREQ with this IF; LO = FREQ - IF (--high: FREQ + IF)
  --ref 10|40           reference, default 40 (TCXO); 10 = external 10 MHz
  --r N                 reference divider R (default: automatic)
  --mode int|frac       integer-N or fractional-N settings (default: automatic)
  --mod N               MOD, 2..4095 (default: smallest exact)
  --noise 0|3           0 low noise (default), 3 low spur
  --cpc 0..15  --csr 0|1  --ldf 0|1  --ldp 0|1
  --power 0..3          RF and AUX power code, 3 = +5 dBm (default)
  --phase-deg DEG       also print the R lines that shift the RF phase by DEG
  --json                machine-readable output
The R line is what the board takes: send it with Enter, then read V.`;

const argv = process.argv.slice(2);
const opt = {};
const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--high' || a === '--json' || a === '--help') opt[a.slice(2)] = true;
  else if (a.startsWith('--')) opt[a.slice(2)] = argv[++i];
  else pos.push(a);
}
if (opt.help || pos.length !== 1) { console.error(usage); process.exit(opt.help ? 0 : 2); }

try {
  const num = (name) => (opt[name] === undefined ? null : Number(opt[name]));
  const rfHz = A.parseMHz(pos[0], 'FREQ');
  const loHz = opt.if ? A.computeLoHz(rfHz, A.parseMHz(opt.if, '--if'), !!opt.high) : rfHz;
  const refMHz = opt.ref === undefined ? 40 : Number(opt.ref);
  if (refMHz !== 10 && refMHz !== 40) throw new Error('--ref is 10 or 40.');
  const power = opt.power === undefined ? 3 : Number(opt.power);
  const outputs = { rf_out_ena: 1, rf_out_pwr: power, aux_out_ena: 1, aux_out_pwr: power, aux_out_sel: 0, mute_till_ld: 0 };
  const b = A.buildRegisters(loHz, refMHz, outputs, {
    r: num('r'), mode: opt.mode, mod: num('mod'), noise_mode: num('noise'),
    cpc: num('cpc'), csr: num('csr'), ldf: num('ldf'), ldp: num('ldp'),
  });
  const d = b.desc;
  const phase = [];
  if (opt['phase-deg'] !== undefined) {
    const words = A.rfShiftWords(Number(opt['phase-deg']), b.fields.MOD, d.divider);
    for (const n of A.phaseChunks(words, b.fields.MOD)) phase.push(A.rLine(A.phaseRegisters(b.regs, n)));
    phase.push(A.rLine(A.phaseRegisters(b.regs, 0)));   // park: later R0 writes add nothing
  }
  if (opt.json) {
    console.log(JSON.stringify({
      rLine: A.rLine(b.regs), exact: b.exact, errHz: b.errHz, warnings: b.warnings,
      freqHz: Number(d.freq.num) / Number(d.freq.den), vcoHz: d.fvcoHz, pfdHz: d.fpfdHz, divider: d.divider,
      mod: b.fields.MOD, frac: b.fields.FRAC, int: b.fields.INT,
      spurOffsetRfHz: d.spur.rfOffsetHz, pfdSpurRfHz: d.spur.pfdSpurRfHz,
      phaseStepRfDeg: d.phase.stepRfDeg, phaseWordsPerRfCycle: d.phase.wordsPerRfCycle,
      phaseLines: phase,
    }, null, 1));
  } else {
    console.log(A.rLine(b.regs));
    console.error(b.exact ? 'exact' : 'NOT exact: ' + b.errHz + ' Hz from the request');
    console.error(`INT ${b.fields.INT} FRAC ${b.fields.FRAC} MOD ${b.fields.MOD}, R ${b.fields.r_counter}, PFD ${d.fpfdHz / 1e6} MHz, divider ${d.divider}`);
    console.error(`integer-boundary spur at ${d.spur.rfOffsetHz} Hz from the carrier, PFD spur at ${d.spur.pfdSpurRfHz} Hz`);
    console.error(`one phase word is ${d.phase.stepRfDeg}° at RF; ${d.phase.wordsPerRfCycle} words make a cycle`);
    for (const w of b.warnings) console.error('warning: ' + w);
    phase.forEach((l, i) => console.log(l + (i === phase.length - 1 ? '   # park (adjust off the R0 path)' : '')));
  }
} catch (e) {
  console.error('error: ' + e.message);
  process.exit(1);
}
