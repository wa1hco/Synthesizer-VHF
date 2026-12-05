# Synthesizer-VHF test setups

How to set the board up for the spur, phase-noise, beat and quadrature measurements, from the setup page ([`index.html`](index.html), "Test setups") or from a script. The page changes registers only, so none of this needs new firmware. Nothing here states a measured result or a specification; it only says how to reach each setting and what the page computes.

Equipment on hand: Siglent SSA3015X Plus spectrum analyzer (9 kHz to 1.5 GHz, built-in tracking generator) and a mixer. Use your own mixer's LO drive and IF port.

## Using the page

1. Open `index.html` in Chrome or Edge (it needs `adf4351.js` in the same folder) and press **Connect** for Board A. For two-board tests connect Board B too. The browser's port list does not name boards, so pick them one at a time and check the version line under each.
2. Under **Settings**, "Editing" chooses which board's form you are looking at. "Send to" chooses A, B or both. Settings are per board.
3. Everything in **Test setups** changes the board being edited and is shown in the **preview** (frequency, INT/FRAC/MOD, R, PFD, registers, warnings). Nothing is sent until you press **Set**.
4. **Set** relocks the PLL. If the board already runs the same registers, Set says so and sends nothing; tick "send even if…" to force a relock.
5. **Save** stores the registers as the power-up default. It is refused while phase adjust is on, because a power-up with adjust on would skip VCO band select. Press Set (which sends a normal write) first.

## Spur test

Automatic settings keep the phase detector at 10 MHz (R = 4 on the 40 MHz TCXO, R = 1 on the external 10 MHz), using integer-N only when that is exact at 10 MHz. The controls below can change that for a measurement: reference (40 MHz TCXO or 10 MHz external on J2, using the board's `r` key), integer-N or fractional-N, the R counter (and so the PFD frequency), MOD, noise mode (low noise or low spur, R2 DB30:29), charge pump current, cycle slip reduction, and the lock-detect options.

1. Enter the operating frequency (or the LO directly with IF = 0). Pick the options. Check the preview for warnings: low spur mode wants MOD of 50 or more, cycle slip reduction wants the minimum charge pump current, and the data sheet's lock-detect advice differs for integer-N and fractional-N.
2. The **integer-boundary spur** block shows where the nearest boundary is and how far from the carrier that spur falls. The boundary is where the VCO is an exact multiple of the PFD frequency; a fractional-N synthesizer close to it puts a strong spur at the offset FRAC/MOD × PFD at the VCO (divided by the output divider at RF). The PFD spur is the PFD frequency divided by the output divider.
3. **Put the synth on the boundary** moves the operating frequency there (integer-N, no offset). **below** and **above** put it the given number of hertz at RF to either side. Check the preview, then Set.
4. On the SSA3015X Plus, centre on the carrier, set a span that includes the offset the page printed, and look at that offset and at the PFD offset with a narrow resolution bandwidth. Repeat with the other options, one change at a time, keeping the analyzer settings the same.

Charge pump current: the board's RSET is 4.7 kΩ, so the preview shows current in mA for each code. The loop filter was designed for code 3 at a 10 MHz PFD, and that is the firmware default (1.36 mA with this board's 4.7 kΩ RSET).

## Phase-noise test

The same options apply. To compare two reference or loop setups, change one thing, press Set, and let the lock-detect LED settle before measuring. Use the analyzer's own noise-marker or phase-noise function at the offsets you care about; the page does not claim a noise figure. Integer-N and low-noise mode are the usual starting point; fractional-N at a large offset from the boundary is the usual comparison.

## Beat test (two boards, offset frequency)

1. Connect both boards and set Board A as wanted (frequency, options).
2. In **Beat test**, enter the offset and press **Set up B from A**. B gets A's settings with the frequency raised by the offset and MOD left automatic, so the offset is exact where the arithmetic allows. The page prints both exact frequencies and the beat B − A, and says so if either is not exact.
3. Choose "both boards" under Send to and press Set. Feed both outputs to the mixer and look at the IF with the analyzer. The tracking generator is not needed for this.

