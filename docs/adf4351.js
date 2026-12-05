// SPDX-License-Identifier: GPL-3.0-or-later
// ADF4351 register calculator, spur-offset and phase math for the Synthesizer-VHF
// board. No DOM and no I/O, so the setup page (index.html), node scripts and
// tests all use the same code:
//
//   browser:  <script src="adf4351.js"></script>   gives window.Adf4351
//   node:     const Adf4351 = require('./adf4351.js');
//
// All frequencies are BigInt hertz unless a name says otherwise. Field names are
// the firmware's (software/include/adf4351_calc.h). With the default options the
// registers are identical to what the firmware's own F command builds.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Adf4351 = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
'use strict';

const POWER_DBM = [-4, -1, 2, 5];
const FOUT_MIN_HZ = 35000000n;   // ADF4351 with its output dividers
const FOUT_MAX_HZ = 4294967295n; // the firmware keeps Fout in 32 bits
const RSET_OHM = 4700;           // schematic R22; Icp(max) = 25.5 V / RSET (data sheet)

// ---- Calculator: a port of software/src/adf4351_calc.cpp ------------------------
//
// BigInt keeps the 64-bit arithmetic exact.

const VCO_MIN = 2200000000n;
const VCO_MAX = 4400000000n;
const PRE_MAX = 3600000000n;     // above this the 8/9 prescaler is needed
const PFD_FRAC = 32000000n;      // highest phase detector, fractional-N
const PFD_INT = 45000000n;       // highest phase detector, integer-N
const PFD_FLOOR = 125000n;       // lowest phase detector this loop uses
const PLAN_REF_HZ = 10000000n;   // the firmware plans against 10 MHz ...
const TCXO_HZ = 40000000n;
const TCXO_R_MULT = 4;           // ... and multiplies R by 4 on the 40 MHz TCXO

function gcd(a, b) {
  while (b) { [a, b] = [b, a % b]; }
  return a;
}

// Smallest output divider code c (0..6, divide by 2^c) that puts the VCO in range.
function rfCode(fout) {
  for (let c = 0; c <= 6; c++) {
    const v = fout << BigInt(c);
    if (v > VCO_MAX) return null;
    if (v >= VCO_MIN) return { code: c, fvco: v };
  }
  return null;
}

// fvco * R = ip * fref + rem, with ip in 0..65535 and rem < fref.
function quotRem(fvco, R, fref) {
  const n = fvco * R;
  const q = n / fref;
  if (q > 65535n) return null;
  return { ip: q, rem: n - q * fref };
}

// Closest p/q to rem/den with 1 <= q <= maxq; Farey neighbors bracket the target.
function bestRatio(rem, den, maxq) {
  let a = 0n, b = 1n, c = 1n, d = 1n;
  if (!den || !rem || rem >= den || maxq < 1n) return [rem && den ? 1n : 0n, 1n];
  while (b + d <= maxq) {
    const p = a + c, q = b + d;
    const left = rem * q, right = p * den;
    if (left === right) return [p, q];
    if (left < right) { c = p; d = q; } else { a = p; b = q; }
  }
  const abs = (x) => (x < 0n ? -x : x);
  const eAB = abs(rem * b - a * den);
  const eCD = abs(rem * d - c * den);
  return eAB * d <= eCD * b ? [a, b] : [c, d];
}

// Band-select clock = (fref / R) / divider: low mode up to 125 kHz with divider
// 1..255, high mode up to 500 kHz with divider 1..254.
function bandDiv(fref, R) {
  let low = (fref + 125000n * R - 1n) / (125000n * R);
  if (low < 1n) low = 1n;
  if (low <= 255n) return { div: Number(low), mode: 0 };
  const high = (fref + 500000n * R - 1n) / (500000n * R);
  if (high >= 1n && high <= 254n) return { div: Number(high), mode: 1 };
  return null;
}

