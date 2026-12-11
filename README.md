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
