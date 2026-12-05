// SPDX-License-Identifier: GPL-3.0-or-later
// Line commands for the serial console, and the power-up registers kept in
// EEPROM. The single keys in ADF4351.cpp are unchanged. See docs/KEYS.md.
//
// A line starts with an uppercase letter, which no single key uses, and ends
// with CR or LF. Esc cancels a line.
//
//   R <r5> <r4> <r3> <r2> <r1> <r0>
//            load all six ADF4351 registers, each in hex, R5 first
//   F <hz>   set the output frequency and let the board work out the registers
//   P <0-3>  set the RFOUT A power: -4, -1, +2, +5 dBm
//   SAVE     keep the current registers as the power-up default
//   V        report the current state
//
// Each line gets exactly one reply, "OK F=... P=..." or "ERR <reason>".
// Other board output, such as the register dump, may come before it.

#include <Arduino.h>
#include <EEPROM.h>
#include <stddef.h>

#include "Commands.h"
#include "Global.h"
#include "HardwareConfig.h"

static const uint8_t POWER_MAX = 3;

// The longest line is "R " followed by six 8-digit words and five spaces.
static const uint8_t LINE_SIZE = 64;
static char line[LINE_SIZE];
static uint8_t lineLength;
static bool inLine;
static bool lineTooLong;

// ---- Power-up registers in EEPROM ----------------------------------------

static const uint8_t BOOT_ADDRESS = 0;
static const uint8_t BOOT_MAGIC = 0xA5;
static const uint8_t BOOT_VERSION = 2;  // 1 held a frequency and a power

struct BootSettings {
  uint8_t magic;
  uint8_t version;
  uint8_t ref;      // 0 = 40 MHz TCXO, 1 = external 10 MHz on J2
  uint32_t reg[6];  // reg[n] is Register n
  uint8_t check;    // must stay last
};

static uint8_t Checksum(const BootSettings &b) {
  const uint8_t *bytes = (const uint8_t *)&b;
  uint8_t sum = 0x5A;
  for (uint8_t i = 0; i < offsetof(BootSettings, check); i++) {
    sum = (uint8_t)((sum << 1) | (sum >> 7)) ^ bytes[i];
  }
  return sum;
}

bool LoadBootSettings() {
  BootSettings b;
  EEPROM.get(BOOT_ADDRESS, b);
  if (b.magic != BOOT_MAGIC || b.version != BOOT_VERSION ||
      b.check != Checksum(b) || b.ref > 1) {
    return false;
  }
  // The registers were planned for one reference, so select it first.
  uint8_t before = digitalRead(RefSelPin);
  digitalWrite(RefSelPin, b.ref);
  if (!SetRegisters(b.reg)) {
    digitalWrite(RefSelPin, before);
    return false;
  }
  return true;
}

static bool SaveBootSettings() {
  BootSettings b;
  b.magic = BOOT_MAGIC;
  b.version = BOOT_VERSION;
  b.ref = digitalRead(RefSelPin) ? 1 : 0;
  for (uint8_t i = 0; i < 6; i++) {
    b.reg[i] = reg[i];
  }
  b.check = Checksum(b);
  EEPROM.put(BOOT_ADDRESS, b);  // writes only the bytes that changed

  BootSettings back;
  EEPROM.get(BOOT_ADDRESS, back);
  return memcmp(&b, &back, sizeof(b)) == 0;
}

// ---- Replies -------------------------------------------------------------

// REGS lists the registers in the order R takes them, R5 first, so a reply
// can be pasted after "R ".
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
  Serial.print(F(" PROTO="));
  Serial.print(PROTOCOL_VERSION);
  Serial.print(F(" REV=" GIT_REV));
#if GIT_DIRTY
  Serial.print(F("-dirty"));
#endif
  Serial.print(F(" REGS="));
  for (int8_t i = 5; i >= 0; i--) {
    for (int8_t shift = 24; shift >= 0; shift -= 8) {
      Serial.printHex((uint8_t)(reg[i] >> shift));
    }
    if (i > 0) {
      Serial.print(',');
    }
  }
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

// Spaces, then one to eight hex digits. Moves *text past them.
static bool ParseHexWord(const char **text, uint32_t *value) {
  const char *p = *text;
  while (*p == ' ') {
    p++;
  }
  uint32_t v = 0;
  uint8_t digits = 0;
  for (;; p++, digits++) {
    char c = *p;
    uint8_t d;
    if (c >= '0' && c <= '9') {
      d = c - '0';
    } else if (c >= 'A' && c <= 'F') {
      d = c - 'A' + 10;
    } else if (c >= 'a' && c <= 'f') {
      d = c - 'a' + 10;
    } else {
      break;
    }
    v = (v << 4) | d;
  }
  if (digits == 0 || digits > 8 || (*p != 0 && *p != ' ')) {
    return false;
  }
  *value = v;
  *text = p;
  return true;
}

static void CommandRegisters(const char *arg) {
  uint32_t r[6];
  for (int8_t i = 5; i >= 0; i--) {
    if (!ParseHexWord(&arg, &r[i])) {
      PrintError(F("syntax, R r5 r4 r3 r2 r1 r0 in hex"));
      return;
    }
    if ((r[i] & 7) != (uint8_t)i) {
      PrintError(F("control bits"));
      return;
    }
  }
  while (*arg == ' ') {
    arg++;
  }
  if (*arg != 0) {
    PrintError(F("syntax, six registers"));
    return;
  }
  if (!SetRegisters(r)) {
    PrintError(F("range, 35000000 to 4294967295"));
    return;
  }
  WriteRegisters();
  PrintStatus();
}

static void CommandFrequency(const char *arg) {
  uint32_t hz;
  ParseResult parsed = ParseNumber(arg, &hz);
  if (parsed == PARSE_SYNTAX) {
    PrintError(F("syntax, use F <hz>"));
    return;
  }
  if (parsed == PARSE_RANGE || hz < FOUT_MIN_HZ) {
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
  if (Fout < FOUT_MIN_HZ) {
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
  if (line[0] == 'R') {
    CommandRegisters(line + 1);
  } else if (line[0] == 'F') {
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
