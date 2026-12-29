# Security Specification — StudyDesk (Firebase Firestore)

## 1. Data Invariants
1. Every document lives strictly under `/users/{userId}/...`, where `userId == request.auth.uid` and `request.auth.token.email_verified == true`.
2. Secret AI provider API keys are NEVER written to Firestore or exposed to the frontend bundle.
3. All `ownerId` and `createdAt` fields are immutable after creation; timestamps must equal `request.time`.
4. All document IDs must pass `isValidId()` (`^[a-zA-Z0-9_\-]+$`, length <= 128).
5. All string fields enforce explicit `.size()` bounds; all array fields enforce `.size() <= MAX` bounds.
6. Every `allow update` begins with its `isValid*()` helper and restricts mutated keys via `affectedKeys().hasOnly(...)`.
7. Terminal state `status == 'completed'` on `TestAttempt` locks subsequent client updates.
8. PII (`email`, `displayName`, learning profile) under `/users/{userId}/profile/{profileId}` is strictly readable only by its owner.

## 2. Dirty Dozen Payloads (All must yield PERMISSION_DENIED)
1. **Cross-user read**: User B attempts `get /users/userA/profile/info`.
2. **Unverified email write**: User with `email_verified: false` attempts `create /users/userA/tasks/t1`.
3. **Owner spoofing**: User A attempts `create /users/userA/tasks/t1` with `ownerId: "userB"`.
4. **Shadow field injection**: User A attempts `create /users/userA/subjects/s1` with extra field `isAdmin: true`.
5. **Immutable owner mutation**: User A attempts `update /users/userA/tasks/t1` changing `ownerId`.
6. **Spoofed timestamp**: User A attempts `create /users/userA/sessions/s1` with client-chosen past `createdAt`.
7. **ID poisoning**: User A attempts `create /users/userA/tasks/<150-char-invalid-id>`.
8. **Value poisoning**: User A attempts `update /users/userA/tasks/t1` setting `title` to a number or >200-char string.
9. **Terminal state bypass**: User A attempts `update /users/userA/testAttempts/a1` after `status == 'completed'`.
10. **Oversized array**: User A attempts `create /users/userA/profile/info` with 50 items in `subjects` (max 10).
11. **Unauthenticated list**: Unauthenticated client attempts `list /users/userA/documents`.
12. **Orphaned message**: User A attempts `create /users/userA/conversations/missingConv/messages/m1` where parent conversation does not exist.
