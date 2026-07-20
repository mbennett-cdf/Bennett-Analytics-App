# Dependency upgrade plan

Validated against the Bennett Analytics App on 2026-07-20. Security audit is clean (0 CVEs). This plan covers the major-version gaps flagged in the code review (criterion 1.3).

## TypeScript 5 → 7

**Current:** `typescript@^5.0.0`  
**Target:** `typescript@7.x`

### Validation result

`npx -p typescript@7.0.2 tsc --noEmit` completes with one config migration item:

| Issue | Fix |
| ----- | --- |
| `TS5102`: `baseUrl` removed in TS 7 | Remove `compilerOptions.baseUrl` from `tsconfig.json` and use `"paths": { "@/*": ["./*"] }` (paths already present) |

No application source errors were reported after that config change.

### Migration steps

1. Bump `typescript` to `^7.0.0` in `devDependencies`.
2. Remove `baseUrl` from `tsconfig.json`.
3. Run `npm run build`, `npm test`, and `npm run lint`.
4. Confirm `typescript-eslint@^8` supports TS 7 (current lock resolves cleanly).

## Pending runtime majors

| Package | Current | Latest | Risk | Recommendation |
| ------- | ------- | ------ | ---- | -------------- |
| `react` / `react-dom` | ^18.3.1 | 19.x | Medium | Defer until `@cognite/aura` and `@cognite/app-sdk` document React 19 support. React 19 changes ref-as-prop and concurrent defaults. |
| `react-pdf` | ^9.2.1 | 10.x | Medium | Upgrade together with a full PDF smoke test in Fusion; worker URL setup in Vite must be re-verified. |
| `@cognite/aura` | ^0.2.0 | 0.3.x | Low–medium | Minor within 0.x but may include component API shifts; run design review after bump. |

## Pending tooling majors

| Package | Current | Latest | Risk | Recommendation |
| ------- | ------- | ------ | ---- | -------------- |
| `eslint` / `@eslint/js` | 9.39.4 | 10.x | Medium | Upgrade in a dedicated PR; flat-config rule presets may need adjustment. |
| `@vitejs/plugin-react` | ^5.x | 6.x | Low | Align with Vite major (below). |
| `vite` | ^7.3.x | 8.x | Medium | Run build + preview after bump; check `@tailwindcss/vite` compatibility. |
| `@types/react` / `@types/react-dom` | ^18.x | 19.x | Low | Only when React 19 is adopted. |

## Suggested upgrade order

1. **TypeScript 7** — config-only change, lowest blast radius.
2. **@cognite/aura 0.3.x** — patch design regressions before React major.
3. **ESLint 10 + typescript-eslint** — keep lint green before framework bumps.
4. **Vite 8 + @vitejs/plugin-react 6** — build tooling together.
5. **React 19 + react-pdf 10** — last; requires Cognite package compatibility check.

## Verification checklist (each step)

```bash
npm install
npm run lint
npx tsc --noEmit
npm test
npm run build
```

Manual: load Asset 360 in Fusion, select an asset, open a PDF in the file viewer, and confirm host state round-trips after reload.
