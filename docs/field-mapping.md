# Excel template → EN 16931 fields

The Excel template (`templates/`) uses **named ranges**, so cells can move without breaking the tool.
Every named range maps to exactly one model field.

| Named range | Model field | BT/BG | Required |
|---|---|---|---|
| `InvoiceNumber` | `number` | BT-1 | ✅ |
| `IssueDate` | `issueDate` | BT-2 | ✅ |
| `InvoiceKind` | `kind` (→ BT-3) | BT-3 | ✅ |
| `Currency` | `currency` | BT-5 | ✅ (EUR) |
| `DueDate` | `dueDate` | BT-9 | – |
| `BuyerReference` | `buyerReference` | BT-10 | ✅ for XRechnung (Leitweg-ID for public clients) |
| `ServicePeriodFrom` / `ServicePeriodTo` | `servicePeriod` | BG-14 | one of BG-14 / BT-72 |
| `DeliveryDate` | `deliveryDate` | BT-72 | |
| `SellerName`, `SellerVatId`, … | `seller.*` | BG-4 | ✅ |
| `BuyerName`, `BuyerVatId`, … | `buyer.*` | BG-7 | ✅ |
| `PrecedingInvoices` (table) | `precedingInvoices[]` | BG-3 | for final, credit, cancellation |
| `Lines` (table) | `lines[]` | BG-25 | ✅ at least one |
| `IBAN`, `BIC` | `payment.*` | BG-17 | ✅ |
| `Note` | `notes[]` | BT-22 | – |

To be completed from finance's example Excel template. Seller details are fixed per company and come
from a settings sheet, not typed per invoice.
