# Synthesizer-VHF serial keys

The firmware console is 57600 baud, 8N1. Type a single character; there is no Enter key. Commands that start with an uppercase letter are different: they are lines that end with Enter, described under [Line commands](#line-commands). Enter on its own does nothing.

Most keys recalculate the ADF4351 registers and print the current configuration. `?` only prints the URL of this page for the firmware that is running. `!` resets into the bootloader and does not retune.

The `?` line looks like:

```
keys: https://github.com/wa1hco/Synthesizer-VHF/blob/<rev>/docs/KEYS.md
```

`<rev>` is the short git hash of the commit that was built. If the firmware was built from a dirty tree, the printed line also ends with `<rev>-dirty`, but the URL still points at the clean hash.

| Key | Effect |
| --- | --- |
| `x` / `c` | −10 Hz / +10 Hz |
| `s` / `d` | −100 Hz / +100 Hz |
| `w` / `e` | −1 kHz / +1 kHz |
| `2` / `3` | −10 kHz / +10 kHz |
| `1` / `4` | −100 kHz / +100 kHz |
| `5` / `6` | −10 MHz / +10 MHz |
| `/` | toggle the RF output |
| `+` | cycle RF output power (−4, −1, +2, +5 dBm) |
| `m` | cycle the ADF4351 muxout setting |
| `l` | cycle the ADF4351 lock-detect pin mode |
| `p` | toggle ADF4351 power-down |
| `r` | switch the reference: 40 MHz TCXO or external 10 MHz on J2 |
| `[` / `]` | −1 / +1 ADF4351 phase word |
| `{` / `}` | −10 / +10 ADF4351 phase word |
| `?` | print the URL of this page for this firmware revision |
| `!` | reboot into the Optiboot bootloader |

Power-up defaults are 144.170 MHz, the 40 MHz TCXO, RF on at +5 dBm, AUX on at +5 dBm, and muxout set to R divider output. The `SAVE` command below replaces all of them with the registers the board is running.

The phase-word keys require fractional-N (144.170 MHz is). At that frequency the RF output is the VCO divided by 16, so one step is 0.18° at 144 MHz and the whole phase word covers 22.5°. After the first phase key, later register writes keep phase adjust on so the phase is not randomized; do not make a large frequency change after you start stepping phase.

## Line commands

Five commands set the board from a program or a terminal. Each is one line that ends with Enter (CR, LF, or both). The first character is an uppercase letter, which none of the single keys use, so the two styles do not collide. Esc cancels a half-typed line. The board does not echo what you type.

| Command | Effect |
| --- | --- |
| `R <r5> <r4> <r3> <r2> <r1> <r0>` | Load all six ADF4351 registers, each in hex (1 to 8 digits), R5 first. See [Register command](#register-command). |
| `F <hz>` | Set the output frequency in hertz, 35000000 to 4294967295, and let the board work out the registers, including the design charge-pump code (3). Example: `F 144170000`. The space is optional. |
| `P <n>` | Set the RF output power: 0 is −4 dBm, 1 is −1 dBm, 2 is +2 dBm, 3 is +5 dBm. |
| `SAVE` | Store the six registers the board is running, and the reference choice, in EEPROM. The board starts with them at the next power-up. |
| `V` | Report the current state. Nothing changes. |

Every command gets exactly one reply line, and it starts with `OK` or `ERR`. After a command that retunes (`R`, `F`, `P`), the board prints its register dump first and the reply line last. A program should wait for the line that starts with `OK` or `ERR` and ignore the rest.

```
OK F=144170000 P=3 RF=1 LD=1 REF=40 PROTO=2 REV=0753321 REGS=00580005,00C501FC,00000003,0C010642,000083E9,007302A0
```

| Field | Meaning |
| --- | --- |
| `F` | output frequency, Hz |
| `P` | RFOUT A power, 0 to 3 as above |
| `RF` | 1 when the RF output is on (the `/` key toggles it) |
| `LD` | 1 when the ADF4351 lock-detect pin is high |
| `REF` | the selected reference, 40 (TCXO) or 10 (external, J2), in MHz |
| `PROTO` | version of this command set; 2 is the one with `R`. Firmware from before `R` has no `PROTO` field |
| `REV` | the short git hash of the firmware, with `-dirty` if it was built from an uncommitted tree |
| `REGS` | the six registers the ADF4351 was last given, R5 first, as eight hex digits each separated by commas. `F` is worked out from them. Replace the commas with spaces and put `R ` in front to send the same registers back |

Errors look like `ERR syntax, use F <hz>`, `ERR range, 35000000 to 4294967295`, `ERR no solution` (the PLL calculation found no register values for that frequency; the board keeps its old frequency), `ERR control bits` (an `R` word whose last three bits are not its register number), `ERR range, 35000000 to 4294967295` (also for an `R` set that works out to a frequency outside that range; nothing is written), `ERR unknown command`, `ERR line too long`, `ERR cancelled`, and `ERR eeprom write failed`.

`F` is a full retune and starts a new phase: phase stepping with `[` `]` `{` `}` starts over from the next phase key. `P` and the single keys keep the phase setting as before. `SAVE` refuses to store a frequency below 35 MHz, which the `5` key can reach by stepping down.

The saved record is 28 bytes at EEPROM address 0: a magic byte, a version byte (2), the reference (0 TCXO, 1 external), the six registers, and a checksum. A version 1 record from older firmware, which held a frequency and a power, is ignored. If the record is missing, damaged or does not describe a frequency from 35 MHz up, the board starts with the built-in defaults, and it prints `power-up settings: saved by SAVE` or `power-up settings: built-in defaults` at boot.

The board takes about 8 seconds after power-up before it answers, so a program should retry `V` until it gets an `OK`.

## Register command

`R` is the compact way to set the board: the sender works out the ADF4351 registers and the board only writes them. Send the six registers as hex, R5 first, which is the order the chip is written in (R5 down to R0, so R0 takes effect last):

```
R 00580005 00C501FC 00000003 0C010642 000083E9 007302A0
```

That line is 144.170 MHz from the 40 MHz TCXO, RFOUT A and RFOUT B on at +5 dBm. The board checks that each word ends in its own register number in the low three bits, and that the set works out to an output between 35 MHz and 4294.967295 MHz for the reference now selected, then writes all six and replies with the usual status line. Nothing is written if the check fails.

The registers must be worked out for the reference the board is using now (`REF` in the reply; the `r` key switches it). The board does not otherwise check them: it will write whatever valid-looking registers it is given, including ones that do not lock. After `R`, the single keys and `F` and `P` still work. They start from the registers you loaded and change only what they are about.

The ADF4351 fields the board's own calculator picks are in `software/src/adf4351_calc.cpp`. The setup page uses `docs/adf4351.js`, a JavaScript port that makes the same registers (also usable from node, see [TESTS.md](TESTS.md)); on 1848 test frequencies the two agreed on every register.

## Setup page

`docs/index.html` is a single-page program that sends these commands from Chrome or Edge over USB, with no install: operating frequency, IF and high- or low-side injection (LO = RF − IF, or RF + IF), on/off and power for both outputs (RFOUT A on J3 and RFOUT B on J4), and the choice of divided output or VCO fundamental for B, with Set and Save. It shows the page and firmware versions, warns if the firmware protocol is not the one it expects, and by default works out the registers itself and sends them with `R`. Its "Test setups" section sets up spur, phase-noise, beat and quadrature measurements for one or two boards, including fine phase steps; see [TESTS.md](TESTS.md). Its "Frequency only" option sends `F` and `P` instead, for firmware without `R`. Firefox and Safari do not support Web Serial. The page works from a downloaded copy of the file, as long as `adf4351.js` is saved next to it. Once GitHub Pages is switched on for this repository (Settings, Pages, deploy from branch `main`, folder `/docs`), it is served at https://wa1hco.github.io/Synthesizer-VHF/.