// Fields every register set has before the frequency and the outputs are chosen.
// These are the firmware's InitFields() values.
function defaultFields() {
  return {
    INT: 0, FRAC: 0, phase_adj: 0, prescaler: 0, phase: 1, MOD: 4095,
    noise_mode: 0, muxout: 3, ref_doubler: 0, ref_by_2: 0, r_counter: 10, dbl_buf: 0,
    charge_pump_current: 7, ldf: 1, ldp: 0, pd_polarity: 1, powerdown: 0,
    cp_three_state: 0, counter_reset: 0,
    band_sel_clk_mode: 0, abp: 0, chg_cancel: 0, cycle_slip_reduce: 0,
    clk_div_mode: 0, clock_divider: 150,
    feedback_sel: 0, rf_div_sel: 5, band_select_clkdiv: 4, vco_pwrdown: 0,
    mute_till_ld: 0, aux_out_sel: 0, aux_out_ena: 1, aux_out_pwr: 3,
    rf_out_ena: 1, rf_out_pwr: 3,
    ld_pinmode: 1,
  };
}

// Choose R, INT, FRAC, MOD and the dividers for fout (BigInt Hz) against fref
// (BigInt Hz). Returns the fields, or null when nothing fits.
function calculateFields(fout, fref) {
  const rc = rfCode(fout);
  if (!rc) return null;
  const { code, fvco } = rc;
  const nmin = (fvco > PRE_MAX || fvco + fref > PRE_MAX) ? 75n : 23n;
  let rHi = fref / PFD_FLOOR;
  if (rHi > 1023n) rHi = 1023n;
  const rCap = (65535n * fref) / fvco;
  if (rCap < rHi) rHi = rCap;
  let rLo = (fref + PFD_FRAC - 1n) / PFD_FRAC;
  if (rLo < 1n) rLo = 1n;

  let R = 0n, INT = 0n, FRAC = 0n, MOD = 2n;
  let integerN = false;

  // 1. Integer-N, when fvco / fref reduces to a small enough fraction.
  const g = gcd(fvco, fref);
  const a = fvco / g, b = fref / g;
  if (b >= 1n && b <= rHi && a >= 1n && a <= 65535n) {
    let k = a < nmin ? (nmin + a - 1n) / a : 1n;
    const rmin = (fref + PFD_INT - 1n) / PFD_INT;
    const kp = (rmin + b - 1n) / b;
    if (kp > k) k = kp;
    if (k >= 1n && k <= rHi / b && k <= 65535n / a) {
      const rr = b * k, nn = a * k;
      if (nn >= nmin && nn <= 65535n && fref <= PFD_INT * rr && bandDiv(fref, rr)) {
        R = rr; INT = nn; integerN = true;
      }
    }
  }

  // 2. Fractional-N with an exact fraction: the smallest R that gives MOD <= 4095.
  if (!R && rLo <= rHi) {
    for (let rr = rLo; rr <= rHi; rr++) {
      const qr = quotRem(fvco, rr, fref);
      if (!qr || qr.ip < nmin || !qr.rem) continue;
      const mod = fref / gcd(qr.rem, fref);
      if (mod < 2n || mod > 4095n) continue;
      if (fref > PFD_FRAC * rr || !bandDiv(fref, rr)) continue;
      R = rr; INT = qr.ip; FRAC = qr.rem / (fref / mod); MOD = mod;
      break;
    }
  }

  // 3. No exact fraction: the closest one with MOD <= 4095 at the smallest R.
  if (!R && rLo <= rHi) {
    const qr = quotRem(fvco, rLo, fref);
    if (qr && qr.ip >= nmin) {
      let ip = qr.ip;
      let [p, q] = bestRatio(qr.rem, fref, 4095n);
      if (q <= 1n) {
        if (p >= 1n && ip < 65535n) ip++;
        p = 0n; q = 2n; integerN = true;
      }
      const lim = integerN ? PFD_INT : PFD_FRAC;
      if (p < q && fref <= lim * rLo && bandDiv(fref, rLo)) {
        R = rLo; INT = ip; FRAC = p; MOD = q;
      }
    }
  }
  if (!R) return null;

  // Check the result the way the chip will see it.
  const den = MOD * R;
  const num = (INT * MOD + FRAC) * fref;
  if (!den || num < VCO_MIN * den || num > VCO_MAX * den) return null;
  const prescaler = num > PRE_MAX * den ? 1 : 0;
  if (INT < (prescaler ? 75n : 23n)) return null;
  const bs = bandDiv(fref, R);
  if (!bs) return null;

  const f = defaultFields();
  f.INT = Number(INT);
  f.FRAC = integerN ? 0 : Number(FRAC);
  f.MOD = Number(MOD);
  f.prescaler = prescaler;
  f.phase_adj = 0;
  f.phase = 1;
  f.r_counter = Number(R);
  f.ref_doubler = 0;
  f.ref_by_2 = 0;
  f.feedback_sel = 1;        // fundamental
  f.rf_div_sel = code;
  f.band_sel_clk_mode = bs.mode;
  f.band_select_clkdiv = bs.div;
  f.clk_div_mode = 0;
  f.clock_divider = 0;
  f.cycle_slip_reduce = 0;
  const exact = integerN || f.FRAC === 0;
  if (exact) f.FRAC = 0;
  f.ldf = f.ldp = f.abp = f.chg_cancel = exact ? 1 : 0;
  return f;
}

