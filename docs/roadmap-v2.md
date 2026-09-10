# Wardkeep roadmap re-baseline

**Status:** adopted planning baseline for work after v2.2.0

**Audit point:** `v2.2.0` / `fb29633` (2026-09-09), compared with `v2.1.1` / `1ff0e58`
**Branch relationship at audit:** `develop` is `v2.2.0`; `main` is 299 commits behind `develop` and has no commits not in `develop`.

## Product decision

Wardkeep is a local-first household-readiness product. Finance is a major evidence layer, not the product boundary. Its differentiation is **deterministic, explainable evaluation of whole-household readiness across financial and non-financial domains**. AI may explain, summarize, categorize, and converse about recorded facts and deterministic results; it must not create financial facts or readiness scores.

A first-party domain belongs in Core only when it produces observations that materially affect a Readiness capability or enables a meaningful household action. The Capability SDK is the long-term expansion boundary; Core must not become a collection of unrelated household utilities.

## What v2.2.0 changed

The release contains 301 commits after v2.1.1, 67 checked-in Prisma migrations, CI migration/schema validation, container build validation, a recovery drill, and Chromium launch E2E. It landed much of the former "later" roadmap early: Model 2, readiness history/scenarios/provenance, recommendations, daily briefs, investments, real estate, vehicles, home maintenance, emergency preparedness, household obligations/transitions, trusted-access foundations, scheduled/remote backup, and the Capability SDK contract.

This is a significant capability release, not proof of broad operational maturity. In particular, first-party records are still primarily keyed to `userId`; the one-membership-per-user Household model coordinates continuity but does not make Wardkeep a shared household data model or a cloud tenancy model. The SDK validates manifests and registers core metadata, but non-finance capabilities are registry placeholders and there is no sandboxed package installation, permission model, lifecycle, or compatibility test suite.

## Current capability maturity

