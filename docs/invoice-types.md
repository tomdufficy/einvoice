# Invoice types → BT-3 (invoice type code)

The codes come from UNTDID 1001. For XRechnung, rule BR-DE-17 allows only:
326, 380, 384, 389, 381, 875, 876, 877.

| Finance's name | Kind (code) | Default BT-3 | Alternatives | Reference to earlier invoice (BG-3) |
|---|---|---|---|---|
| Rechnung | `invoice` | 380 | – | no |
| Abschlagsrechnung | `partial` | 326 | 875 (construction) | no |
| Schlussrechnung | `final` | 380 | 877 (construction) | recommended: all earlier interim invoices |
| Gutschrift / Stornorechnung | `creditOrCancellation` | 381 | 384 (corrected invoice) | recommended: the original invoice |
| Kumulative Anzahlungsrechnung | `cumulativePartial` | 326 | 875 | recommended: the earlier ones |

The reference to earlier invoices is optional in EN 16931, XRechnung and ZUGFeRD, so the app only warns when it
is missing. It helps the customer match the invoice to the ones it refers to.

Cumulative advance invoices are a known gap in EN 16931: there is no own type code, so the app sends them as 326
with the deductions as lines, and shows this as information.

## Deducting earlier invoices (Schlussrechnung, cumulative)

Finance's file lists the work done to date, then subtracts the net amounts of earlier Teilrechnungen
("abzgl. Zahlungen vorherige Teilrechnungen"), then adds Nebenkosten. The app keeps that: each earlier
invoice becomes a **negative line** (quantity −1), so VAT is calculated on the amount after the deductions,
exactly as on the sheet. A Teilrechnung with deductions is a Kumulative Anzahlungsrechnung; one without is
an Abschlagsrechnung.
