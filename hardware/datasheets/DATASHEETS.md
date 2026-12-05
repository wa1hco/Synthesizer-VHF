# Datasheets

Local PDFs are kept only for parts on the Hammond 1550Q board, plus one general fractional-N reference. Everything else that used to live here was removed in the commit after `7003578`. Those files are still in git history at that commit, and a local copy is in `scratch/removed-datasheets/` on the machine that made the change (that folder is gitignored).

A part's LCSC number is listed when the schematic has one.

## On the board

| Part | Ref | LCSC | Local file or datasheet |
| --- | --- | --- | --- |
| ATtiny1616-M | U1 | [C507118](https://www.lcsc.com/product-detail/C507118.html) | No local copy of the 1616 sheet was in the tree. Microchip's current 1614/1616/1617 datasheet: [DS40002204A](https://ww1.microchip.com/downloads/en/DeviceDoc/ATtiny1614-16-17-DataSheet-DS40002204A.pdf). The older 1616/3216 sheet that used to be linked from the schematic is no longer served at that URL. The ATtiny3216/3217 sheet that was in this folder was for a different device and was removed. |
| USBLC6-2SC6 | U2 | [C7519](https://www.lcsc.com/product-detail/C7519.html) | [ST USBLC6-2](https://www.st.com/resource/en/datasheet/usblc6-2.pdf) |
| SN74LVC1GU04DBVR | U3 | [C81934](https://www.lcsc.com/product-detail/C81934.html) | [TI SN74LVC1GU04](https://www.ti.com/lit/ds/symlink/sn74lvc1gu04.pdf) |
| SN74LVC1G17DBVR | U4 | [C7836](https://www.lcsc.com/product-detail/C7836.html) | [TI SN74LVC1G17](https://www.ti.com/lit/ds/symlink/sn74lvc1g17.pdf) |
| FT231XQ | U5 | [C132159](https://www.lcsc.com/product-detail/C132159.html) | [`FT231XQ.pdf`](FT231XQ.pdf) |
| 74LVC1G157GW | U6 | [C135822](https://www.lcsc.com/product-detail/C135822.html) | LCSC product page (the Nexperia datasheet URL was not reachable from here) |
| LP5907MFX-3.3 | U7, U8, U10 | [C80670](https://www.lcsc.com/product-detail/C80670.html) | [`Regulators/TI LP5907.pdf`](Regulators/TI%20LP5907.pdf), also [TI LP5907](https://www.ti.com/lit/ds/symlink/lp5907.pdf) |
| ADF4351 | U9 | [C654681](https://www.lcsc.com/product-detail/C654681.html) | [`Synthesizer/ADF4351.pdf`](Synthesizer/ADF4351.pdf) |
| HCI 8121S-40.000MQ33DTL (40 MHz TCXO) | X1 | [C22435063](https://www.lcsc.com/product-detail/C22435063.html) | [`TCXO/HCI 8121S-40.000.pdf`](TCXO/HCI%208121S-40.000.pdf) |
| Johnson/Cinch 142-0701-801 SMA end-launch | J2, J3, J4 | [C496551](https://www.lcsc.com/product-detail/C496551.html) | [`../../Hardware/pi-ccs-john-142-0701-801.pdf`](../../Hardware/pi-ccs-john-142-0701-801.pdf) |
| USB-C 2.0 16P receptacle | J1 | [C2988369](https://www.lcsc.com/product-detail/C2988369.html) | LCSC product page |
| BLM18KG601SN1D ferrite bead | FB1, FB2 | [C85833](https://www.lcsc.com/product-detail/C85833.html) | [Murata product page](https://www.murata.com/en-us/products/productdetail?partno=BLM18KG601SN1%23) |
| DLW21SN900SQ2L USB common-mode choke | L1 | [C97856](https://www.lcsc.com/product-detail/C97856.html) | [Murata product page](https://www.murata.com/en-us/products/productdetail?partno=DLW21SN900SQ2L%23) |
| Kingbright KPTL-3216SURCK-01 red LED | D1, D3 | [C598393](https://www.lcsc.com/product-detail/C598393.html) | LCSC product page |
| Kingbright KPTL-3216CGCK-01 green LED | D4, D5 | [C598390](https://www.lcsc.com/product-detail/C598390.html) | LCSC product page |

## Reference kept with the board files

| File | Why it stayed |
| --- | --- |
| [`Synthesizer/snaa062b.pdf`](Synthesizer/snaa062b.pdf) | TI application note [AN-1879, Fractional N Frequency Synthesis](https://www.ti.com/lit/an/snaa062b/snaa062b.pdf). Not ADF4351-specific, but it is a general fractional-N PLL reference still useful with this design. |

The two LibreOffice sheets `TCXO/lcsc-smd5032-4p-tcxo.ods` and `TCXO/lcsc-smd5032-4p-tcxo-previous.ods` are comparison notes from the TCXO search, not datasheets, and were left in place.

## Removed from the tree

History link: `https://github.com/wa1hco/Synthesizer-VHF/blob/7003578/<path>` (spaces encoded as `%20`).

### MCU

- ATtiny3216/3217 datasheet (`hardware/datasheets/ATtiny3216-17-DataSheet-DS40002205A.pdf`). The board is an ATtiny1616-M. Use [DS40002204A](https://ww1.microchip.com/downloads/en/DeviceDoc/ATtiny1614-16-17-DataSheet-DS40002204A.pdf) for the 1616.

### USB UART (duplicate)

- `hardware/datasheets/Regulators/FT231X.pdf` is a byte-for-byte copy of the kept `FT231XQ.pdf`, and it did not belong under Regulators.

### LEDs (wrong Kingbright variant)

- `hardware/datasheets/Kingbright Reverse LED 1655883.pdf` is KPTL-3216SGC-01 (super-bright green). The board uses KPTL-3216CGCK-01 and KPTL-3216SURCK-01. See the LCSC pages above.

### Synthesizers not on this board

- ADF4350 (`hardware/datasheets/Synthesizer/1809051230_Analog-Devices-ADF4350BCPZ-RL7_C98705.pdf`) — [LCSC C98705](https://www.lcsc.com/product-detail/C98705.html)
- ADF4350 evaluation board user guide UG-109 (`hardware/datasheets/Synthesizer/ADF4350 Eval UG-109.pdf`)
- MAX2870 (`hardware/datasheets/Synthesizer/MAX2870-3469523.pdf` and `hardware/datasheets/Synthesizer/design-porting-considerations-for-the-max2870.pdf`)
- Renesas 8V97051 / 8V97051L (`hardware/datasheets/Synthesizer/REN_8V97051_DST_20230203.pdf`, `REN_8V97051L_DST_20230131.pdf`) — [Renesas 8V97051 datasheet](https://www.renesas.com/en/document/dst/8v97051-datasheet)

### Regulators not on this board

The board's 3.3 V LDOs are LP5907MFX-3.3. These were alternatives or earlier candidates:

- TI TPS7A20 (`hardware/datasheets/Regulators/TI TPS7A20.pdf`) — [TI TPS7A20](https://www.ti.com/lit/ds/symlink/tps7a20.pdf)
- ST LD39015 (`hardware/datasheets/Regulators/STMicro LD39015.pdf`) — [ST LD39015](https://www.st.com/resource/en/datasheet/ld39015.pdf)
- ST LDLN025 (`hardware/datasheets/Regulators/STMicro LDLN025.pdf`) — [ST LDLN025](https://www.st.com/resource/en/datasheet/ldln025.pdf)
- Analog Devices ADM7150, ADP7142, ADP7157, and Maxim MAX8559 (`ADM7150-1503301.pdf`, `ADP7142.pdf`, `ADP7157-1503710.pdf`, `MAX8559.pdf`) — no manufacturer URL is given here because those sites were not reachable when this list was written; the PDFs remain at commit `7003578`
- HX 78M05 (`2409302231_HX-hengjiaxing-78M05_C5181465.pdf`) — [LCSC C5181465](https://www.lcsc.com/product-detail/C5181465.html)
- HANSCHIP LM78M05ACKTPRG (`HANSCHIP-semiconductor-LM78M05ACKTPRG_C5145267.pdf`) — [LCSC C5145267](https://www.lcsc.com/product-detail/C5145267.html)
- GONGMOSEMI GM1200ACPZ (`GONGMOSEMI-GM1200ACPZ_C2928233.pdf` and `_English.pdf`) — [LCSC C2928233](https://www.lcsc.com/product-detail/C2928233.html)
- GONGMOSEMI GM1207ACPZ-3.3 (`GONGMOSEMI-GM1207ACPZ-3-3-R7_C21882470.pdf` and `_CH.pdf`) — [LCSC C21882470](https://www.lcsc.com/product-detail/C21882470.html)

### TCXOs not on this board

The on-board oscillator is the HCI 8121S 40 MHz part above. These were from the earlier search:

- HCI 8122S-25NQ33FTL (`HCI 8122S-25NQ33FTL.pdf`, `HCI-8122S-25-000NQ33FTL_C20623084.pdf`) — [LCSC C20623084](https://www.lcsc.com/product-detail/C20623084.html)
- HCI T132S4, HCI TC32H3 (`HCI T132S4.pdf`, `HCI TC32H3.pdf`)
- Abracon ASTX-H12 (`Abracon ASTX-H12 .pdf`) — [Abracon ASTX-H12](https://abracon.com/Oscillators/ASTX-H12.pdf)
- Abracon AST3TQ53-T-40.000MHz (`Abracon-LLC-AST3TQ53-T-40-000MHZ-5-SW_C1690274.pdf`) — [LCSC C1690274](https://www.lcsc.com/product-detail/C1690274.html)
- Epson X1G0053910021 and X1G0054210307 (`Epson X1G0053910021xx.pdf`, `Epson X1G0054210307.pdf`); `c40b4095c6da40408f5c63351f9f00f1.pdf` is a duplicate of the X1G0054210307 file
- ECS TXO-2520MV, ECS VCTCXO TXO32-S3, FOX FT5HNBPK25.0-T1, IQD LFTCXO075801, QTS532C, QTT216, Raltron 535-1662100, Rakon RPT1490LN, XtalTQ BT0507B (filenames match those part names under `hardware/datasheets/TCXO/`)
- YXC YSO510TP (`YXC YSo510TP.pdf`)
- SCTF 0C/1C/2C/3C/5C/7C crystal oscillator (`2c141c761514440bde9cd51811e8f0e6.pdf`, a scanned datasheet with no text layer)

### Baluns

None of these are on the Hammond 1550Q schematic.

- HenryTech H2TCM2-43X+ (`HenryTech-H2TCM2-43X-_C22355862.pdf`) — [LCSC C22355862](https://www.lcsc.com/product-detail/C22355862.html)
- HenryTech H3-ADT2-1T+ (`HenryTech-H3-ADT2-1T-_C22383436.pdf`) — [LCSC C22383436](https://www.lcsc.com/product-detail/C22383436.html)
- HenryTech H3-TCM2-43X-2+ (`HenryTech-H3-TCM2-43X-2-_C22383433.pdf`) — [LCSC C22383433](https://www.lcsc.com/product-detail/C22383433.html)
- HenryTech H3-TCM2-452X-2+ (`HenryTech-H3-TCM2-452X-2-_C22383432.pdf`) — [LCSC C22383432](https://www.lcsc.com/product-detail/C22383432.html)
- HenryTech H3-TCM2-63WX+ (`HenryTech-H3-TCM2-63WX-_C22383437.pdf`) — [LCSC C22383437](https://www.lcsc.com/product-detail/C22383437.html)
- Mini-Circuits ADTL2-18+ — [manufacturer PDF](https://www.minicircuits.com/pdfs/ADTL2-18+.pdf)
- Mini-Circuits NCS2-83+ — [manufacturer PDF](https://www.minicircuits.com/pdfs/NCS2-83+.pdf)
- Mini-Circuits TCM2-33WX+ (`Mini-Circuits-TCM2-33WX-_C5445195.pdf`) — [manufacturer PDF](https://www.minicircuits.com/pdfs/TCM2-33WX+.pdf), [LCSC C5445195](https://www.lcsc.com/product-detail/C5445195.html)
- Mini-Circuits TCM2-43X+ (`Mini-Circuits-TCM2-43X-_C2885644.pdf`) — [manufacturer PDF](https://www.minicircuits.com/pdfs/TCM2-43X+.pdf), [LCSC C2885644](https://www.lcsc.com/product-detail/C2885644.html)

### Other RF parts not on this board

- Avago HSMS-286x detector diodes (`hardware/datasheets/HSMS-286x.pdf`)
- Avago HSMS-8101/8202/8207/8209 mixer diodes (`hardware/datasheets/HSMS-8101,8202,07,09.pdf`)
- Freescale/NXP MMRF1012NR1 LDMOS (`hardware/datasheets/MMRF1012NR1.pdf`)
