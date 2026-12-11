# einvoice

An in-house tool that turns finance Excel invoices into **EN 16931** e-invoices:

- **XRechnung** (UBL XML)
- **ZUGFeRD 2.x, profile EN16931** (a PDF/A-3 with the XML embedded as `factur-x.xml`)

Either format, or both, from the same data.

Everything runs **in the browser, on the user's PC**. There is no server. Invoice data never leaves the
machine: the page's Content-Security-Policy (`connect-src 'self'`) stops it from sending data anywhere.

> Status: **scaffold**. The core model, invoice-type codes and the first checks exist.
> The XML and PDF writers are stubs.

## Layout

| Path | What |
|---|---|
| `packages/core` | The invoice model (EN 16931 fields), invoice-type codes, money maths, checks, and later the XML writers |
| `packages/pdf` | PDF/A-3 output and embedding the XML (planned) |
| `apps/web` | The installable browser app (UI) and its help pages (`help/`) |
| `templates/` | The Excel input template |
| `fixtures/` | **Made-up** test invoices, one or more per invoice type, with expected output |
| `tools/validate` | Runs the official validators (KoSIT, Mustang, veraPDF) in CI |
| `docs/` | Field mapping and invoice types |

## What the Excel file must contain

At a minimum, the app needs the information below. The example values are made up.

**Invoice**

| Field | Example | Required |
|---|---|---|
| Invoice type | Rechnung / Abschlagsrechnung / Schlussrechnung / Gutschrift / Stornorechnung / Kumulative Anzahlungsrechnung | ✅ |
| Invoice number | 2027-0001 | ✅ |
| Invoice date | 2027-01-15 | ✅ |
| Service period (from – to) or delivery date | 2026-12-01 – 2026-12-31 | ✅ |
| Due date | 2027-02-14 | – |
| Customer reference (Leitweg-ID for public-sector customers) | PO-4711 | ✅ for XRechnung |
| Earlier invoice number and date | 2026-0042, 2026-11-15 | ✅ for Schlussrechnung, Gutschrift / Stornorechnung, Kumulative Anzahlungsrechnung |
| Total incl. VAT (to cross-check the app's calculation) | 15,731.80 | – |

**Seller (us) and customer**

| Field | Seller example | Customer example | Required |
|---|---|---|---|
| Name | Muster Planung GmbH | Beispiel Bau GmbH | ✅ |
| Street, postcode, city | Beispielweg 1, 10115 Berlin | Musterstraße 1, 20095 Hamburg | ✅ |
| Country | DE | DE | ✅ |
| VAT ID | DE999999999 | DE888888888 | ✅ seller; customer if known |
| Invoice email | rechnung@muster-planung.example | eingangsrechnung@beispiel-bau.example | ✅ for XRechnung (both) |
| Contact name, phone, email | Buchhaltung, +49 30 0000000, buchhaltung@muster-planung.example | – | ✅ for XRechnung (seller) |
| IBAN | DE89 3704 0044 0532 0130 00 | – | ✅ |

**Lines** (one row per item)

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
