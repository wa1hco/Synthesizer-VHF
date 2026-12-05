# Synthesizer-VHF

An ADF4351 synthesizer, 35 MHz to 4.4 GHz, with an ATtiny1616-M and USB. This branch, `hammond-1550Q`, is the Hammond 1550Q version: the board is the lid of the box. Designed by Jeffrey Millar (WA1HCO).

The first board in this repository was built and sent to fab with a TCXO, two RF outputs, USB serial, and a 12 V input. SPI between the microcontroller and the PLL is wired to ordinary pins, and the firmware bit-bangs it. That built board is the `as-built` branch. `main` carries the later layout of that same board, including the four-layer stackup and the 50 ohm coplanar RF routes. `hammond-1550Q` is the new enclosure and a new 10 MHz reference chain. It has not been built. The previous lid design remains on `diecast-2x2`.

Open the board from `hardware/Synthesizer-VHF.kicad_pro`. The project is KiCad 10.

## hammond-1550Q

The PCB is the lid of a Hammond 1550Q. Parts sit on the inside face. The SMA connectors sit on the outside face. USB-C J1 is on the inside face and does not overhang the outline. A contact strip on the rim ties the board ground to the box. Four mounting holes (H1–H4) match the 1550Q M3.5-0.6 pattern, 50 mm by 45 mm, with 4.10 mm clearance holes, and are bonded to ground.

The synthesizer is an ADF4351. Its VCO covers 2.2–4.4 GHz, and the on-chip divider brings the outputs down to 35 MHz. Two RF jacks leave the box.

The reference is an external 10 MHz on REF IN, shared when several boards must stay together. An on-board 40 MHz TCXO (X1) is the fallback; the firmware divides it by 4 so the phase detector always runs at 10 MHz. It does not lower the phase-detector rate to force integer-N. REF IN is 51 ohm and is squared before a 2:1 mux; the TCXO is squared the same way and is the other mux input. With no firmware, a pulldown on PA6 selects the TCXO. Firmware counts edges on PA5 to see that an external reference is present, then drives PA6 to select it. There is no ADF4002 and no REF OUT.

The controller is an ATtiny1616-M (LCSC C507118, 16 kB flash) in the VQFN-20, 3 mm by 3 mm. The firmware builds for the ATtiny1616. ATtiny3226-MF fits this footprint and has 32 kB flash, but it is not a hex drop-in. An FT231X provides USB-C serial. The first program is Optiboot over UPDI on scope loop TP1. After that, a USB plug-in starts Optiboot. DTR through C13 does not. Lock detect is scope loop TP6. Mux, DBG1, DBG2, MCU 3.3 V, and a scope ground are the same kind of loop. Ground for a probe is that ground loop.

Power is 5 V from USB. Three LP5907 regulators make 3.3 V. U10 is VREF for the reference chain. U8 is VVCO. U7 is VRF. FB2 feeds VDD from VRF. VDD supplies the controller, the FT231X VCCIO, and the ADF4351 DVDD and SDVDD pins.

Four reverse-mount LEDs shine through the lid: power, USB activity, reference lock, and synthesizer lock. H_LED1–H_LED4 are the light-pipe holes under those LEDs. They are plated, not filled, not tented, with no solder mask, so the bare copper finish stays visible. They are parked off the board until placed.

## Intended uses

Microwave transverter local oscillators, from 1296 MHz through 47 GHz, with external multipliers where the band is above the ADF4351. The synthesizer runs integer-N with a 10 MHz phase-detector frequency when the VCO lands on a 10 MHz multiple, and a small fractional modulus otherwise. The output divider stays at 1 when the wanted frequency is already inside 2.2–4.4 GHz.

SSB amplifier IMD testing, with several boards sharing the 10 MHz reference so the tones stay synchronized. That mode uses a finer fractional-N step and checks that fractional and integer-boundary spurs do not land on the IM3 products.

Both modes are described in `software/FIRMWARE-PLAN.md`. Any phase-noise numbers in that plan are estimates. This board has no measured phase noise.

## Status

The hammond-1550Q hardware is in layout. The schematic is the working design; the board has not been built or tested.

The firmware in this branch is still the as-built firmware. It assumes a 25 MHz reference. The rework for the 10 MHz reference, the two operating modes, and the lock behavior is planned in `software/FIRMWARE-PLAN.md` and is not done yet.

## Branches