| Area                           | Maturity                            | Evidence and remaining boundary                                                                                                                                                                                                                      |
| ------------------------------ | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Readiness Engine               | Substantial                         | Deterministic signals, coverage/provenance, snapshots, trends, explanations, scenarios, recommendations, and worker snapshots exist. Coverage calibration and end-to-end correctness fixtures remain release-critical.                               |
| Readiness Model 2              | Implemented                         | Protection/Provision/Prosperity are directly weighted; Peace is derived; legacy Model 1 remains isolated. Do not reopen taxonomy work without a versioned model contract.                                                                            |
| Advisor / Morning Brief        | Substantial                         | Deterministic insights, daily briefs, memory, timeline and chat routing exist. It is not a verified advisor, automated-action system, or authoritative planning engine.                                                                              |
| Household model / membership   | Foundation only                     | Owner household, one membership, surviving-lead path, invitations, grants, audit records exist. No shared records, household roles/permissions, multi-member collaboration, or household-level scoping.                                              |
| Capability SDK                 | Foundation only                     | Types, manifest validation, registry and a finance implementation exist. No loading/installing, isolation, permissions, migrations, UI contribution safety, or third-party compatibility policy.                                                     |
| Investments                    | Partial                             | Holdings and recorded quote snapshots contribute to net worth. No portfolio import/reconciliation, corporate actions, allocation analysis, or market-data operating policy.                                                                          |
| Real estate                    | Partial                             | Recorded valuation, mortgage relationship and equity endpoint exist. No valuation integrations, history/quality controls, or broader property readiness model.                                                                                       |
| Vehicles                       | Substantial record capability       | Ownership, valuation, maintenance, timeline, backup and signals exist; coverage/quality calibration remains.                                                                                                                                         |
| Insurance                      | Partial                             | Policies, renewals, deductibles, payment context and limited signals exist. Adequacy is explicitly not reliably evaluated.                                                                                                                           |
| Planned expenses               | Substantial                         | Lifecycle, timeline and readiness treatment exist; validate cash-flow interactions and user explanations.                                                                                                                                            |
| Recurring / subscriptions      | Substantial                         | Recurrence, subscription UI, cancellation dates and post-cancellation warnings exist. Detection confidence and review workflow remain product work.                                                                                                  |
| Financial goals                | Substantial record capability       | CRUD, timeline and backup exist; they are not yet a verified financial-plan/readiness model.                                                                                                                                                         |
| Home maintenance               | Substantial record capability       | Assets, maintenance, reminders, backups and risk signals exist. No formal home-capability implementation yet.                                                                                                                                        |
| Emergency preparedness         | Substantial record capability       | Checklist, demo data and signals exist; needs coverage and recommendation validation.                                                                                                                                                                |
| Household obligations          | Substantial                         | Records, scenarios and readiness implications exist; needs shared-household semantics before collaboration claims.                                                                                                                                   |
| Transitions / trusted access   | Foundation to partial               | Consent/revocation/lockout/audits and handoff summaries exist; it is deliberately not legal authority, emergency access, or general data sharing.                                                                                                    |
| Backup / restore               | Substantial, not fleet-proven       | Encrypted manual/scheduled backups, restore controls, paired opaque remote copies and recovery drill exist. Cross-deployment portability and repeated real-world recovery evidence remain gaps.                                                      |
| Migrations                     | Strong foundation                   | Forward-only Prisma deploy, strict baseline and CI schema-diff check exist. Upgrade matrix and production fixture rehearsal are missing.                                                                                                             |
| CI/CD                          | Strong foundation                   | Build/lint/unit/migration/schema/Docker/compose/recovery/E2E checks and dependency review exist. No image/code scanning, image signing/SBOM, release evidence bundle, or cross-platform matrix.                                                      |
| Containers                     | Partial                             | Multi-container Compose and health checks exist; production Compose exposes web only and drops app-container capabilities/no-new-privileges. Non-root policy, vulnerability management, resource limits and supply-chain attestations remain absent. |
| Authentication / authorization | Partial                             | Session auth, password reset/lockout/rate-limit tests, Helmet, CORS and encryption exist. There is no demonstrated comprehensive authorization matrix, MFA, secure secret rotation, or shared-household authorization.                               |
| Tenant isolation               | Single-user scoped, not cloud ready | Controllers/services commonly pass `userId`. This is useful isolation for self-hosting, but is not a tenant boundary, database policy, or cloud authorization design.                                                                                |
| Installer / CLI                | Early stabilization                 | Installer and production Compose now default to matching immutable release tags, with a read-only Compose/service/health diagnostic; preflight, upgrade/rollback automation, uninstall, noninteractive test matrix, and Wardkeep CLI remain absent.  |
| Windows/macOS packaging        | Not started                         | Browser/PWA works where supported, but no native installer/package/support contract exists.                                                                                                                                                          |
| Cloud architecture             | Not started                         | Product philosophy permits managed convenience; no tenancy, control plane, account lifecycle, managed backups, relay, billing, support or production operations architecture exists.                                                                 |

## Milestone sequence

The order is deliberate: establish trustworthy self-hosted operations and a release gate before adding a shared household model or hosting it. Parallel work is allowed only where it does not change the same data/security boundary.

### v2.2.x — Stabilize the current release line

