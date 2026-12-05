// SPDX-License-Identifier: GPL-3.0-or-later
#ifndef Commands_h
#define Commands_h

#include <Arduino.h>

// Version of the line-command protocol. V reports it as PROTO=. Version 1
// had F, P, SAVE and V. Version 2 adds R and makes SAVE keep the registers.
static const uint8_t PROTOCOL_VERSION = 2;

// Lowest output frequency the ADF4351 data sheet allows. The highest is
// 4294967295 Hz because Fout is a uint32_t.
static const uint32_t FOUT_MIN_HZ = 35000000UL;

// Feed every received byte here first. Returns true when the byte belonged
// to a line command (or was a CR/LF), false when it is a single key.
bool CommandByte(char c);

// Load the register set saved by SAVE. Returns false and leaves the compiled-in
// defaults alone when the EEPROM has nothing valid. On success the registers
// are in reg[] and the fields; the caller still writes them to the ADF4351.
bool LoadBootSettings();

// The following are defined in ADF4351.cpp.

// Recalculate and write all six ADF4351 registers for the current Fout and
// power. phase_key is the key just pressed, or 0. Returns false when no
// register values could be found for Fout.
bool Retune(char phase_key);

// Take r[0..5] (r[n] is Register n) as the new configuration: fill reg[], the
// register fields, Fout and Fpfd. Returns false, changing nothing, when the
// set does not describe an output between FOUT_MIN_HZ and 4294967295 Hz.
bool SetRegisters(const uint32_t r[6]);

// Write reg[5] down to reg[0] to the ADF4351, R0 last.
void WriteRegisters();

#endif
