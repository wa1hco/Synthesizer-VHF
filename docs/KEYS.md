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

Power-up defaults are 144.170 MHz, the 40 MHz TCXO, RF on at +5 dBm, AUX on at +5 dBm, and muxout set to R divider output. The `SAVE` command below replaces the frequency and RF power with your own.

The phase-word keys require fractional-N (144.170 MHz is). At that frequency the RF output is the VCO divided by 16, so one step is 0.18° at 144 MHz and the whole phase word covers 22.5°. After the first phase key, later register writes keep phase adjust on so the phase is not randomized; do not make a large frequency change after you start stepping phase.

## Line commands

Four commands set the board from a program or a terminal. Each is one line that ends with Enter (CR, LF, or both). The first character is an uppercase letter, which none of the single keys use, so the two styles do not collide. Esc cancels a half-typed line. The board does not echo what you type.

| Command | Effect |
| --- | --- |
| `F <hz>` | Set the output frequency in hertz, 35000000 to 4294967295. Example: `F 144170000`. The space is optional. |
| `P <n>` | Set the RF output power: 0 is −4 dBm, 1 is −1 dBm, 2 is +2 dBm, 3 is +5 dBm. |
| `SAVE` | Store the current frequency and RF power in EEPROM. The board starts with them at the next power-up. |
| `V` | Report the current state. Nothing changes. |

Every command gets exactly one reply line, and it starts with `OK` or `ERR`. After a command that retunes (`F`, `P`), the board prints its register dump first and the reply line last. A program should wait for the line that starts with `OK` or `ERR` and ignore the rest.

```
OK F=144170000 P=3 RF=1 LD=1 REF=40 REV=d1e94d1
```

| Field | Meaning |
| --- | --- |
| `F` | output frequency, Hz |
| `P` | RF output power, 0 to 3 as above |
| `RF` | 1 when the RF output is on (the `/` key toggles it) |
| `LD` | 1 when the ADF4351 lock-detect pin is high |
| `REF` | the selected reference, 40 (TCXO) or 10 (external, J2), in MHz |
| `REV` | the short git hash of the firmware, with `-dirty` if it was built from an uncommitted tree |

Errors look like `ERR syntax, use F <hz>`, `ERR range, 35000000 to 4294967295`, `ERR no solution` (the PLL calculation found no register values for that frequency; the board keeps its old frequency), `ERR unknown command`, `ERR line too long`, `ERR cancelled`, and `ERR eeprom write failed`.

`F` is a full retune and starts a new phase: phase stepping with `[` `]` `{` `}` starts over from the next phase key. `P` and the single keys keep the phase setting as before. `SAVE` refuses to store a frequency below 35 MHz, which the `5` key can reach by stepping down.

The saved settings carry a magic byte, a version byte, and a checksum. If they are missing or damaged the board starts with the built-in defaults, and it prints `power-up settings: saved by SAVE` or `power-up settings: built-in defaults` at boot.

The board takes about 8 seconds after power-up before it answers, so a program should retry `V` until it gets an `OK`.

## Setup page

`docs/index.html` is a single-page program that sends these commands from Chrome or Edge over USB, with no install: frequency entry in MHz, power choice, transverter LO examples, Set, and Save. Firefox and Safari do not support Web Serial. The page works from a downloaded copy of the file. Once GitHub Pages is switched on for this repository (Settings, Pages, deploy from branch `main`, folder `/docs`), it is served at https://wa1hco.github.io/Synthesizer-VHF/.