- **Goal:** make v2.2 safe to give to unfamiliar self-hosted households under a documented support contract.
- **Scope:** release evidence, correctness fixtures for readiness/financial calculations, permission/isolation audit, backup/restore/upgrade rehearsal, installer hardening, security and operational baseline. Freeze unrelated new domains.
- **Major engineering tasks:** create seedable multi-user isolation tests; add regression fixtures for signal inputs, coverage, scores and Model 1/2 separation; run upgrade/recovery from v2.1.1 and v2.2.0 data; make installer version-aware and validate prerequisites/configuration; add structured logs, readiness/backup/worker health and operator diagnostics; pin and scan images/dependencies; publish a support/runbook matrix.
- **Security requirements:** remove production defaults for encryption and database passwords; threat-model backup pairing, restore and trusted access; authorization test matrix for every ID-based endpoint; dependency/image scanning and secret-handling guidance.
- **Testing requirements:** clean install, upgrade, rollback decision path, restore to disposable target, remote-copy recovery, two-user negative authorization suite, calculation fixtures/property tests, API/web/browser smoke tests, and Compose test on supported Linux hosts.
- **User-facing outcome:** an operator can install, update, diagnose, back up and restore without source access or developer intervention.
- **Exit criteria:** the Self-Hosted Stable definition below is met for two consecutive release candidates; critical/ high security findings are resolved or explicitly accepted; no unproven correctness claim remains in release copy.
- **Major risks:** release urgency masks data-loss or cross-user defects; "latest" artifacts make recovery irreproducible; broad feature fixes reintroduce Model 2 regressions.
- **Dependencies:** none; this gates v2.3 and all shared/cloud work.
- **Recommended order / parallelism:** (1) evidence and threat model, (2) isolation + recovery + upgrade tests, (3) installer/diagnostics, (4) release candidate. Documentation/observability can run alongside tests; installer changes wait for artifact/version policy.

### v2.3 — Easy self-hosting / Linux installer and Wardkeep CLI

- **Goal:** turn the Compose deployment into a versioned, repeatable Linux appliance experience.
- **Scope:** signed/pinned release artifacts; `wardkeep` CLI for install, status, doctor, backup, restore-assist, update and logs; Linux support matrix; safe configuration/upgrade UX.
- **Major engineering tasks:** package an idempotent installer and CLI; select explicit version/image digests; preflight Docker, disk, ports, memory and permissions; store configuration with restrictive permissions; migrate only after verified backup; produce support bundles with redaction; document supported distributions and reverse-proxy/TLS patterns.
- **Security requirements:** checksum/signature verification, no curl-to-unpinned-main installation, secure file modes, secret redaction, no credentials in diagnostics, and explicit TLS/public-origin validation.
- **Testing requirements:** fresh install, rerun, upgrade, invalid-config, disk/port failure, backup and recovery, uninstall-with-data-preservation, and supported-distro CI/VM tests.
- **User-facing outcome:** a household can run supported commands and receive actionable diagnostics rather than Compose internals.
- **Exit criteria:** all commands are idempotent/documented, releases are reproducible by version/digest, and v2.2.x recovery gates continue to pass.
- **Major risks:** a convenience script becomes an unreviewed privileged installer; Docker support varies across Linux hosts.
- **Dependencies:** v2.2.x artifact, security and recovery policy.
- **Recommended order / parallelism:** CLI/domain model and docs can proceed in parallel; installer release path depends on the artifact/signing policy.

### v2.4 — Cross-platform self-hosting for Windows/macOS

- **Goal:** provide a supportable self-hosted experience on Docker Desktop hosts without changing product capability by platform.
- **Scope:** platform launchers/installers, data-location/backups guidance, upgrade/recovery UX, support matrix; no artificial feature gating.
- **Major engineering tasks:** validate Docker Desktop/WSL2 and macOS paths, networking, file permissions and resource checks; distribute signed platform helpers if needed; make CLI portable; document platform-specific recovery and reverse-proxy paths.
- **Security requirements:** code signing/notarization if binaries are distributed, least-privilege file handling, secret-storage guidance and no platform-specific fallback to weak credentials.
- **Testing requirements:** clean install/upgrade/recovery smoke tests on supported Windows and macOS runners or managed hardware; CLI contract tests shared with Linux.
- **User-facing outcome:** supported Windows and macOS households receive the same data ownership and recovery guarantees as Linux.
- **Exit criteria:** published support matrix and automated/repeated platform acceptance evidence; no known platform-specific data-loss path.
- **Major risks:** Docker Desktop licensing/support variability and insufficient access to physical-platform testing.
- **Dependencies:** v2.3 CLI/artifact contract and v2.2.x recovery gates.
- **Recommended order / parallelism:** platform research and test harnesses can run alongside late v2.3; shipping depends on v2.3.

