# Production dependency audit — 2026-09-09

**Status:** release blocker. This is a point-in-time advisory snapshot, not a substitute for continuous scanning.

Command run against the checked-in lockfile:

```bash
pnpm audit --prod --audit-level=high
```

Initial result: **60 findings — 3 critical, 30 high, 23 moderate, 4 low.** After upgrading `bcrypt` from 5.1.1 to 6.0.0, the result was **45 findings — 2 critical, 19 high, 20 moderate, 4 low.** After overriding Nest's exact vulnerable `multer` 2.0.2 dependency to 2.3.0, the result was **37 findings — 2 critical, 13 high, 19 moderate, 3 low.** After selecting the compatible `socket.io-parser` 4.2.7 patch, the current result is **36 findings — 2 critical, 12 high, 19 moderate, 3 low.** Each update was followed by the full API suite and type-check. Do not enable a passing audit gate until this baseline is remediated or each exception has an owner, expiry, compensating control, and documented acceptance.

## Priority remediation

1. **Next.js 14.2.35 — critical/high.** The audit reports multiple advisories affecting the active web runtime, including unauthenticated remote code execution paths fixed only in later Next.js releases. Plan and test the required supported Next.js/React upgrade as a dedicated v2.2.x security release task; do not treat it as a routine patch.
2. **`bcrypt` 5.1.1 transitive `@mapbox/node-pre-gyp` / `tar` chain — remediated in v2.2.x.** `bcrypt` 6.0.0 removes the legacy installation chain. Authentication tests, the full API suite, API type-check and worker build passed after the update.
3. **Nest platform `multer` 2.0.2 chain — remediated in v2.2.x.** A pnpm override selects `multer` 2.3.0. The full API suite and API type-check passed with the installed override; retain multipart/import coverage when upgrading Nest.
4. **Socket.IO parser 4.2.6 — remediated in v2.2.x.** A semver-compatible override selects 4.2.7; the full API suite and API type-check passed.
5. **Next.js transitive PostCSS/nanoid findings — high.** Resolve as part of the Next.js upgrade, not by forcing unrelated transitive overrides without framework testing.

## Release rule

No v2.2.x Self-Hosted Stable candidate may ship with a known exploitable critical production dependency finding unless a time-bounded exception is approved by the release owner with a compensating control and user-visible risk statement. The target remains zero known critical/high production findings.

## Verification after remediation

1. Regenerate the lockfile with a deliberate dependency update.
2. Run `pnpm audit --prod --audit-level=high` with network access and retain the result in release evidence.
3. Run API, worker, web build and browser E2E suites.
4. Rebuild all three application images and repeat Compose/recovery checks.
5. Add the audit command to CI only after the baseline passes consistently.
