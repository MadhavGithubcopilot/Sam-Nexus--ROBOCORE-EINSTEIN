# SAM NEXUS Security Specification

## 1. Data Invariants
1. Every document in `/users/{userId}` and its subcollections must carry `ownerId == request.auth.uid` and `userId == request.auth.uid`.
2. Users must be authenticated with a verified email (`request.auth.token.email_verified == true`).
3. No unauthenticated read or write is permitted on any path (`match /{document=**} { allow read, write: if false; }`).
4. Subcollection documents (`messages`, `files`) require their parent document (`conversation`, `project`) to exist and be owned by `request.auth.uid` (Master Gate).
5. All `createdAt` and `updatedAt` timestamps must equal `request.time` at write time; `createdAt` and `ownerId` are immutable on update.
6. Every string field has strict `.size()` bounds; every array has `.size() <= MAX` bounds and element type checks; unknown shadow fields are blocked via `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.
7. Completed or failed orchestration runs cannot transition back to `running` or be overwritten after reaching a terminal state.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Read/Write Spoof**: Authenticated user B tries to create `/users/userA/memories/m1` with `ownerId: "userB"`.
2. **Owner Field Spoofing**: User A tries to create `/users/userA/agents/a1` with `ownerId: "userB"`.
3. **Unverified Email Bypass**: User A with `email_verified: false` tries to write `/users/userA`.
4. **Shadow Field Injection on Create**: User A includes extra field `isAdmin: true` in `/users/userA`.
5. **Shadow Field Injection on Update**: User A updates `/users/userA` with `affectedKeys` including `createdAt` or `planTier`.
6. **Oversized ID Poisoning**: User A tries to create a doc with a 200-character ID or invalid characters `../admin`.
7. **Timestamp Forgery**: User A creates a memory with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
8. **Immutable Field Mutation**: User A updates `ownerId` or `createdAt` on an existing `SpecialistAgent`.
9. **Orphaned Subcollection Message**: User A creates `/users/userA/conversations/nonexistent/messages/m1`.
10. **Unbounded Array / Type Poisoning**: User A creates a `SpecialistAgent` with 25 capabilities or `capabilities: [123]`.
11. **Terminal State Mutation**: User A attempts to update an `OrchestrationRun` whose existing status is `completed`.
12. **Blanket Query Scraping**: User B runs a collection `list` query on `/users/userA/conversations` without matching `ownerId`.