### v2.5 — Household model + Advisor maturity

- **Goal:** make Wardkeep genuinely household-aware while keeping deterministic evaluation and explicit consent at the center.
- **Scope:** explicit household data ownership/scoping, roles and invitations, authorization policy, household-aware observations/readiness, capability promotion criteria, advisor explanation quality. Do not promise legal authority or emergency access.
- **Major engineering tasks:** decide and migrate from user-owned records to household-owned records with member attribution; implement role/scope policy centrally; add policy tests and audit events; migrate existing continuity records safely; convert selected mature domains into executable capabilities; give Advisor source links, uncertainty, freshness and deterministic action rationale.
- **Security requirements:** deny-by-default household authorization, membership changes/revocation propagation, immutable audit trail policy, export/delete boundaries, and migration rollback/recovery plan.
- **Testing requirements:** multi-member collaboration and negative-access integration tests, migration fixtures from single-user data, readiness consistency under membership changes, and usability tests proving scope/consent is understandable.
- **User-facing outcome:** authorized household members can coordinate a shared readiness picture without accidental disclosure or AI-invented conclusions.
- **Exit criteria:** household scope is enforced below controllers, all ownership-sensitive tables are migrated or explicitly excluded, and each active capability publishes coverage/provenance/actions.
- **Major risks:** converting `userId` semantics in place; accidental overbroad sharing; confusing trusted handoff with legal authority.
- **Dependencies:** v2.2.x authorization/recovery baseline; v2.3 CLI improves migration support.
- **Recommended order / parallelism:** data model/policy first, then migrations/tests, then UX and advisor. Advisor copy work can parallelize but cannot redefine authorization.

### v2.6 — Cloud foundation

- **Goal:** establish a secure multi-tenant managed-operating foundation without removing self-hosted capability.
- **Scope:** tenancy/control-plane design, deployment isolation, managed identity, secrets, observability, backup/restore operations, relay architecture and incident runbooks. No broad public launch.
- **Major engineering tasks:** define tenant/data-plane boundaries and isolation choice; provision/deprovision lifecycle; managed Postgres/Redis/queues; secrets/key rotation; centralized audit/metrics/logs; backups and disaster recovery; secure relay/public-origin approach; operator tooling and cost controls.
- **Security requirements:** independent authorization enforcement, tenant-isolation tests, encryption/key lifecycle, SSO/MFA policy, least-privilege operations, audit retention, vulnerability response and incident procedures.
- **Testing requirements:** tenant escape tests, load/failure/restore drills, region/environment separation tests, provisioning/deprovisioning tests, and threat-model review.
- **User-facing outcome:** a managed foundation exists for invited users while Community remains full-function local-first software.
- **Exit criteria:** Cloud Ready definition below is met in non-production and an external security review has no unresolved critical/high findings.
- **Major risks:** treating user-scoped self-hosted code as cloud tenancy; coupling paid features to core data access; operational cost and compliance burden.
- **Dependencies:** v2.5 household/policy model and v2.2.x recovery/security gates.
- **Recommended order / parallelism:** architecture/security work can begin during v2.5; production implementation waits for the household scope decision.

### v2.7 — Private cloud beta

- **Goal:** validate managed operation with a small, consented cohort and bounded support commitments.
- **Scope:** invite-only tenants, support/on-call workflow, managed backups/relay/notifications, telemetry with privacy controls, beta feedback and migration paths.
- **Major engineering tasks:** cohort tooling, status/incident communication, billing-free or tightly controlled entitlement path, operational dashboards, support export, backup recovery exercises, feedback triage and self-hosted export parity.
- **Security requirements:** beta terms and data handling, incident response, account recovery, audit access, penetration test follow-up, privacy-preserving telemetry opt-in.
- **Testing requirements:** beta onboarding/offboarding, support-assisted recovery, restore RTO/RPO rehearsal, load tests at cohort limits and recurring tenant-isolation regression suite.
- **User-facing outcome:** selected households get convenience services without surrendering data portability or local-first alternatives.
- **Exit criteria:** measurable reliability/restore/support targets are achieved for a defined period; beta feedback has no unresolved safety pattern; export/self-host migration works.
- **Major risks:** support burden exceeds automation; beta users become production users without the controls; unclear data responsibility.
- **Dependencies:** v2.6 Cloud Ready gates.
- **Recommended order / parallelism:** service polish can parallelize with beta tooling; enrollment waits for operating gates.