- `main` — the original board, with the layout work that followed the fab order (stackup and 50 ohm RF routing).
- `as-built` — the board that was built, and the firmware written for it.
- `hammond-1550Q` — this Hammond 1550Q variant. Schematic in progress toward a new layout; firmware not yet moved off the 25 MHz design. `diecast-2x2` keeps the earlier 1590LB lid.

## Directory layout

- `hardware/` — KiCad project (`Synthesizer-VHF.kicad_pro`), design rules, the phase-noise spreadsheet, and fabrication-toolkit options.
- `hardware/libraries/` — project symbol and footprint libraries. See Libraries below.
- `hardware/datasheets/` — datasheets for parts on this board, indexed in [`hardware/datasheets/DATASHEETS.md`](hardware/datasheets/DATASHEETS.md).
- `hardware/jlcpcb/` — fab outputs committed with the board (drill maps and the fabrication-toolkit database). New files generated into that directory are left untracked.
- `software/` — PlatformIO firmware for the ATtiny1616. `src/` and `include/` are the firmware, `lib/` is for private libraries, and `algorithms/` holds the fractional-N notes.
- `scripts/` — build, flash, and host-test launchers.

## Libraries

Project libraries sit next to the board. The library tables refer to them with `${KIPRJMOD}`:

- `hardware/libraries/Synthesizer.kicad_sym` — project symbols. The ADP150 symbol remains from the first board. This variant uses LP5907 regulators.
- `hardware/libraries/adf4350.kicad_sym` — ADF4350 symbol.
- `hardware/libraries/Synthesizer.pretty` — the footprints that are not in KiCad's libraries: the reverse-mount Kingbright LEDs, the 1550Q mounting holes, the LED light-pipe holes, and the G-Switch USB-C receptacle. 0402 parts, the ADF4351 LFCSP, the 3225 oscillator, and the scope loops use KiCad's own footprints.

Passives, connectors, the ATtiny1616-M symbol, the FT231X, and their 3D shapes come from KiCad's standard libraries. Where a footprint has a 3D model, the path uses `${KICAD8_3DMODEL_DIR}`. KiCad 10 resolves that older name to its own 3D library (`KICAD10_3DMODEL_DIR`) unless `KICAD8_3DMODEL_DIR` is set on its own. This board has no separate project 3D model. The old MAX2870 download is not used, so it is not in the library tables.

KiCad 10 may warn that some standard symbols and footprints differ from the copies stored in the schematic and board. Those stored copies are the ones the layout uses.

## Build the firmware

Install [PlatformIO](https://platformio.org/). From the repository root, run:

```
scripts/build-firmware
```

That builds `software/` for an ATtiny1616 at 20 MHz on the internal oscillator.

The host check of the ADF4351 register math, with no board attached, is:

```
scripts/test-adf4351
```

## Flash the firmware

The first boards need Optiboot installed over UPDI before the USB port can load an application. The adapter wiring, fuse values, and avrdude command are in `software/INITIAL-PROGRAMMING.md`.

`scripts/flash-firmware` runs `pymcuprog` on the FT231X port in `software/platformio.ini`. That port is the application UART. It does not program Optiboot.

Scope loop TP1 is UPDI. TP6 is lock detect. Use the scope ground loop with the UPDI loop.

The firmware console is 57600 baud. Single keys change the output. The full key list, including the reference, bootloader, power, lock-detect, and phase-word keys, is in [`docs/KEYS.md`](docs/KEYS.md). The `?` key prints a GitHub URL to that page for the exact commit that was built. The same page lists five line commands (`R`, `F <hz>`, `P <n>`, `SAVE`, `V`) for setting the board from a program and saving it as the power-up default. `R` takes all six ADF4351 registers, so a program can work out every option itself. [`docs/index.html`](docs/index.html) is a setup page that does that from Chrome or Edge over USB: operating frequency, IF and injection side, and both RF outputs. It also has test setups for spur, phase-noise, beat and quadrature measurements on one or two boards ([`docs/TESTS.md`](docs/TESTS.md)); its register math is in [`docs/adf4351.js`](docs/adf4351.js), which scripts can use too (`scripts/adf4351-regs.mjs`). It is served at https://wa1hco.github.io/Synthesizer-VHF/ once GitHub Pages is switched on.

## Older checkouts

Commit or stash any edits to `Hardware/Synthesizer-VHF.kicad_pcb` before updating a very old checkout. That file lives at `hardware/Synthesizer-VHF.kicad_pcb`.

## License

- Software (`software/`, `scripts/`): GPL-3.0-or-later. See `LICENSE`.
- Hardware design files (`hardware/`): CERN-OHL-S-2.0. See `LICENSE-HARDWARE`.