// Six register values, r[n] is Register n.
function assembleRegisters(f) {
  const bit = (v, s) => (v << s) >>> 0;
  const r = [];
  r[0] = bit(f.INT, 15) | bit(f.FRAC, 3);
  r[1] = bit(f.phase_adj, 28) | bit(f.prescaler, 27) | bit(f.phase, 15) | bit(f.MOD, 3) | 1;
  r[2] = bit(f.noise_mode, 29) | bit(f.muxout, 26) | bit(f.ref_doubler, 25) |
         bit(f.ref_by_2, 24) | bit(f.r_counter, 14) | bit(f.dbl_buf, 13) |
         bit(f.charge_pump_current, 9) | bit(f.ldf, 8) | bit(f.ldp, 7) |
         bit(f.pd_polarity, 6) | bit(f.powerdown, 5) | bit(f.cp_three_state, 4) |
         bit(f.counter_reset, 3) | 2;
  r[3] = bit(f.band_sel_clk_mode, 23) | bit(f.abp, 22) | bit(f.chg_cancel, 21) |
         bit(f.cycle_slip_reduce, 18) | bit(f.clk_div_mode, 15) | bit(f.clock_divider, 3) | 3;
  r[4] = bit(f.feedback_sel, 23) | bit(f.rf_div_sel, 20) | bit(f.band_select_clkdiv, 12) |
         bit(f.vco_pwrdown, 11) | bit(f.mute_till_ld, 10) | bit(f.aux_out_sel, 9) |
         bit(f.aux_out_ena, 8) | bit(f.aux_out_pwr, 6) | bit(f.rf_out_ena, 5) |
         bit(f.rf_out_pwr, 3) | 4;
  r[5] = bit(f.ld_pinmode & 3, 22) | bit(3, 19) | 5;
  return r.map((v) => v >>> 0);
}

function disassembleRegisters(r) {
  const x = (v, shift, mask) => (v >>> shift) & mask;
  return {
    INT: x(r[0], 15, 0xFFFF), FRAC: x(r[0], 3, 0xFFF),
    phase_adj: x(r[1], 28, 1), prescaler: x(r[1], 27, 1), phase: x(r[1], 15, 0xFFF), MOD: x(r[1], 3, 0xFFF),
    noise_mode: x(r[2], 29, 3), muxout: x(r[2], 26, 7), ref_doubler: x(r[2], 25, 1), ref_by_2: x(r[2], 24, 1),
    r_counter: x(r[2], 14, 0x3FF), dbl_buf: x(r[2], 13, 1), charge_pump_current: x(r[2], 9, 0xF),
    ldf: x(r[2], 8, 1), ldp: x(r[2], 7, 1), pd_polarity: x(r[2], 6, 1), powerdown: x(r[2], 5, 1),
    cp_three_state: x(r[2], 4, 1), counter_reset: x(r[2], 3, 1),
    band_sel_clk_mode: x(r[3], 23, 1), abp: x(r[3], 22, 1), chg_cancel: x(r[3], 21, 1),
    cycle_slip_reduce: x(r[3], 18, 1), clk_div_mode: x(r[3], 15, 3), clock_divider: x(r[3], 3, 0xFFF),
    feedback_sel: x(r[4], 23, 1), rf_div_sel: x(r[4], 20, 7), band_select_clkdiv: x(r[4], 12, 0xFF),
    vco_pwrdown: x(r[4], 11, 1), mute_till_ld: x(r[4], 10, 1), aux_out_sel: x(r[4], 9, 1),
    aux_out_ena: x(r[4], 8, 1), aux_out_pwr: x(r[4], 6, 3), rf_out_ena: x(r[4], 5, 1), rf_out_pwr: x(r[4], 3, 3),
    ld_pinmode: x(r[5], 22, 3),
  };
}


