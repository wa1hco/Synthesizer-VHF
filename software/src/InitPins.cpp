// SPDX-License-Identifier: GPL-3.0-or-later
#include "HardwareConfig.h"
#include "Config.h"

void InitPins() {
    pinMode(SSPin,    OUTPUT); // CE slave select pin
    pinMode(SCKPin,   OUTPUT); // CLK
    pinMode(MOSIPin,  OUTPUT); // Data
    pinMode(SSPin,    OUTPUT); // LE
    pinMode(RFENPin, OUTPUT); // RF enable
    pinMode(CEPin,    OUTPUT); // Chip Enable

    pinMode(DBG1Pin,  OUTPUT); // Scope test point
    pinMode(DBG2Pin,  OUTPUT); // Scope test point
    pinMode(SynthLockLEDPin, OUTPUT);
    pinMode(RefLockLEDPin,   OUTPUT);
    pinMode(RefSelPin, OUTPUT);
    pinMode(RefDetPin, INPUT);

    pinMode(LDPin,    INPUT);
    pinMode(MUXPin,   INPUT);

    digitalWrite(SSPin,    LOW); 
    digitalWrite(CEPin,    HIGH);
    digitalWrite(RFENPin, HIGH);
    digitalWrite(RefSelPin, LOW);         // select on-board TCXO
    digitalWrite(RefLockLEDPin, HIGH);    // TCXO selected (always, for now)
    digitalWrite(SynthLockLEDPin, LOW);
}
  