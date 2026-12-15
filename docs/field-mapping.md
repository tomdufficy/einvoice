# Finance's Excel file → EN 16931 fields

The app reads finance's invoice workbook as it is. It finds values by their **German labels**, not by
fixed cells, so rows can move. It reads the values Excel last saved, so save the file in Excel first.
The sheet named "Rechnung" is read (otherwise the first sheet).

| Where in the sheet | Field | BT/BG |
|---|---|---|
| `Rechnungsnummer: 26001` | Invoice number | BT-1 |
| Cell with `=TODAY()` (or a `Rechnungsdatum` label) | Invoice date | BT-2 |
| `Betreff:` and the lines below it | Note; "Teilrechnung", "Schlussrechnung", "Gutschrift", "Storno" set the invoice type | BT-22, BT-3 |
| `Leistungszeitraum:` `04/2025 - 06/2026` or `01.04.2025 - 30.06.2026` | Service period | BG-14 |
| Column below `Adresse` | Customer: name, `z. Hd.`, street, postcode + city, country | BG-7 |
| Column A on the same rows | Seller: name, street, postcode + city, country | BG-4 |
| `Umsatzsteuer-Identifikationsnummer … <name>: DE123456789` | VAT ID of the party whose name is in the line | BT-31, BT-48 |
| `Leistungsposition` … `Honorar` (or `Betrag`) header | Start of the lines; the amount column | BG-25 |
| Cells the first `Zwischensumme` formula adds up | One line each ("davon:" breakdowns are not counted twice) | BG-25 |
| Rows after `abzgl. …` up to the next `Zwischensumme` | Earlier invoices, deducted as negative lines | BG-25, BG-3 |
| Other rows with an amount before `Summe` (e.g. `Nebenkosten 5 %`) | Surcharge line | BG-25 |
| `Summe` | Net total, cross-checked against the lines | BT-109 |
| `zzgl. 19 % USt.`, `Gesamtbetrag` below `Summe` | VAT rate and gross total; otherwise 19 %. One rate per invoice: another rate is a warning, several rates an error | BT-152, BT-112 |
| Sentence with `Reverse-Charge` or `§ 13b` | VAT category AE (0 %), the sentence as exemption reason | BT-151, BT-120 |
| `IBAN`, `SWIFT Address` / `BIC` | Bank account | BT-84, BT-86 |
| `Zahlbar innerhalb von` `15 Tagen` | Due date = invoice date + 15 days | BT-9 |
| Line below `Mit freundlichen Grüßen` (up to the first comma) | Seller contact name | BT-41 |
| `T: +45 …` in the page footer | Seller contact phone | BT-42 |

## Values the file does not have

Finance's current file has everything ZUGFeRD needs. XRechnung needs a few more values, and the earlier
invoice numbers are recommended. Each can be typed into the app, or added to the file, where the app reads it:

| Add to the file | Example | Needed for |
|---|---|---|
| Invoice number and date in each deduction row | `Teilrechnung 1 (Nr. 26045 vom 15.11.2026)` | Recommended (BG-3) |
| A line in our address block | `E-Mail: rechnung@firma.example` | XRechnung (BT-34, BT-43) |
| A line in the customer's address block | `E-Mail: eingang@kunde.example` | XRechnung (BT-49) |
| A label row like `Betreff:` | `Ihre Referenz:` `BV-2025-17` (or `Leitweg-ID:` for public clients) | XRechnung (BT-10) |

The made-up test workbook in `fixtures/finance-xlsx.ts` shows the layout with all of these.
