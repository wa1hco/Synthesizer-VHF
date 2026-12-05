#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-or-later
// Host test of docs/adf4351.js: no board needed.
//   1. golden register sets (the 144.170 MHz dump taken from a running board)
//   2. spur offset, scaled MOD, and phase registers
//   3. the JS calculator against the firmware's C++ calculator (needs g++)
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const A = createRequire(import.meta.url)('../docs/adf4351.js');
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

let fails = 0;
const check = (ok, what) => { if (!ok) { fails++; console.log('FAIL ' + what); } else console.log('ok   ' + what); };
const same = (a, b, what) => check(a === b, what + (a === b ? '' : `  got ${a}  want ${b}`));
const out = { rf_out_ena: 1, rf_out_pwr: 3, aux_out_ena: 1, aux_out_pwr: 3, aux_out_sel: 0, mute_till_ld: 0 };
const MHz = (t) => A.parseMHz(t, 't');

// 1. Golden: the registers a board reported with V at 144.170 MHz on the TCXO.
const gold = A.buildRegisters(MHz('144.170'), 40, out);
same(A.wireRegisters(gold.regs), '00580005 00C501FC 00000003 0C010E42 000083E9 007302A0'.replace(/ /g, ' '), '144.170 MHz default registers');
check(gold.exact, '144.170 MHz is exact');

// 2. Scaling MOD and FRAC together keeps the frequency exactly.
const fine = A.buildRegisters(MHz('144.170'), 40, out, { mod: A.maxExactMod(gold.fields.MOD) });
check(fine.exact && fine.desc.freq.num * gold.desc.freq.den === gold.desc.freq.num * fine.desc.freq.den, 'MOD ' + fine.fields.MOD + ' gives the same frequency');
same(A.wireRegisters(fine.regs).split(' ').slice(4).join(' '), '0000FD01 00735400', 'MOD 4000 R1 and R0');
check(Math.abs(fine.desc.phase.stepRfDeg - 0.005625) < 1e-12, 'MOD 4000 phase step is 0.005625° at RF');

// Spur: the boundary and the offset from it.
const spur = A.buildRegisters(MHz('144.170'), 40, out);
same(A.formatMHz(A.boundaryHz(spur.desc)), '144.375000 MHz', 'integer boundary near 144.170 MHz');
same(spur.desc.spur.rfOffsetHz, 205000, 'spur offset at RF is 205 kHz');
const near = A.spurPlacements(spur.desc, 1000n);
same(A.formatMHz(near.above), '144.376000 MHz', 'placement 1 kHz above the boundary');
const lowSpur = A.buildRegisters(MHz('144.170'), 40, out, { noise_mode: 3 });
same((lowSpur.regs[2] >>> 29) & 3, 3, 'low spur mode sets R2 DB30:29');
check(A.buildRegisters(MHz('144.170'), 40, out, { noise_mode: 3, mod: 20 }).warnings.some((w) => /MOD of at least 50/.test(w)), 'low spur with MOD < 50 warns');

// Automatic PFD is 10 MHz on both references, including round frequencies that
// used to drop the PFD to reach integer-N. 144.000 MHz is fractional-N (the VCO
// is 2304 MHz); 145.000 MHz and 4400 MHz are integer-N.
const pfdCases = [
  ['35.000', 10, 1, 0, 2, true],
  ['144.000', 40, 4, 2, 5, false],
  ['144.025', 40, 4, 11, 25, false],
  ['144.170', 40, 4, 84, 125, false],
  ['145.000', 40, 4, 0, 2, true],
  ['4400.000', 10, 1, 0, 2, true],
];
for (const [freq, ref, R, frac, mod, intN] of pfdCases) {
  const b = A.buildRegisters(MHz(freq), ref, out);
  check(b.desc.fpfdHz === 10e6 && b.fields.r_counter === R && b.fields.FRAC === frac && b.fields.MOD === mod && b.exact && (b.fields.ldf === 1) === intN,
    freq + ' MHz ref ' + ref + ' is 10 MHz PFD (R=' + R + (intN ? ', integer-N)' : ', FRAC ' + frac + '/' + mod + ')'));
}
same(A.wireRegisters(A.buildRegisters(MHz('144.000'), 40, out).regs),
  '00580005 00C501FC 00000003 0C010E42 00008029 00730010',
  '144.000 MHz on the TCXO at 10 MHz PFD');

// Integer-N forced on the 10 MHz reference has no fractional word.
const integer = A.buildRegisters(MHz('144.375'), 10, out, { mode: 'int' });
check(integer.fields.FRAC === 0 && integer.exact, '144.375 MHz integer-N on the 10 MHz reference is exact');

// Phase: only R1 changes, adjust on, R0 untouched; a backward move is a forward one.
const p = A.phaseRegisters(gold.regs, 7);
check(p.every((v, i) => i === 1 || v === gold.regs[i]), 'phase step changes only R1');
same((p[1] >>> 28) & 1, 1, 'phase adjust bit set');
same((p[1] >>> 15) & 0xFFF, 7, 'phase word is 7');
const back = A.rfShiftWords(-0.18, 125, 16);
same(back, 1999, '−0.18° at RF is 1999 words (one back of 2000)');
same(A.phaseChunks(1999, 125).join(','), Array(16).fill(124).concat([15]).join(','), 'a long move is split into MOD−1 chunks');
same(A.describeRegisters(A.normalPhaseRegisters(p), 40).fields.phase_adj, 0, 'power-up registers have phase adjust off');

// 3. JS against the firmware's calculator.
try {
  const lines = [];
  let seed = 12345;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
  for (const f of [34999999, 35000000, 34375000, 144000000, 144025000, 144170000, 144375000, 145000000, 432100000, 2304000000, 4400000000, 4294967295]) lines.push(`${f} 10`, `${f} 40`);
  for (let i = 0; i < 400; i++) lines.push(`${35000000 + rnd() % 4259967295} ${rnd() % 2 ? 10 : 40}`);
  const src = path.join(root, 'software');
  const exe = '/tmp/dump_calc';
  execFileSync('g++', ['-std=c++17', '-Wall', '-Wextra', '-Werror', '-I', path.join(src, 'include'), '-o', exe,
    path.join(src, 'src/adf4351_calc.cpp'), path.join(src, 'test/dump_calc.cpp')]);
  const c = execFileSync(exe, { input: lines.join('\n') + '\n' }).toString().trim().split('\n');
  let bad = 0;
  lines.forEach((l, i) => {
    const [hz, ref] = l.split(' ');
    let js;
    try { js = `${hz} ${ref} ` + A.wireRegisters(A.buildRegisters(BigInt(hz), Number(ref), out).regs); } catch (e) { js = `${hz} ${ref} NONE`; }
    if (js !== c[i]) { if (bad++ < 5) console.log('  differs: ' + js + '\n           ' + c[i]); }
  });
  check(bad === 0, `JS matches the firmware calculator for ${lines.length} frequencies`);
} catch (e) {
  console.log('skip firmware comparison (needs g++): ' + String(e.message).split('\n')[0]);
}

console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
