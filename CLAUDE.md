# Notes for Claude

- Local-only browser app. Never add a backend, analytics, telemetry or third-party CDN calls.
  Keep the CSP in `apps/web/index.html` strict.
- Never commit real invoice data. Fixtures must be synthetic.
- Money is integer cents (`packages/core/src/money.ts`). Never use floats for amounts.
- Every check (`Issue`) names the EN 16931 BT/BG field it relates to and has a plain-language message.
- Workflow: branch → PR → green CI → squash-merge. Tag releases only when asked.
- Invoice-type codes and tax treatment come from `docs/invoice-types.md`. Change them only together with
  that doc.
