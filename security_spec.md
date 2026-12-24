# ClearFlow Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: Every document in `/users/{userId}` and its subcollections (`transactions`, `budgets`, `savingsGoals`) is readable and writable exclusively by the authenticated, email-verified user whose `request.auth.uid == userId`. No blanket reads or cross-user list queries exist.
2. **Master Gate Relational Integrity**: Subcollection writes (`transactions`, `budgets`, `savingsGoals`) require the parent `/users/{userId}` document to exist on create and bind `data.userId == userId == request.auth.uid`.
3. **Immutability & Temporal Integrity**: `uid`, `userId`, and `createdAt` are immutable after creation. `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
4. **Volumetric & Schema Enforcement**: All strings enforce `.size()` limits matching `firebase-blueprint.json`; all IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars); monetary amounts are positive numbers bounded to `<= 100000000`; shadow/unknown fields are rejected via `hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Yield PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /users/alice/transactions/tx1` with `auth = null`.
2. **Cross-User PII Read**: `GET /users/alice` authenticated as `bob`.
3. **Unverified Email Write**: `CREATE /users/alice/transactions/tx1` with `auth.token.email_verified = false`.
4. **Identity Spoofing on Create**: `CREATE /users/alice/transactions/tx1` by `alice` with `userId: "bob"`.
5. **Shadow Field Injection (UserProfile)**: `CREATE /users/alice` including ghost key `isAdmin: true`.
6. **Shadow Field Injection (Transaction Update)**: `UPDATE /users/alice/transactions/tx1` adding `verified: true`.
7. **Resource Poisoning via Oversized ID**: `CREATE /users/alice/transactions/<200-char-id>`.
8. **Value Poisoning (Negative/Zero Amount)**: `CREATE /users/alice/transactions/tx2` with `amount: -50`.
9. **Value Poisoning (Invalid Type on Update)**: `UPDATE /users/alice/budgets/b1` setting `limitAmount: "five hundred"`.
10. **Immutable Timestamp Tampering**: `UPDATE /users/alice/transactions/tx1` modifying `createdAt`.
11. **Client-Spoofed Timestamp on Create**: `CREATE /users/alice/savingsGoals/g1` with `createdAt` set to a past timestamp instead of `request.time`.
12. **Orphaned Subcollection Write**: `CREATE /users/ghost/transactions/tx1` when `/users/ghost` parent document does not exist.