// ---- Tuning options ---------------------------------------------------------------
//
// buildRegisters(loHz, refMHz, outputs, tuning) is the one entry point. With no
// tuning it is the firmware's calculation. `tuning` (all optional):
//   r          reference divider R actually programmed (1..1023); null = automatic
//              (on the 40 MHz TCXO automatic is 4, which gives a 10 MHz PFD)
//   mode       'auto' | 'int' (FRAC = 0, nearest INT) | 'frac' (fractional-N settings)
//   mod        MOD (2..4095); FRAC = round(fraction * MOD). null = smallest exact MOD
//   noise_mode 0 low noise, 3 low spur (R2 DB30:29)
//   cpc        charge pump current code 0..15 (R2 DB12:9); null = firmware default
//   csr        1 = cycle slip reduction (R3 DB18)
//   ldf, ldp   lock detect function / precision overrides (R2 DB8, DB7)
//   phase_adj, phase   R1 DB28 and DB26:15
// The returned object has fields, regs, desc (describeRegisters), exact, errHz
// (text, how far the frequency is from the request) and warnings.

const referenceHz = (refMHz) => (refMHz === 10 ? PLAN_REF_HZ : TCXO_HZ);

// Fields for a chosen R and mode, when the firmware's own choice is not wanted.
function customFields(loHz, refMHz, t, auto) {
  const fref = referenceHz(refMHz);
  const { code, fvco } = rfCode(loHz);
  const R = BigInt(t.r != null ? t.r : auto.r_counter);
  if (R < 1n || R > 1023n) throw new Error('R must be 1 to 1023.');
  const qr = quotRem(fvco, R, fref);
  if (!qr) throw new Error('INT would be above 65535 with R = ' + R + '. Use a smaller R.');
  let INT = qr.ip, FRAC = 0n, MOD = 2n;
  const rem = qr.rem;
  let integerN;
  if (t.mode === 'int') {
    if (rem * 2n >= fref) INT += 1n;       // nearest INT
    integerN = true;
  } else {
    if (t.mod != null) {
      MOD = BigInt(t.mod);
      if (MOD < 2n || MOD > 4095n) throw new Error('MOD must be 2 to 4095.');
      FRAC = (rem * MOD * 2n + fref) / (2n * fref);   // nearest, half up
      if (FRAC >= MOD) { INT += 1n; FRAC = 0n; }
    } else if (rem !== 0n) {
      const g = gcd(rem, fref);
      const m = fref / g;
      if (m >= 2n && m <= 4095n) {
        MOD = m; FRAC = rem / g;
      } else {
        const [p, q] = bestRatio(rem, fref, 4095n);
        if (q <= 1n) { INT += p; FRAC = 0n; MOD = 2n; } else { FRAC = p; MOD = q; }
      }
    }
    integerN = t.mode !== 'frac' && FRAC === 0n;
  }
  if (INT > 65535n) throw new Error('INT would be above 65535.');
  const den = MOD * R;
  const num = (INT * MOD + FRAC) * fref;
  if (num < VCO_MIN * den || num > VCO_MAX * den) throw new Error('The VCO would leave 2.2 to 4.4 GHz with these settings.');
  const prescaler = num > PRE_MAX * den ? 1 : 0;
  if (INT < (prescaler ? 75n : 23n)) throw new Error('INT is below ' + (prescaler ? 75 : 23) + ' (prescaler limit). Use a smaller R.');
  if (fref > (FRAC === 0n && integerN ? PFD_INT : PFD_FRAC) * R) {
    throw new Error('The phase detector would be above ' + (integerN ? 45 : 32) + ' MHz. Use a larger R.');
  }
  const bs = bandDiv(fref, R);
  if (!bs) throw new Error('No band-select divider for this R (phase detector too low).');

  const f = defaultFields();
  f.INT = Number(INT); f.FRAC = integerN ? 0 : Number(FRAC); f.MOD = Number(MOD);
  f.prescaler = prescaler;
  f.r_counter = Number(R);
  f.feedback_sel = 1;
  f.rf_div_sel = code;
  f.band_sel_clk_mode = bs.mode;
  f.band_select_clkdiv = bs.div;
  f.clk_div_mode = 0;
  f.clock_divider = 0;
  f.ldf = f.ldp = f.abp = f.chg_cancel = integerN ? 1 : 0;
  return f;
}

