# Official validation (CI)

CI turns every test invoice in `fixtures/cases.ts` into XRechnung and checks it with the official
**KoSIT validator** and the **XRechnung 3.0.2 configuration**. CI fails if any file is rejected.

| File | What it does |
|---|---|
| `generate.ts` | Writes one XRechnung file per test invoice into `out/` |
| `run.sh` | Downloads the pinned validator and configuration, checks their SHA-256, validates `out/*.xml` |

Run locally (needs Java 17+, and bash):

```powershell
npx vite-node tools/validate/generate.ts
bash tools/validate/run.sh
```
