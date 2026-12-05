# Synthesizer-VHF serial keys

The firmware console is 57600 baud, 8N1. Type a single character; there is no Enter key.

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

Power-up defaults are 144.170 MHz, the 40 MHz TCXO, RF on at +5 dBm, AUX on at +5 dBm, and muxout set to R divider output.

The phase-word keys require fractional-N (144.170 MHz is). At that frequency the RF output is the VCO divided by 16, so one step is 0.18° at 144 MHz and the whole phase word covers 22.5°. After the first phase key, later register writes keep phase adjust on so the phase is not randomized; do not make a large frequency change after you start stepping phase.
