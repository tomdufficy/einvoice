# PDF assets

| File | What | License |
|---|---|---|
| `Inter_400Regular.ttf`, `Inter_600SemiBold.ttf` | Inter typeface, trimmed to Western and Central European characters, embedded in every PDF (PDF/A requires embedded fonts; a subset is allowed) | SIL Open Font License 1.1, see `Inter-OFL.txt` |
| `sRGB_IEC61966_2_1.icc` | sRGB colour profile, the PDF/A output intent | Freely redistributable; copied from the `pdfkit` npm package (MIT) |

## Trimmed fonts

The full Inter fonts are in `tools/fonts/source/`. `tools/fonts/subset.py` trims them to the characters listed in
`packages/core/src/pdf-charset.json` and writes the files here, plus `packages/core/src/pdf-font-chars.json` (what the
trimmed fonts hold; the app warns about invoice text outside it, which prints as "?" while the XML keeps it).
The trimmed fonts keep the outlines, metrics, kerning and ligatures of those characters, so the PDF looks the same
as with the full fonts; `packages/pdf/test/pdf.test.ts` checks this. The output is the same on every run.

```
pip install fonttools
python tools/fonts/subset.py
```
