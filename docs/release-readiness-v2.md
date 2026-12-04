# Release readiness scorecard — v2.2.0 audit

Scores describe demonstrated repository maturity at `fb29633`, not ambition, release names, or a passed one-time CI run. A 10 means a repeatable, independently supportable release practice; a 5 means a meaningful implementation exists with major proof/operations gaps.

| Area                             | Score | Why                                                                                                                                                                                                                                                                                     |
| -------------------------------- | ----: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Architecture                     |     7 | Clear monorepo separation, deterministic engines and readiness package; household/tenant boundary is still user-centric.                                                                                                                                                                |
| Financial correctness            |     6 | Dedicated finance logic and tests exist; no published calculation fixture suite, reconciliation policy or broad production-data validation evidence.                                                                                                                                    |
| Readiness correctness            |     6 | Model 2 contract, provenance, coverage, scenarios and tests are substantial; domain coverage/calibration and release-grade golden fixtures remain incomplete.                                                                                                                           |
| Security                         |     5 | Helmet, CORS allowlist, AES-GCM, sessions, required production Compose secrets, a threat-model baseline, dependency review, CodeQL and a clean high/critical production audit are demonstrated; image scanning, signing, independent review, secret policy and rotation are incomplete. |
| Authorization / tenant isolation |     5 | Per-user request scoping is pervasive and the negative-test matrix is now underway; it remains incomplete, and there is no true household or cloud tenant isolation.                                                                                                                    |
| Data durability                  |     6 | Postgres volumes, health checks, backups and recovery drill exist; retention, storage monitoring and failure objectives are not evidenced.                                                                                                                                              |
| Backup / restore                 |     6 | Manual/scheduled encrypted backup, remote opaque copies and in-app restore exist; cross-deployment portability and recurrent recovery evidence remain gaps.                                                                                                                             |
| Database upgrades                |     7 | Checked-in forward migrations, strict baseline, startup deploy and CI schema diff are strong; upgrade matrix/rollback playbook need proof.                                                                                                                                              |
| CI/CD                            |     8 | Build/lint/unit/migration/schema/Docker/Compose/recovery/Chromium E2E, dependency review, CodeQL and a high/critical production audit gate are present; image scanning, supply-chain provenance and release evidence remain missing.                                                    |
| Deployment                       |     7 | Prebuilt version-pinned images, health checks and production Compose are available; TLS/reverse proxy, resource/support hardening and release provenance remain.                                                                                                                        |
| Self-host usability              |     6 | Version-pinned install/update documentation, a read-only doctor, and a per-household operational view now exist; automated upgrade/rollback and a supported-host test matrix remain.                                                                                                    |
| Cross-platform readiness         |     2 | PWA/browser surface is portable; no Windows/macOS installer, packaging, support contract or platform validation.                                                                                                                                                                        |
| UX consistency                   |     6 | Broad UI/theme/mobile work and launch E2E exist; many new domains increase consistency/accessibility verification needs.                                                                                                                                                                |
| Documentation                    |     7 | Deployment, recovery, launch acceptance, product and architecture docs are unusually strong; roadmap and public claims needed this re-baseline.                                                                                                                                         |
| Observability                    |     4 | Health endpoints, logs, a worker last-report timestamp and per-household persisted-job diagnostics exist; metrics, alerting, SLOs, tracing and a support bundle remain absent.                                                                                                          |
| Cloud readiness                  |     1 | Cloud is product intent only; no tenancy/control plane/managed operations.                                                                                                                                                                                                              |
| Product differentiation          |     7 | The deterministic whole-household readiness thesis and many supporting domains are real; executable capability boundaries and shared-household evidence are not mature.                                                                                                                 |

## v2.2.0 milestone assessment

v2.2.0 is **release-worthy as a feature-rich self-hosted preview/stabilization base**, assuming its CI and image evidence are retained. It is **not yet justified as a broadly supported Self-Hosted Stable release for 100 unfamiliar households**. The release claims stronger than code evidence are: easy self-hosting as a supported product rather than a Compose script; robust recovery across independent deployments; household collaboration/authorization; executable extensibility through the SDK; and any implication of cloud readiness.

## Top 10 release blockers for 100 unfamiliar households

1. The authorization/isolation matrix is incomplete, especially for ID-based resources and trusted-access HTTP paths.
2. The model is user-scoped, not a complete household authorization/data-ownership model.
3. Installer and Compose now pin release versions and include a basic read-only doctor, but verified artifact provenance, automated upgrade/rollback, and a supported-host test matrix are missing.
4. Recovery is implemented but lacks repeated, version-to-version, cross-deployment acceptance evidence and stated RPO/RTO.
5. A security threat-model baseline now identifies auth, backups, remote pairing, restore and handoff risks, but no independent assessment or completed mitigation evidence exists.
6. Production Compose now requires encryption and database secrets, but secret rotation/lifecycle policy and a broader production-default audit are not evidenced.
7. Production dependency audit now gates critical/high findings, but image scanning, SBOMs, signatures/attestations, and a vulnerability-response process remain absent.
8. Worker last-report and persisted-job diagnostics exist, but no metrics, alerting, storage/backup monitoring, or operator support bundle exists.
9. Readiness/financial golden fixtures and coverage-calibration release gates are incomplete for the new breadth of signals.
10. No supported-host/platform matrix, resource checks, reverse-proxy/TLS deployment contract, or unfamiliar-user support runbook.

## Top 10 highest-value product opportunities

1. Make readiness explanations traceable from action to observation, freshness, assumption and coverage.
2. Promote only the highest-signal non-financial domains into real capabilities with executable coverage contracts.
3. Build a shared household model with explicit consent, roles and member-attribution—after isolation is proven.
4. Turn Morning Brief into a calm deterministic daily action queue with source links and uncertainty, not generic AI advice.
5. Make backup/recovery a visible household confidence feature: drill reminders, clear restore class and off-site health.
6. Add household transition continuity evidence and review workflows without claiming legal authority.
7. Deliver a `wardkeep doctor`/status experience that makes local-first operation approachable.
8. Improve insurance/estate/emergency coverage as "known/partial/not evaluated," never adequacy theater.
9. Use timeline and obligations to connect upcoming real-world events to readiness actions.
10. Establish a governed SDK runtime so community domains can contribute safely without bloating Core.

## Top 10 risks of expanding features before stabilization

1. A larger schema increases unrehearsed upgrade and restore failure modes.
2. New record types silently weaken backup completeness or import/export parity.
3. Convenience sharing creates unauthorized household disclosure.
4. More signals make scores look comprehensive while coverage is partial.
5. AI summaries accidentally gain authority over deterministic evidence.
6. An expanding registry falsely signals a plugin ecosystem without runtime safety.
7. UI breadth overwhelms mobile/accessibility and consistency testing.
8. Feature releases hide security debt in remote backup, credentials and sessions.
9. Support load for Docker/hosts grows faster than installer diagnostics.
10. Cloud urgency tempts a user-scoped codebase into unsafe multi-tenancy.