### v3.0 — Public Wardkeep Cloud / platform generation

- **Goal:** launch public managed Wardkeep and a governed capability platform while retaining a complete self-hosted Community product.
- **Scope:** public onboarding, managed operations, relay/connectivity, backups, notifications, billing, SLA/support policy, capability distribution governance.
- **Major engineering tasks:** production control plane, entitlement/billing isolation, public docs/status, support and incident programs, SDK package signing/review/permissions/sandboxing, compatibility and deprecation policy, marketplace only after safety model is proven.
- **Security requirements:** recurring independent review, signed supply chain/SBOM, tenant penetration testing, privacy/compliance controls appropriate to markets served, disclosure and patch policy.
- **Testing requirements:** production-scale reliability and disaster-recovery exercises, package adversarial tests, public onboarding/payment tests, accessibility/browser/device suite and SLO monitoring.
- **User-facing outcome:** Wardkeep Cloud sells managed convenience, operations, connectivity, backup, relay and support—not artificial restrictions on self-hosted household readiness.
- **Exit criteria:** public Cloud Ready gates, published SLOs/data portability, capability governance, support coverage and incident readiness.
- **Major risks:** platform ecosystem exposes household data; monetization pressure weakens Community; operations outgrow architecture.
- **Dependencies:** successful v2.7 beta and a secure executable SDK runtime.
- **Recommended order / parallelism:** community SDK design can proceed during private beta; public marketplace cannot precede package isolation and governance.

## Definitions and release recommendation

### Wardkeep Self-Hosted Stable

This is a release gate, not a version label. A release is Self-Hosted Stable only when a supported household can perform a clean version-pinned install, secure initial configuration, normal use, deterministic readiness review, upgrade, encrypted backup, restore to a disposable target, and operator diagnosis without developer intervention. All migrations must be forward-only and rehearsed; user/household isolation must have negative tests; release artifacts must be traceable; no known critical/high data-loss, unauthorized-access, or financial/readiness correctness defect may remain. The supported OS/Compose/browser matrix, backup retention responsibility, upgrade/rollback decision path, and support boundaries must be published.

**v2.2.0 verdict:** it satisfies important engineering prerequisites (CI, migrations, recovery drill, health checks, encrypted backups, launch E2E), but does **not** yet satisfy this definition. v2.2.x now pins installer and production-image defaults to release versions and exposes persisted per-household operational evidence, including a worker last-report timestamp; cross-user authorization is still not evidenced as a complete matrix, supply-chain controls are absent, and recovery/upgrade evidence is not a repeated supported-host release gate.

### Wardkeep Cloud Ready

Cloud Ready requires Self-Hosted Stable plus a deliberate multi-tenant architecture—not merely an internet-reachable Compose deployment. It requires enforced tenant/household authorization below endpoint conventions, provisioning/deprovisioning, encryption and key rotation, backups with proven RPO/RTO, observability/SLOs, incident/support operations, secure relay/connectivity, data export/deletion, privacy controls, threat modeling, and independent security validation. Community must retain equivalent core data ownership and readiness functionality.

**Current verdict:** not Cloud Ready. No cloud tenancy/control plane or managed operational boundary is present.

### Recommended next release

Release **v2.2.1** only after a short stabilization sprint closes the v2.2.x gates; otherwise use a clearly marked `v2.2.1-rc.1`. Do not call it Self-Hosted Stable yet. The next feature release should be **v2.3.0** after the versioned Linux installer/CLI is complete.
