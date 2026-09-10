# Authorization and isolation release matrix

**Status:** v2.2.x release gate — started
**Scope:** single-deployment, user-scoped Wardkeep at v2.2.0. This is not evidence of multi-tenant cloud isolation.

Every resource operation that accepts an identifier must establish ownership or an explicit, narrowly scoped grant before it reads, updates, deletes, restores, exports, or transfers data. A `NotFound` response is preferred to revealing whether another user's record exists.

## Required evidence

| Surface                                            | Current ownership boundary                                                                                             | Negative-test requirement                                                                                     | Current evidence                                                                                      |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Authentication pipeline                            | Bearer session is validated before `UserScopeInterceptor` assigns `userId`                                             | Missing/invalid credentials never reach scoped services; only the validated session user is attached          | AuthGuard and user-scope tests cover request handoff; add real-stack credential-expiry coverage.      |
| Core financial records                             | `userId` on account, transaction, category, budget, rule, debt, recurring, planned-expense, goal and cashflow services | User B cannot read/change/delete User A records by ID or related ID                                           | Planned-expense and goal mutation denial is tested; audit the remaining core services before v2.2.1.  |
| Readiness, recommendations, timeline and Advisor   | Request `userId` passed into service queries                                                                           | User B cannot view User A scores, observations, scenarios, action history or brief                            | Existing service/controller tests; needs explicit two-user integration fixture.                       |
| Investments / real estate                          | Account relation constrained by `account.userId`                                                                       | User B cannot mutate a holding/property/mortgage relation owned by User A                                     | Service tests exist; add cross-user cases where absent.                                               |
| Vehicles / maintenance                             | Vehicle lookup constrained by `id + userId` before mutation                                                            | User B cannot mutate vehicle or maintenance records                                                           | Added unit tests in `vehicles.service.spec.ts`.                                                       |
| Home, emergency, insurance, estate and obligations | Direct `userId` ownership                                                                                              | User B cannot mutate or enumerate private planning/protection records                                         | Home, emergency, obligations, insurance and estate denial is tested; audit remaining record services. |
| Income and dependents                              | Direct `userId` ownership                                                                                              | User B cannot alter private employment or dependent-planning context                                          | Income-source and dependent mutation denial is tested; add enumeration and HTTP coverage.             |
| Backups / restores                                 | Backup lookup constrained by `id + userId`                                                                             | User B cannot restore, list, transfer or read User A archive                                                  | Restore and archive-for-transfer denial are tested; add two-user integration/recovery evidence.       |
| Remote backup pairing/transfers                    | Peer/offer/backup constrained by owning user or authenticated peer protocol                                            | User B cannot revoke/send/browse another user's peer or archive                                               | Peer revocation and send denial are tested; add browse, replay and HTTP coverage.                     |
| Trusted access / transitions                       | Owner/recipient IDs plus active explicit scopes                                                                        | No access before acceptance; revoke/lockout prevents later view; recipient sees only permitted shared summary | Strong unit coverage; add HTTP two-user acceptance/revocation test.                                   |
| Household membership                               | One `userId` membership and owner household                                                                            | Membership never grants financial-record access until a deliberate household data model ships                 | Unit coverage; assert this boundary in future household migration tests.                              |
| Internal worker endpoints                          | HMAC derived from deployment encryption key                                                                            | Browser/user credentials cannot invoke internal mutation routes                                               | Existing internal controller tests; add invalid/missing signature HTTP cases where absent.            |

## v2.2.1 exit criteria

1. The inventory above is expanded to every authenticated controller route and every ID-based service mutation.
2. Every row has at least one automated negative test using two distinct users, or a documented reason it cannot be exercised at that layer.
3. Trusted-access scope acceptance, revocation and emergency lockout have HTTP-level regression coverage.
4. Backup/remote-backup recovery tests prove user B cannot access user A's metadata or archive path.
5. Any query lacking an owner/grant predicate is remediated before release; no exception is accepted silently.

## Implementation rule

Do not use this matrix to imply household sharing. Current membership and trusted-access data only support the explicitly documented transition and handoff flows. Introducing a `householdId` query condition into existing financial records is a v2.5 migration/security project, not a shortcut suitable for v2.2.x.
