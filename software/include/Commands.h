// SPDX-License-Identifier: GPL-3.0-or-later
#ifndef Commands_h
#define Commands_h

#include <Arduino.h>

// Feed every received byte here first. Returns true when the byte belonged
// to a line command (or was a CR/LF), false when it is a single key.
bool CommandByte(char c);

// Load frequency and power saved by the SAVE command. Returns false and
// leaves the compiled-in defaults alone when the EEPROM has nothing valid.
bool LoadBootSettings();

// Recalculate and write all six ADF4351 registers for the current Fout and
// power. phase_key is the key just pressed, or 0. Returns false when no
// register values could be found for Fout. Defined in ADF4351.cpp.
bool Retune(char phase_key);

#endif
