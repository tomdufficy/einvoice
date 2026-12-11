# einvoice

An in-house tool that turns finance Excel invoices into **EN 16931** e-invoices:

- **XRechnung** (UBL XML)
- **ZUGFeRD 2.x, profile EN16931** (a PDF/A-3 with the XML embedded as `factur-x.xml`)

Either format, or both, from the same data.

Everything runs **in the browser, on the user's PC**. There is no server. Invoice data never leaves the
machine: the page's Content-Security-Policy (`connect-src 'self'`) stops it from sending data anywhere.

> Status: **XRechnung works.** The app checks invoices and saves XRechnung files, which pass the official KoSIT validator.
> Not yet built: reading the Excel file, and the ZUGFeRD PDF.

## Layout

| Path | What |
|---|---|
| `packages/core` | The invoice model (EN 16931 fields), invoice-type codes, money maths, checks, XRechnung writer |
| `packages/pdf` | PDF/A-3 output and embedding the XML (planned) |
| `apps/web` | The installable browser app (UI) and its help pages (`help/`) |
| `templates/` | The Excel input template |
| `fixtures/` | **Made-up** test invoices, one or more per invoice type, with expected output |
| `tools/validate` | Runs the official KoSIT validator on every test invoice in CI |
| `docs/` | Field mapping and invoice types |

## What the Excel file must contain

What the Excel file needs depends on the file you generate: **XRechnung** (XML) or **ZUGFeRD** (PDF).
**Yes** means the field must be filled in for that format. The example values are made up.

**Invoice**

| Field | Example | XRechnung | ZUGFeRD |
|---|---|---|---|
| Invoice type | Rechnung | Yes | Yes |
| Invoice number | 2027-0001 | Yes | Yes |
| Invoice date | 2027-01-15 | Yes | Yes |
| Service period (from – to) or delivery date | 2026-12-01 – 2026-12-31 | Yes | Yes |
| Customer reference (Leitweg-ID for public-sector customers) | PO-4711 | Yes | No |
| Earlier invoice number and date | 2026-0042, 2026-11-15 | Some types¹ | Some types¹ |
| Due date | 2027-02-14 | No | No |
| Total incl. VAT, to cross-check the app's calculation | 15,731.80 | No | No |

¹ Schlussrechnung, Gutschrift / Stornorechnung and Kumulative Anzahlungsrechnung.

**Seller (us)**

| Field | Example | XRechnung | ZUGFeRD |
|---|---|---|---|
| Name | Muster Planung GmbH | Yes | Yes |
| Street, postcode, city, country | Beispielweg 1, 10115 Berlin, DE | Yes | Yes |
| VAT ID | DE999999999 | Yes | Yes |
| IBAN | DE89 3704 0044 0532 0130 00 | Yes | Yes |
| Invoice email | rechnung@muster-planung.example | Yes | No |
| Contact name, phone, email | Buchhaltung, +49 30 0000000, buchhaltung@muster-planung.example | Yes | No |

**Customer**

| Field | Example | XRechnung | ZUGFeRD |
|---|---|---|---|
| Name | Beispiel Bau GmbH | Yes | Yes |
| Street, postcode, city, country | Musterstraße 1, 20095 Hamburg, DE | Yes | Yes |
| Invoice email | eingangsrechnung@beispiel-bau.example | Yes | No |
| VAT ID | DE888888888 | No | No |

**Lines**: one row per item. All five columns are required for both formats.

| Description | Quantity | Unit | Unit price (net) | VAT rate |
|---|---|---|---|---|
| Entwurfsplanung, LPH 3 | 1 | lump sum | 12,500.00 | 19% |
| Projektbesprechung | 6 | hour | 120.00 | 19% |

The app calculates net, VAT and totals from the lines.

## Develop

```powershell
npm install
npm run dev      # local app at http://localhost:5173
npm run check    # typecheck + tests + build
```

## Ground rules

1. **No real invoices or customer data in this repo, ever.** Use synthetic fixtures only.
2. Work on a branch, open a PR, wait for green, then squash-merge.

## License

MIT, see [LICENSE](LICENSE).