function buildRegisters(loHz, refMHz, outputs, tuning) {
  const t = tuning || {};
  const custom = (t.r != null) || (t.mode && t.mode !== 'auto') || (t.mod != null);
  let f = calculateFields(loHz, PLAN_REF_HZ);
  if (!f) throw new Error('No register setting reaches ' + formatMHz(loHz) + '.');
  if (refMHz === 40) f.r_counter *= TCXO_R_MULT;   // the firmware does the same
  if (custom) f = customFields(loHz, refMHz, t, f);
  if (t.noise_mode != null) f.noise_mode = t.noise_mode;
  if (t.cpc != null) f.charge_pump_current = t.cpc;
  if (t.csr != null) f.cycle_slip_reduce = t.csr ? 1 : 0;
  if (t.ldf != null) f.ldf = t.ldf;
  if (t.ldp != null) f.ldp = t.ldp;
  if (t.phase_adj != null) f.phase_adj = t.phase_adj;
  if (t.phase != null) f.phase = t.phase;
  Object.assign(f, outputs);
  const regs = assembleRegisters(f);
  const desc = describeRegisters(regs, refMHz);

  const warnings = [];
  const exact = desc.freq.num === loHz * desc.freq.den;
  if (!exact) warnings.push('The frequency is not exact: ' + formatRatio(desc.freq.num - loHz * desc.freq.den, desc.freq.den, 3) + ' Hz from the request.');
  if (f.noise_mode === 3 && f.FRAC !== 0 && f.MOD < 50) warnings.push('Low spur mode needs MOD of at least 50 (data sheet); this MOD is ' + f.MOD + '.');
  if (f.noise_mode === 1 || f.noise_mode === 2) warnings.push('Noise mode ' + f.noise_mode + ' is reserved.');
  if (f.cycle_slip_reduce) warnings.push('Cycle slip reduction needs a 50% duty cycle at the PFD and the minimum charge pump current (data sheet).');
  if (f.FRAC !== 0 && f.ldf === 1) warnings.push('The data sheet recommends LDF = 0 for fractional-N.');
  if (f.FRAC === 0 && f.ldf === 0 && f.MOD >= 2 && t.mode !== 'frac') warnings.push('The data sheet recommends LDF = 1 for integer-N.');
  return { fields: f, regs, desc, exact, errHz: formatRatio(desc.freq.num - loHz * desc.freq.den, desc.freq.den, 3), warnings };
}

// ---- Reading registers back ---------------------------------------------------------

