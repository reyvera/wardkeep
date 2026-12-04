---
layout: default
title: Roadmap
nav_order: 5
permalink: /roadmap/
---

# Wardkeep Roadmap

> **Release-state update (v2.2.0):** Wardkeep has already delivered much of
> the former decision-engine and household-record roadmap: Readiness Model 2,
> explainable observations/scenarios, daily briefs, investments, real estate,
> vehicles, home maintenance, emergency preparedness, transitions, backup
> recovery, and capability contracts. The next priority is operational proof,
> secure self-hosting, and household authorization—not feature breadth. The
> source-of-truth engineering re-baseline is
> [`docs/roadmap-v2.md`](https://github.com/reyvera/wardkeep/blob/main/docs/roadmap-v2.md)
> with the release scorecard in
> [`docs/release-readiness-v2.md`](https://github.com/reyvera/wardkeep/blob/main/docs/release-readiness-v2.md).

Wardkeep is becoming a private household-readiness command center. Finance is the evidence layer—not the destination. The work is sequenced so the product earns trust before it expands its claims.

## Product compass

Every release should make at least one of these questions easier to answer: what is happening in my household, why does it matter, how prepared am I, or what should I do next? The active model organizes readiness around **Protection**, **Provision**, **Prosperity**, and derived **Peace**. The legacy Preparation pillar remains visible only in explicitly labeled model-1 history; it is not part of current readiness scoring.

## Release map

| Generation | Status  | Outcome                                                                                                             |
| ---------- | ------- | ------------------------------------------------------------------------------------------------------------------- |
| v2.2.x     | Current | Stabilize v2.2.0 with release evidence, recovery, isolation, security, diagnostics and readiness-correctness gates. |
| v2.3       | Next    | Versioned Linux installer and Wardkeep CLI.                                                                         |
| v2.4       | Planned | Supportable Windows/macOS self-hosting.                                                                             |
| v2.5       | Planned | Genuine household data model, authorization and advisor evidence maturity.                                          |
| v2.6–v2.7  | Planned | Cloud foundation, then a private beta—only after tenancy and operations gates.                                      |
| v3.0       | Planned | Public managed convenience and a governed capability platform.                                                      |

## Current release: v2.2.0 readiness and recovery baseline

| Workstream               | Status      | Boundary                                                                                                                                                 |
| ------------------------ | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Readiness Model 2        | Implemented | Deterministic direct pillars and derived Peace are live; coverage calibration remains release-critical.                                                  |
| Household-domain records | Substantial | Vehicles, home, emergency preparedness, obligations, transitions, investments and real estate have landed; not every record is an executable capability. |
| Advisor / brief          | Substantial | Deterministic insights, daily briefs and source-linked local memory exist; AI is not an authority.                                                       |
| Backup and migration     | Substantial | Encrypted backup/restore, remote opaque copies, recovery drill and forward migrations exist; repeatable cross-version proof remains required.            |
| Household authorization  | Foundation  | Membership, trusted access and audit records exist, but the data model is still principally user-scoped rather than shared-household scoped.             |
| Capability SDK           | Foundation  | Contracts and manifest validation exist; package installation, sandboxing, permissions and lifecycle do not.                                             |

## Launch gates

Wardkeep launches the readiness experience only when these gates are true:

1. Scores never present missing information as good news.
2. A person can understand the factors, assumptions, coverage, and change behind each score.
3. Spending and budget analytics use actual transaction data and truthful projections.
4. The Dashboard answers what changed, what is coming, and what to do next.
5. Installation, upgrade, backup/restore, bank sync, CI, and support diagnostics are dependable.

## Public roadmap versus implementation tasks

This page is the public, outcome-oriented roadmap. The detailed engineering plan is maintained in the repository at [`.kiro/specs/ai-personal-finance-app/tasks.md`](https://github.com/reyvera/wardkeep/blob/main/.kiro/specs/ai-personal-finance-app/tasks.md).

GitHub Issues should be the execution tracker: one issue per independently reviewable outcome, linked to a release/milestone and labeled by phase, area, priority, and status. The long-form task plan remains the architecture and acceptance-criteria source of truth; issues should link back to the exact task section instead of duplicating it.

The [Decision Engine / Launch Readiness GitHub Project](https://github.com/users/reyvera/projects/1) now tracks the active launch-gate outcomes and their status. The next operational work is to expand it as independently reviewable outcomes are ready, use it for weekly sequencing, and repair the legacy task-sync hooks to use explicit issue references.
