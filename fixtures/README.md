# Fixtures

**Synthetic data only.** Made-up companies, addresses, VAT IDs and IBANs (use documented test IBANs).

One folder per case, e.g. `invoice-reverse-charge/`:
- `input.json` (or `input.xlsx`): the invoice
- `expected.xrechnung.xml`, `expected.cii.xml`: expected output
- `notes.md`: what this case proves

CI runs every expected file through the official validators.