// What a register set does: the frequency as an exact fraction of a hertz (and
// rounded down to a whole Hz the way the firmware reports it), the loop numbers,
// the integer-boundary spur offsets and the phase step sizes.
function describeRegisters(r, refMHz) {
  const f = disassembleRegisters(r);
  const refIn = referenceHz(refMHz) * BigInt(1 + f.ref_doubler);
  const rdiv = BigInt(f.r_counter * (1 + f.ref_by_2));
  const divider = 1 << f.rf_div_sel;
  const d = { fields: f, refInHz: refIn, rdiv, divider, hz: null, freq: null, fvcoHz: null, fpfdHz: null };
  if (rdiv === 0n || f.MOD === 0) return d;
  const mod = BigInt(f.MOD);
  const n = BigInt(f.INT) * mod + BigInt(f.FRAC);
  const loopDiv = f.feedback_sel ? BigInt(divider) : 1n;     // divider inside the loop or not
  const g = gcd(n * refIn, rdiv * mod * loopDiv);
  d.freq = { num: n * refIn / g, den: rdiv * mod * loopDiv / g };
  d.hz = d.freq.num / d.freq.den;
  d.fvcoHz = d.freq.num * BigInt(divider) / d.freq.den;
  d.fpfdHz = Number(refIn) / Number(rdiv);

  // Integer-boundary spur: the VCO sits FRAC/MOD of a PFD step above an integer
  // multiple of Fpfd (or MOD-FRAC below the next one). Offset = Fpfd * that fraction.
  const frac = f.FRAC / f.MOD;
  const wrapped = frac > 0.5 ? frac - 1 : frac;
  const micro = (x) => Math.round(x * 1e6) / 1e6;                   // drop floating-point dust
  const vco = micro(Math.abs(wrapped) * d.fpfdHz * (f.feedback_sel ? 1 : divider));
  d.spur = {
    wrappedFraction: wrapped,
    vcoOffsetHz: vco,
    rfOffsetHz: micro(vco / divider),                                  // the divider scales offsets too
    pfdSpurRfHz: d.fpfdHz * (f.feedback_sel ? 1 : divider) / divider,
    boundaryN: f.INT + (2 * f.FRAC >= f.MOD ? 1 : 0),
  };
  d.phase = {
    stepVcoDeg: 360 / f.MOD,
    stepRfDeg: 360 / f.MOD / divider,
    rfCycleDeg: 360 / divider,         // one full VCO cycle, seen at RF
    wordsPerRfCycle: f.MOD * divider,  // phase words that make a full RF cycle
  };
  return d;
}

// ---- Spur helper --------------------------------------------------------------------

// The output frequency (Hz, rounded) at which the VCO sits exactly on an integer
// multiple of Fpfd nearest to this register set's frequency, using the same R.
function boundaryHz(desc) {
  const f = desc.fields;
  const loopDiv = f.feedback_sel ? BigInt(desc.divider) : 1n;
  const num = BigInt(desc.spur.boundaryN) * desc.refInHz;
  const den = desc.rdiv * loopDiv;
  return (2n * num + den) / (2n * den);
}

// Candidate frequencies for a spur test: on the boundary, and offset either side.
function spurPlacements(desc, offsetHz) {
  const b = boundaryHz(desc);
  const o = BigInt(offsetHz);
  return { onBoundary: b, above: b + o, below: b - o };
}

// ---- Phase --------------------------------------------------------------------------
//
// With R1 phase adjust (DB28) set, each write of R0 adds PHASE/MOD of a VCO cycle
// and does not redo VCO band select, so the PLL stays locked. The register
// sequence the firmware's R command uses (R5 ... R0, R0 last) is the order the
// data sheet needs. The RF output follows the VCO through the divider, so one
// phase word is 360 / MOD / divider degrees at RF.

// Phase words that shift RF by `deg` (signed), as 0 .. MOD*divider-1. A backward
// shift is a forward shift of the rest of an RF cycle.
function rfShiftWords(deg, mod, divider) {
  const cycle = mod * divider;
  const n = Math.round(deg * cycle / 360);
  return ((n % cycle) + cycle) % cycle;
}

// One write can carry at most MOD-1 words; split a bigger shift into several.
function phaseChunks(totalWords, mod) {
  const max = Math.max(1, mod - 1);
  const out = [];
  for (let left = totalWords; left > 0; left -= max) out.push(Math.min(left, max));
  return out;
}

// The same registers with R1 set to adjust the phase by `words`. words = 0 is a
// harmless "parked" state: later R0 writes then add nothing.
function phaseRegisters(regs, words) {
  const out = regs.slice();
  out[1] = ((regs[1] & ~((1 << 28) | (0xFFF << 15))) | (1 << 28) | ((words & 0xFFF) << 15)) >>> 0;
  return out;
}

