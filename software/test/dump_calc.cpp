// SPDX-License-Identifier: GPL-3.0-or-later
// Host driver for scripts/test-adf4351-js.mjs: reads "hz ref_mhz" lines and prints
// the six registers the firmware's calculator builds with its default fields.
#include <stdint.h>
#include <stdio.h>
#include "adf4351_calc.h"

static void firmwareDefaults(Adf4351Fields *f) {
  *f = Adf4351Fields();
  f->phase = 1; f->MOD = 4095; f->muxout = 3; f->r_counter = 10; f->charge_pump_current = 7;
  f->ldf = 1; f->pd_polarity = 1; f->clock_divider = 150; f->rf_div_sel = 5; f->band_select_clkdiv = 4;
  f->aux_out_ena = 1; f->aux_out_pwr = 3; f->rf_out_ena = 1; f->rf_out_pwr = 3; f->ld_pinmode = 1;
}

int main() {
  unsigned long long hz;
  int ref;
  while (scanf("%llu %d", &hz, &ref) == 2) {
    Adf4351Fields f;
    firmwareDefaults(&f);
    if (!adf4351_calculate(hz, ADF4351_REF_HZ, &f)) { printf("%llu %d NONE\n", hz, ref); continue; }
    if (ref == 40) f.r_counter *= TCXO_R_MULT;
    uint32_t r[6];
    adf4351_assemble(&f, r);
    printf("%llu %d %08X %08X %08X %08X %08X %08X\n", hz, ref, r[5], r[4], r[3], r[2], r[1], r[0]);
  }
}
