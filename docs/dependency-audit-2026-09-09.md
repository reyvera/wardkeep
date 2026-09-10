# Production dependency audit — 2026-09-09

**Status:** release blocker. This is a point-in-time advisory snapshot, not a substitute for continuous scanning.

Command run against the checked-in lockfile:

```bash
pnpm audit --prod --audit-level=high
```

Initial result: **60 findings — 3 critical, 30 high, 23 moderate, 4 low.** Targeted upgrades reduced the result to **36 findings — 2 critical, 12 high, 19 moderate, 3 low**: `bcrypt` 6.0.0, `multer` 2.3.0, and `socket.io-parser` 4.2.7. Upgrading to Next.js 15.5.24 and overriding PostCSS to 8.5.28 produces the current result: **7 findings — 0 critical, 0 high, 6 moderate, 1 low.** CI now fails production dependency audits at high severity or above.

## Priority remediation

1. **Next.js 14.2.35 — remediated in v2.2.x.** Next.js 15.5.24 supports Wardkeep's existing React 18 line. Web TypeScript and unit tests pass; production-build compilation succeeds without an external font fetch. Retain browser/E2E and image validation in the release candidate.
2. **`bcrypt` 5.1.1 transitive `@mapbox/node-pre-gyp` / `tar` chain — remediated in v2.2.x.** `bcrypt` 6.0.0 removes the legacy installation chain. Authentication tests, the full API suite, API type-check and worker build passed after the update.
3. **Nest platform `multer` 2.0.2 chain — remediated in v2.2.x.** A pnpm override selects `multer` 2.3.0. The full API suite and API type-check passed with the installed override; retain multipart/import coverage when upgrading Nest.
4. **Socket.IO parser 4.2.6 — remediated in v2.2.x.** A semver-compatible override selects 4.2.7; the full API suite and API type-check passed.
5. **Next.js transitive PostCSS findings — remediated in v2.2.x.** A pnpm override selects PostCSS 8.5.28, eliminating the remaining high findings.

## Release rule

No v2.2.x Self-Hosted Stable candidate may ship with a known exploitable critical/high production dependency finding unless a time-bounded exception is approved by the release owner with a compensating control and user-visible risk statement. The target remains zero known critical/high production findings; the current lockfile meets it.

## Verification after remediation

1. Regenerate the lockfile with a deliberate dependency update.
2. Run `pnpm audit --prod --audit-level=high` with network access and retain the result in release evidence.
3. Run API, worker, web build and browser E2E suites.
4. Rebuild all three application images and repeat Compose/recovery checks.
5. Keep the CI audit gate enabled and review moderate findings on every release candidate.
