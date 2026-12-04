# v2.2.x security threat model

**Status:** release-gate baseline, not an independent security assessment.

This document describes the deployed self-hosted v2.2.x architecture as it exists today. It does not claim that Wardkeep is cloud multi-tenant, a legal handoff system, or a general emergency-access system.

## Assets and security objectives

The highest-value assets are household financial and readiness records, backup archives and recovery passphrases, bank-provider credentials, AI-provider keys, session tokens, remote-backup peer secrets, and trusted-access summaries. The primary objectives are to prevent unauthorized disclosure or mutation, retain recoverability after failure, and avoid presenting AI output as deterministic financial truth.

## Trust boundaries

| Boundary                    | Current control                                                                                                                                                 | Residual release concern                                                                                                                                                            |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Browser/WebSocket to API    | Bearer session guard; user scope is attached only after session validation; HTTP and notification sockets use the same CORS allowlist, and sockets join rooms only after session validation | Complete route-by-route negative authorization evidence is unfinished.                                                                                                              |
| API to PostgreSQL/Redis     | Private Compose network; API database health check; database stores household records; app containers drop Linux capabilities and prohibit privilege escalation | Compose isolation is not cloud tenant isolation; app images still run as root pending a backup-volume ownership migration, and production secret rotation needs an operator policy. |
| Worker to internal API      | HMAC token derived from deployment encryption key for internal scheduled routes                                                                                 | Key rotation and a comprehensive internal-route audit are not complete.                                                                                                             |
| Backup archives             | AES-GCM encrypted manual archives; automatic archives use a deployment-protected scheduled key                                                                  | Cross-deployment recovery evidence, retention/storage monitoring and RPO/RTO remain incomplete.                                                                                     |
| Remote backup peer          | Paired peer secret encrypted at rest; request HMAC, timestamp and single-use nonce                                                                              | Public TLS/origin configuration and adversarial transfer/replay acceptance need repeated deployment tests.                                                                          |
| Trusted access / transition | Explicit scopes, acceptance/revocation, emergency lockout and audit records                                                                                     | It is not legal authority or broad household sharing; HTTP-level revocation regression coverage is incomplete.                                                                      |
| AI providers                | Local-first modes and privacy selection; deterministic readiness is calculated independently                                                                    | Cloud/hybrid modes still require clear user disclosure and credential lifecycle controls.                                                                                           |
| Release artifacts           | Version-pinned installer/images, Dependabot, pull-request dependency review and CodeQL                                                                          | No image scanning, SBOM, signed provenance, digest policy or vulnerability-response process.                                                                                        |

## Primary threats and required mitigations

| Threat                                               | Current mitigation                                                                | v2.2.x exit evidence                                                                                         |
| ---------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Stolen or replayed browser session                   | Session validation, expiry, logout, auth tests, rate limiting/lockout             | Expired/revoked session HTTP tests; published cookie/token and operator-secret handling policy.              |
| Cross-user notification delivery through a socket    | Socket ignores caller-supplied user IDs; validates a session before joining its derived user room | Socket handshake/revocation and cross-origin acceptance tests in a running deployment.                       |
| Cross-user record access through an ID               | Services commonly constrain records by `userId`; authorization matrix is underway | Two-user negative test for every ID-based route and grant/revocation path; fix every unscoped query.         |
| Malicious or replayed remote-backup request          | HMAC signatures, bounded clock skew, nonce claim, paired status                   | External/public-origin and replay/peer-revocation acceptance suite.                                          |
| Backup or restore destroys the wrong household state | Owner-scoped lookup, encrypted backups, recovery drill and UI confirmations       | Version-to-version disposable restore, user-B archive denial, documented RPO/RTO and support procedure.      |
| Worker outage silently stops backups or briefs       | Durable job timestamps and worker heartbeat are visible in Settings               | Defined freshness thresholds, alerting/support export, and tested failure/restart behavior.                  |
| Installer or image substitution                      | Version-pinned source download and image tag                                      | Checksums or signed provenance, digest pinning, documented verification, and vulnerability response process. |
| Secret exposure through logs/diagnostics             | API keys and peer secrets are encrypted/masked; doctor does not source `.env`     | Redaction tests, rotation procedure, minimum secret policy, and review of error/log paths.                   |
| AI advice is mistaken for source-of-truth            | Deterministic readiness calculations and provenance; AI is explanatory            | Golden readiness fixtures and UI copy tests that preserve evidence/provenance.                               |

## Explicit non-go criteria

Do not declare Self-Hosted Stable if any known critical/high unauthorized-access, secret-exposure, data-loss, restore, or deterministic-calculation defect remains unresolved. Do not declare Cloud Ready until the user-scoped data model is replaced with an enforced household/tenant authorization design and its escape tests pass.

## Review cadence and ownership

Revisit this model for every new external integration, new internal worker route, backup/recovery change, trusted-access scope, or change to the data ownership model. A release candidate must record: the authorization matrix result, dependency/image scan result, recovery-drill result, known-risk disposition, and the reviewer responsible for sign-off.
