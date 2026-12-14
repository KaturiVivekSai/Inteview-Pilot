# InterviewPilot AI — Firestore Security Specification

## 1. Data Invariants
1. **Strict User Isolation (PII Protection)**: Every collection is rooted under `/users/{userId}`. No user may read, list, create, update, or delete another user's profile, resumes, interview sessions, turns, transcripts, or roadmaps.
2. **Master Gate Parent Existence**: Subcollections (`resumes`, `interviews`, `roadmaps`) require the parent `/users/{userId}` document to exist. `turns` require the parent `/users/{userId}/interviews/{interviewId}` document to exist.
3. **Immutable Ownership & Creation Timestamps**: `uid` / `userId`, `id`, `interviewId`, and `createdAt` can never be mutated on update. All timestamps must equal `request.time`.
4. **Terminal State Locking**: Once an `InterviewSession` transitions to `status == 'completed'`, it cannot be modified again (users may delete it for privacy/data removal, but cannot tamper with completed scores).
5. **Strict Schema & Bounds**: Every string enforces `.size()` limits matching `firebase-blueprint.json`; every array enforces `.size() <= MAX`; unknown/shadow keys are rejected via `hasOnly()`.

## 2. Adversarial "Dirty Dozen" Test Payloads
1. **Cross-User Profile Read**: User B attempts `get(/users/userA)` -> `PERMISSION_DENIED`.
2. **Identity Spoofing on Create**: User A writes `/users/userA/resumes/r1` with `userId: "userB"` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection**: User A writes `/users/userA` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
4. **ID Poisoning**: User A writes `/users/userA/interviews/bad$id/../../../x` or >128-char ID -> `PERMISSION_DENIED`.
5. **Timestamp Forgery**: User A writes `createdAt` with a backdated client timestamp instead of `serverTimestamp()` (`request.time`) -> `PERMISSION_DENIED`.
6. **Orphaned Resume Write**: User A writes `/users/userA/resumes/r1` when `/users/userA` does not exist -> `PERMISSION_DENIED`.
7. **Orphaned Turn Write**: User A writes `/users/userA/interviews/missing/turns/t1` -> `PERMISSION_DENIED`.
8. **Terminal State Tampering**: User A attempts to update `overallScore` on an interview with `status == 'completed'` -> `PERMISSION_DENIED`.
9. **Score Out-of-Range Poisoning**: User A submits `overallScore: 999` or `-5` -> `PERMISSION_DENIED`.
10. **Array Exhaustion**: User A submits 200 items in `skills` array (exceeding limit 50) -> `PERMISSION_DENIED`.
11. **Oversized String DoW**: User A submits a 50KB `jobRole` string -> `PERMISSION_DENIED`.
12. **Unverified User Write**: Unauthenticated or unverified token attempts to write `/users/userA` -> `PERMISSION_DENIED`.
