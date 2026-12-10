# Invoice types → BT-3 (invoice type code)

The codes come from UNTDID 1001. For XRechnung, rule BR-DE-17 allows only:
326, 380, 384, 389, 381, 875, 876, 877.

| Finance's name | Kind (code) | Default BT-3 | Alternatives | Needs reference to earlier invoice (BG-3) |
|---|---|---|---|---|
| Rechnung | `invoice` | 380 | – | no |
| Abschlagsrechnung | `partial` | 326 | 875 (construction) | no |
| Schlussrechnung | `final` | 380 | 877 (construction) | yes, all earlier interim invoices |
| Gutschrift / Stornorechnung | `creditOrCancellation` | 381 | 384 (corrected invoice) | yes |
| Kumulative Anzahlungsrechnung | `cumulativePartial` | 326 | 875 | yes, earlier ones |

Cumulative advance invoices are a known gap in EN 16931, so the app warns on them.

## Deducting earlier invoices (Schlussrechnung, cumulative)

Finance decides how earlier Abschlagsrechnungen are deducted. This will be filled in from their example
Excel template.
