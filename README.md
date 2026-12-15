# einvoice

Converts Excel invoices into EN 16931 e-invoices: **XRechnung** (UBL XML) and **ZUGFeRD 2.x**
(PDF/A-3 with embedded XML).

Runs entirely in the browser. Invoice data never leaves the PC.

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
| Earlier invoice number and date | 2026-0042, 2026-11-15 | No¹ | No¹ |
| Due date | 2027-02-14 | No | No |
| Total incl. VAT, to cross-check the app's calculation | 15,731.80 | No | No |

¹ Recommended for Schlussrechnung, Gutschrift / Stornorechnung and Kumulative Anzahlungsrechnung. The app warns if missing.

Anything missing from the file can be typed into the app: the invoice date, customer reference, both invoice
emails and the earlier invoice numbers. Our invoice email is remembered on the PC.

**Seller (us)**

| Field | Example | XRechnung | ZUGFeRD |
|---|---|---|---|
| Name | Muster Beratung GmbH | Yes | Yes |
| Street, postcode, city, country | Beispielweg 1, 10115 Berlin, DE | Yes | Yes |
| VAT ID | DE999999999 | Yes | Yes |
| IBAN | DE89 3704 0044 0532 0130 00 | Yes | Yes |
| Invoice email | rechnung@muster-beratung.example | Yes | No |
| Contact name, phone, email | Buchhaltung, +49 30 0000000, buchhaltung@muster-beratung.example | Yes | No |

**Customer**

| Field | Example | XRechnung | ZUGFeRD |
|---|---|---|---|
| Name | Beispiel Handel GmbH | Yes | Yes |
| Street, postcode, city, country | Musterstraße 1, 20095 Hamburg, DE | Yes | Yes |
| Invoice email | eingangsrechnung@beispiel-bau.example | Yes | No |
| VAT ID | DE888888888 | No | No |

**Lines**: one row per position with its amount, below a `Leistungsposition` / `Honorar` header.
Earlier Teilrechnungen are deducted in rows after `abzgl. …`; surcharges such as Nebenkosten follow.

The app calculates net, VAT and totals from the lines. [docs/field-mapping.md](docs/field-mapping.md) shows
how the app finds each value in finance's file.

## Develop

```powershell
npm install
npm run dev      # http://localhost:5173
npm run check    # typecheck + tests + build
```