If an offset is not exact, the page shows the frequency step of the current settings (PFD ÷ MOD ÷ divider); pick an offset that is a whole number of steps, or a different R or reference.

## Quadrature (phase) test

Two boards on the same frequency, same reference, with the phase of one moved.

1. Press **Make B the same as A** (refuses unless the two frequencies come out identical), choose Send to "both boards", press Set. Phase is random after any relock.
2. In the **Quadrature test** block pick the board to move. **± fine** steps by the "Fine step" number of phase words; **± coarse** steps by the coarse number of degrees at RF; **Move** goes by the degrees typed in the box. "Moved since the last Set" keeps a running total.
3. One phase word is 360° ÷ MOD ÷ divider at RF. At 144.170 MHz with MOD 125 and divider 16 that is 0.18°, and 2000 words make a full RF cycle. **Largest exact MOD** scales MOD and FRAC by the same whole number (125 becomes 4000), which gives exactly the same frequency and a step of 0.005625° at RF (64000 words per cycle). Set it before you start stepping.
4. Steps use the chip's phase-adjust bit (R1 DB28): each write adds PHASE/MOD of a VCO cycle and does not redo band select, so the PLL does not relock. The page writes R5 to R0 with R0 last, as the data sheet requires, then a "park" write with PHASE = 0 so that later R0 writes add nothing. Only R1 changes. A step backwards is sent as a forward step of the rest of a cycle, in pieces of at most MOD − 1 words.
5. **Do not press Set, change frequency, or reboot while adjusting** unless you mean to start over: the phase is new after any of them. Which sign leads depends on cabling, so use it relatively.

## Scripting the board

The page's math lives in `docs/adf4351.js` (no DOM; works in a browser and in node), so a test script can use exactly the same registers. A command-line wrapper prints the line the board takes:

```
node scripts/adf4351-regs.mjs 144.170                      # R line (summary on stderr)
node scripts/adf4351-regs.mjs 144.375 --mod 4000 --noise 3 # spur test, low spur mode
node scripts/adf4351-regs.mjs 144.170 --mod 4000 --phase-deg 90   # R lines for a 90° move
node scripts/adf4351-regs.mjs 144.170 --json               # for another program
```

With `--phase-deg` the first line is the normal setting and the following lines are the phase writes in order, the last being the park write. Send the first line once, then the others; do not resend the first (that relocks and randomizes the phase).

Over serial (57600 baud, 8N1; the board needs about 8 s after power-up before it answers), each line command gets one reply line that starts with `OK` or `ERR`. Send `R` lines with Enter and ignore lines before the reply:

```python
import subprocess, time, serial   # pip install pyserial

def command(port, line):
    port.write(line.encode() + b"\n")
    while True:
        reply = port.readline().decode(errors="replace").strip()
        if reply.startswith(("OK", "ERR")):
            return reply
        if not reply:
            raise TimeoutError("no reply to " + line)

port = serial.Serial("/dev/ttyUSB3", 57600, timeout=3)
for _ in range(10):                      # wait for the boot to finish
    try:
        print(command(port, "V")); break
    except TimeoutError:
        time.sleep(1)

lines = subprocess.run(
    ["node", "scripts/adf4351-regs.mjs", "144.170", "--mod", "4000", "--phase-deg", "90"],
    capture_output=True, text=True, check=True).stdout.splitlines()
for line in lines:
    reply = command(port, line.split("#")[0].strip())
    assert reply.startswith("OK"), reply
# the board's REGS= in the reply is the registers it now runs, R5 first
```

Or `require('./adf4351.js')` in node and call `buildRegisters`, `phaseRegisters` and `rLine` directly. `scripts/test-adf4351-js.mjs` runs unit tests of that code, including a comparison against the firmware's own calculator (needs `g++`).
