// SPDX-License-Identifier: GPL-3.0-or-later
// Serial status output for the single-key console in ADF4351.cpp.

#include "UserInterface.h"

static void printBinary(byte value) {
  for (int i = 7; i >= 0; i--) {
    Serial.print(bitRead(value, i));
  }
}

// pretty print synthesizer configuration on serial port
void PrintConfig() {
  Serial.println("ADF4351 Synthesizer, (c) wa1hco, V0.1, Creative Commons");
  for(int ii = 0; ii < 6; ii++) {  // for each register
    byte b;
    Serial.print("Reg ");
    Serial.print(ii);
    Serial.print(" ");
    b = (uint8_t) (reg[ii] >> 24); printBinary(b); Serial.print(" "); Serial.printHex(b); Serial.print(" ");
    b = (uint8_t) (reg[ii] >> 16); printBinary(b); Serial.print(" "); Serial.printHex(b); Serial.print(" ");
    b = (uint8_t) (reg[ii] >>  8); printBinary(b); Serial.print(" "); Serial.printHex(b); Serial.print(" ");
    b = (uint8_t) (reg[ii]      ); printBinary(b); Serial.print(" "); Serial.printHex(b); Serial.print(" ");
    Serial.println();
  }
  Serial.print("      Fout ");
  Serial.print(Fout);
  Serial.print(", Fpfd ");
  Serial.println(Fpfd);
  Serial.print("Reg 0 INT       ");
  Serial.print(INT);
  Serial.print(", FRAC   ");
  Serial.println(FRAC);
  Serial.print("Reg 1 prescaler ");
  Serial.print(prescaler);
  Serial.print(", MOD    ");
  Serial.println(MOD);
  Serial.print("Reg 2 nm        ");
  Serial.print(noise_mode);
  Serial.print(", muxout ");
  Serial.print(muxout);
  Serial.print(", ref*2   ");
  Serial.print(ref_doubler);
  Serial.print(", ref/2        ");
  Serial.print(ref_by_2);
  Serial.print(", R       ");
  Serial.print(r_counter);
  Serial.print(", cpc ");
  Serial.print(charge_pump_current);
  Serial.print(", ldf ");
  Serial.print(ldf);
  Serial.print(", ldp ");
  Serial.println(ldp);
  Serial.print("Reg 3 bs_mode   ");
  Serial.print(band_sel_clk_mode);
  Serial.print(", abp    ");
  Serial.print(abp);
  Serial.print(", chg_cancel ");
  Serial.print(chg_cancel);
  Serial.print(", clk_div ");
  Serial.println(clock_divider);
  Serial.print("Reg 4 rf_dev    ");
  Serial.print(1 << rf_div_sel);
  Serial.print(", band_sel_div ");
  Serial.print(band_select_clkdiv);
  Serial.print(", mute_ld ");
  Serial.print(mute_till_ld);
  Serial.print(", aux ");
  Serial.print(aux_out_ena);
  Serial.print(", rf ");
  Serial.println(rf_out_ena);
  Serial.print("Reg 5 ld_pinmode ");
  Serial.println(ld_pinmode);

  // DEBUG
  Serial.print("CRC ");
  Serial.print(Config.CRC16, HEX);
  Serial.println();

} // PrintConfig()

// The URL is stored in flash. GIT_REV is the short hash of the commit
// that was built. If the tree was dirty, the printed version gets
// "-dirty", but the URL stays on the clean hash.
void PrintKeyHelp() {
  Serial.print(F("keys: https://github.com/wa1hco/Synthesizer-VHF/blob/" GIT_REV "/docs/KEYS.md"));
#if GIT_DIRTY
  Serial.print(F(" "));
  Serial.print(F(GIT_REV));
  Serial.println(F("-dirty"));
#else
  Serial.println();
#endif
}
