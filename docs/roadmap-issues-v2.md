# Re-baselined milestone and issue backlog

Use one issue per independently verifiable outcome. Every issue must include: owner/data scope, security impact, acceptance tests, migration/backup impact, observability impact, release milestone, and rollback or recovery decision. Labels should add `area/security`, `area/operations`, `area/installer`, `area/household`, `area/cloud`, and `release-gate` to the existing area/priority labels.

## First five engineering actions (in order)

1. **v2.2.x / release-gate — Build a resource authorization and isolation test matrix.** Inventory every controller/service ID lookup; add two-user negative tests and trusted-access scope/revocation tests; fix any unscoped query before release.
2. **v2.2.x / release-gate — Establish repeatable v2.1.1 → v2.2.x upgrade and recovery acceptance.** Preserve fixtures, test a disposable restore, record artifact/digest, migration status, data assertions and recovery timing.
3. **v2.2.x / release-gate — Make release artifacts and installer version-safe.** Stop fetching branch head/latest by default; require explicit version/digest/checksum, preflight configuration and produce a redacted diagnostic bundle.
4. **v2.2.x / release-gate — Add readiness and financial golden fixtures.** Cover coverage/unknown states, signal provenance, Model 1/2 separation, cash flow, debt, reserve, planned expense and no-double-count behavior.
5. **v2.2.x / release-gate — Complete operational security and observability baseline.** Use `docs/security-threat-model-v2.md` to eliminate unsafe production defaults; add image/dependency scans, structured health/backup/worker signals and runbooks; record independent review and mitigation evidence.
6. **v2.2.x / release-gate — Remediate critical/high production dependency findings.** Start with the Next.js runtime, bcrypt/node-pre-gyp/tar chain, and Nest/multer chain documented in `docs/dependency-audit-2026-09-09.md`; complete API/web/E2E/image/regression evidence before enforcing the audit in CI.

## Milestone issue breakdown

### v2.2.x

- Authorization/isolation matrix and remediation.
- Version-to-version upgrade, restore and remote-recovery acceptance suite.
- Artifact provenance, image/dependency security scan, SBOM and pinning policy.
- Installer safety: explicit version, preflight, config validation, no unsafe defaults.
- Readiness/financial golden fixture and model-version regression suite.
- Structured diagnostics/health, backup freshness and worker failure visibility.
- Supported-host, TLS/reverse-proxy, backup-retention and support runbooks.

### v2.3

- Wardkeep CLI command contract and redacted support bundle.
- Idempotent, versioned Linux installer with checksum/signature verification.
- CLI install/status/doctor/update/backup/restore-assist/logs.
- Linux distribution and container runtime acceptance matrix.
- Safe update/rollback decision UX and data-preserving uninstall.

### v2.4

- Windows Docker Desktop/WSL2 acceptance harness and support guide.
- macOS Docker Desktop acceptance harness and support guide.
- Cross-platform CLI packaging/signing decision and implementation.
- Platform-specific storage, port, TLS and recovery diagnostics.

### v2.5

- Household ownership, membership and role policy RFC.
- User-to-household data migration plan, fixtures, recovery and cutover tests.
- Central authorization service plus exhaustive negative tests/audit events.
- Promote selected domains from registry metadata to executable capability contracts.
- Advisor evidence/uncertainty/freshness/action explanation contract and UX tests.

### v2.6–v3.0

- Cloud tenancy/control-plane RFC and threat model.
- Managed identity/key/backup/relay/observability foundations.
- Tenant isolation and provisioning/deprovisioning test suite.
- Private-beta operating plan, RPO/RTO/SLOs and incident program.
- Governed SDK distribution: signing, permissions, isolation, compatibility and review.

## Existing GitHub issue recommendations

These recommendations are based on the repository at v2.2.0 and the open issues visible on 2026-09-09. They are recommendations, not automatic changes.

| Action                                                                     | Issues                                                                                                                                                                                   | Reason                                                                                                                                                                                                                                                                                                                                |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Close as implemented; retain a short verification comment linked to v2.2.0 | #1 income configuration, #14 budget rollovers, #20 subscription management, #43 spending trends, #44 proactive daily briefings, #45 spending pace line, #46 investments, #47 real estate | Code and UI/API commits for each landed in or before v2.2.0. If an issue's original acceptance criterion exceeds the implemented slice, split the missing criterion into a new issue rather than leaving a stale umbrella open.                                                                                                       |
| Close as duplicate / merge history                                         | #17 transaction review/inbox and #48 refund matching                                                                                                                                     | Closed duplicates already exist (#16/#15 and #42/#36); current code includes transaction review/refund endpoints. Keep one narrowly scoped follow-up only if a specific failed workflow is reproduced.                                                                                                                                |
| Relabel and move to v2.2.x release gate                                    | #52 readiness coverage/provenance, #53 Composite Protection, #54 durable recommendations, #55 launch tracking                                                                            | Much is implemented. Reframe #52 as coverage/provenance regression evidence, #53 as calibrated protection correctness/unknown-state work, #54 as recommendation-action evidence/impact honesty, and #55 as the self-hosted release-gate tracker. Remove `status/in-progress` only when the narrowed acceptance criteria are complete. |
| Close or relabel `deferred/not-readiness`                                  | #2 AI chat actions, #5 net-worth trend, #6 heatmap, #7 multi-currency, #8 mobile improvements, #18 tags                                                                                  | These are not current release gates. Retain only when each materially improves readiness evidence/action; otherwise defer behind v2.5+ or close as product backlog rather than implying near-term commitment.                                                                                                                         |

Create new GitHub milestones named `v2.2.x Stabilization`, `v2.3 Easy Self-Hosting`, `v2.4 Cross-platform`, `v2.5 Household + Advisor`, `v2.6 Cloud Foundation`, `v2.7 Private Cloud Beta`, and `v3.0 Public Cloud + Platform`. Move only independently releasable outcomes into them; do not move whole stale feature umbrellas unchanged.