// A register set that is safe to power up from: normal write, VCO band select on.
function normalPhaseRegisters(regs) {
  const out = regs.slice();
  out[1] = ((regs[1] & ~((1 << 28) | (0xFFF << 15))) | (1 << 15)) >>> 0;   // adjust off, PHASE = 1
  return out;
}

// Largest MOD that is a whole multiple of this set's MOD, so FRAC and MOD can both
// be scaled by the same integer and the frequency does not change. Finer phase step.
function maxExactMod(mod) {
  return mod * Math.floor(4095 / mod);
}

// ---- Number formatting and input ---------------------------------------------------

function formatRatio(num, den, decimals) {
  const neg = num !== 0n && (num < 0n) !== (den < 0n);
  const n = num < 0n ? -num : num;
  const d = den < 0n ? -den : den;
  const scale = 10n ** BigInt(decimals);
  const q = (n * scale * 2n + d) / (2n * d);              // rounded half up
  const s = q.toString().padStart(decimals + 1, '0');
  const text = decimals ? s.slice(0, -decimals) + '.' + s.slice(-decimals) : s;
  return (neg && q !== 0n ? '−' : '') + text;
}

function formatMHz(hz) {
  return formatRatio(hz, 1000000n, 6) + ' MHz';
}

const dbmText = (code) => (POWER_DBM[code] > 0 ? '+' : '−') + Math.abs(POWER_DBM[code]) + ' dBm';

// Charge pump current in mA for a code, with this board's RSET.
const cpcMilliamps = (code) => (25.5 / RSET_OHM * 1000 * (code + 1) / 16);

const hex8 = (v) => v.toString(16).toUpperCase().padStart(8, '0');

// Registers as the R command and the V reply write them, R5 first.
const wireRegisters = (regs) => [5, 4, 3, 2, 1, 0].map((n) => hex8(regs[n])).join(' ');
const rLine = (regs) => 'R ' + wireRegisters(regs);

// "144.170" -> 144170000n. Exact: no floating point, at most 6 decimals (1 Hz).
function parseMHz(text, what) {
  const t = String(text).trim().replace(',', '.');
  if (!/^\d*\.?\d*$/.test(t) || t === '' || t === '.') {
    throw new Error(what + ': enter a number in MHz.');
  }
  const [whole, frac = ''] = t.split('.');
  if (frac.length > 6) throw new Error(what + ': 1 Hz is the finest step, so at most 6 decimals.');
  return BigInt(whole || '0') * 1000000n + BigInt(frac.padEnd(6, '0'));
}

// LO = RF - IF for low-side injection, RF + IF for high-side injection.
function computeLoHz(rfHz, ifHz, highSide) {
  const lo = highSide ? rfHz + ifHz : rfHz - ifHz;
  if (lo < FOUT_MIN_HZ || lo > FOUT_MAX_HZ) {
    throw new Error('The synthesizer frequency, ' + (lo < 0n ? '−' + formatMHz(-lo) : formatMHz(lo)) +
      ', is outside 35 to 4294.967295 MHz.');
  }
  return lo;
}

// "00580005,00C501FC,..." from V (R5 first) -> [r0 ... r5], or null.
function parseRegs(text) {
  const parts = String(text || '').split(',');
  if (parts.length !== 6 || !parts.every((p) => /^[0-9A-Fa-f]{1,8}$/.test(p))) return null;
  return parts.map((p) => parseInt(p, 16) >>> 0).reverse();
}

return {
  POWER_DBM, FOUT_MIN_HZ, FOUT_MAX_HZ, RSET_OHM,
  calculateFields, assembleRegisters, disassembleRegisters, defaultFields,
  buildRegisters, describeRegisters,
  boundaryHz, spurPlacements,
  rfShiftWords, phaseChunks, phaseRegisters, normalPhaseRegisters, maxExactMod,
  formatRatio, formatMHz, dbmText, cpcMilliamps, hex8, wireRegisters, rLine,
  parseMHz, computeLoHz, parseRegs,
};
}));
