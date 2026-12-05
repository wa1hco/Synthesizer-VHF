// SPDX-License-Identifier: GPL-3.0-or-later
// Line commands for the serial console, and the power-up settings kept in
// EEPROM. The single keys in ADF4351.cpp are unchanged. See docs/KEYS.md.
//
// A line starts with an uppercase letter, which no single key uses, and ends
// with CR or LF. Esc cancels a line.
//
//   F <hz>   set the output frequency, 35000000 to 4294967295 Hz
//   P <0-3>  set the RF output power: -4, -1, +2, +5 dBm
//   SAVE     keep the current frequency and power as the power-up defaults
//   V        report the current state
//
// Each line gets exactly one reply, "OK F=... P=..." or "ERR <reason>".
// Other board output, such as the register dump, may come before it.

#include <Arduino.h>
#include <EEPROM.h>

#include "Commands.h"
#include "Global.h"
#include "HardwareConfig.h"

// ADF4351 data sheet: 35 MHz to 4.4 GHz. Fout is a uint32_t, so the top of
// the range is 4294967295 Hz, and any number that fits is not too large.
static const uint32_t FOUT_MIN = 35000000UL;
static const uint8_t POWER_MAX = 3;

// The longest line is "F 4294967295", 12 characters.
static const uint8_t LINE_SIZE = 16;
static char line[LINE_SIZE];
static uint8_t lineLength;
static bool inLine;
static bool lineTooLong;

// ---- Power-up settings in EEPROM -----------------------------------------

static const uint8_t BOOT_ADDRESS = 0;
static const uint8_t BOOT_MAGIC = 0xA5;
static const uint8_t BOOT_VERSION = 1;

struct BootSettings {
  uint8_t magic;
  uint8_t version;
  uint32_t freq;
  uint8_t power;
  uint8_t check;  // must stay last
} __attribute__((packed));

static uint8_t Checksum(const BootSettings &b) {
  const uint8_t *bytes = (const uint8_t *)&b;
  uint8_t sum = 0x5A;
  for (uint8_t i = 0; i < sizeof(b) - 1; i++) {
    sum += bytes[i];
  }
  return sum;
}

static bool FrequencyInRange(uint32_t hz) {
  return hz >= FOUT_MIN;
}

bool LoadBootSettings() {
  BootSettings b;
  EEPROM.get(BOOT_ADDRESS, b);
  if (b.magic != BOOT_MAGIC || b.version != BOOT_VERSION ||
      b.check != Checksum(b) || !FrequencyInRange(b.freq) ||
      b.power > POWER_MAX) {
    return false;
  }
  Fout = b.freq;
  rf_out_pwr = b.power;
  return true;
}

static bool SaveBootSettings() {
  BootSettings b;
  b.magic = BOOT_MAGIC;
  b.version = BOOT_VERSION;
  b.freq = Fout;
  b.power = rf_out_pwr;
  b.check = Checksum(b);
  EEPROM.put(BOOT_ADDRESS, b);  // writes only the bytes that changed

  BootSettings back;
  EEPROM.get(BOOT_ADDRESS, back);
  return memcmp(&b, &back, sizeof(b)) == 0;
}

// ---- Replies -------------------------------------------------------------

static void PrintStatus() {
  Serial.print(F("OK F="));
  Serial.print(Fout);
  Serial.print(F(" P="));
  Serial.print(rf_out_pwr);
  Serial.print(F(" RF="));
  Serial.print(rf_out_ena);
  Serial.print(F(" LD="));
  Serial.print(digitalRead(LDPin));
  Serial.print(F(" REF="));
  Serial.print(digitalRead(RefSelPin) ? 10 : 40);  // MHz
  Serial.print(F(" REV=" GIT_REV));
#if GIT_DIRTY
  Serial.print(F("-dirty"));
#endif
  Serial.println();
}

static void PrintError(const __FlashStringHelper *reason) {
  Serial.print(F("ERR "));
  Serial.println(reason);
}

// ---- Commands ------------------------------------------------------------

enum ParseResult { PARSE_OK, PARSE_SYNTAX, PARSE_RANGE };

// Optional spaces, then digits to the end of the line.
static ParseResult ParseNumber(const char *text, uint32_t *value) {
  while (*text == ' ') {
    text++;
  }
  if (*text == 0) {
    return PARSE_SYNTAX;
  }
  uint32_t v = 0;
  for (; *text != 0; text++) {
    if (*text < '0' || *text > '9') {
      return PARSE_SYNTAX;
    }
    uint8_t digit = (uint8_t)(*text - '0');
    if (v > (0xFFFFFFFFUL - digit) / 10) {
      return PARSE_RANGE;  // does not fit in 32 bits
    }
    v = v * 10 + digit;
  }
  *value = v;
  return PARSE_OK;
}

static void CommandFrequency(const char *arg) {
  uint32_t hz;
  ParseResult parsed = ParseNumber(arg, &hz);
  if (parsed == PARSE_SYNTAX) {
    PrintError(F("syntax, use F <hz>"));
    return;
  }
  if (parsed == PARSE_RANGE || !FrequencyInRange(hz)) {
    PrintError(F("range, 35000000 to 4294967295"));
    return;
  }
  // Keep the old state in case no register values exist for this frequency.
  uint32_t oldFout = Fout;
  uint8_t oldAdj = phase_adj;
  uint16_t oldPhase = phase;

  Fout = hz;
  phase_adj = 0;  // a new frequency gets a normal write with band select
  phase = 1;
  if (!Retune(0)) {
    Fout = oldFout;
    phase_adj = oldAdj;
    phase = oldPhase;
    PrintError(F("no solution"));
    return;
  }
  PrintStatus();
}

static void CommandPower(const char *arg) {
  uint32_t level;
  ParseResult parsed = ParseNumber(arg, &level);
  if (parsed == PARSE_SYNTAX) {
    PrintError(F("syntax, use P <0-3>"));
    return;
  }
  if (parsed == PARSE_RANGE || level > POWER_MAX) {
    PrintError(F("range, 0 to 3"));
    return;
  }
  rf_out_pwr = (uint8_t)level;
  Retune(0);
  PrintStatus();
}

static void CommandSave() {
  if (!FrequencyInRange(Fout)) {
    PrintError(F("range, set a frequency first"));
    return;
  }
  if (!SaveBootSettings()) {
    PrintError(F("eeprom write failed"));
    return;
  }
  PrintStatus();
}

static void RunLine() {
  inLine = false;
  line[lineLength] = 0;
  if (lineTooLong) {
    PrintError(F("line too long"));
    return;
  }
  if (line[0] == 'F') {
    CommandFrequency(line + 1);
  } else if (line[0] == 'P') {
    CommandPower(line + 1);
  } else if (strcmp(line, "SAVE") == 0) {
    CommandSave();
  } else if (strcmp(line, "V") == 0) {
    PrintStatus();
  } else {
    PrintError(F("unknown command"));
  }
}

bool CommandByte(char c) {
  if (c == '\r' || c == '\n') {
    if (inLine) {
      RunLine();
    }
    return true;  // an empty line, or the second half of CR LF, does nothing
  }
  if (inLine && c == 0x1B) {  // Esc
    inLine = false;
    PrintError(F("cancelled"));
    return true;
  }
  if (!inLine) {
    if (c < 'A' || c > 'Z') {
      return false;  // a single key
    }
    inLine = true;
    lineLength = 0;
    lineTooLong = false;
  }
  if (lineLength < LINE_SIZE - 1) {
    line[lineLength++] = c;
  } else {
    lineTooLong = true;
  }
  return true;
}
