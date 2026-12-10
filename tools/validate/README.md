# Official validators (CI only)

| Tool | Checks | Source |
|---|---|---|
| KoSIT validator + XRechnung configuration | XRechnung UBL/CII: schema + EN 16931 + German rules | github.com/itplr-kosit/validator, validator-configuration-xrechnung |
| Mustang validator | ZUGFeRD/Factur-X PDF + XML | github.com/ZUGFeRD/mustangproject |
| veraPDF | PDF/A-3 conformance | verapdf.org |

`run.sh` (added with the first XML writer) downloads pinned versions, verifies checksums and validates every file under `fixtures/`.
Run them only on synthetic data. Never upload real invoices to online validators.
