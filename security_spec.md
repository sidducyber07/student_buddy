# PrepCard Firestore Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` belongs strictly to `userId` (`ownerId == userId` and `request.auth.uid == userId`).
2. User PII (`email`, `displayName`, `photoUrl`) is restricted strictly to `isOwner(userId)` or `isAdmin()`. No blanket `isSignedIn()` reads exist.
3. Users cannot self-assign `role: "admin"` during profile creation or update their own `role`.
4. All document IDs must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
5. Every string field enforces `.size() <= MAX` and every array enforces `.size() <= MAX`.
6. Once an `ExamAttempt` reaches terminal status `evaluated`, non-admin updates are blocked.
7. Timestamps (`createdAt`, `updatedAt`) require server time (`request.time`).
8. Subcollections under `/users/{userId}` enforce the parent owner invariant and every `allow list` validates `resource.data.ownerId == request.auth.uid`.
9. Every `allow update` validates incoming data via `isValid[Entity](incoming())` and uses `affectedKeys().hasOnly(...)` per action.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/users/alice` -> DENIED (Master Auth Gate).
2. Bob reading Alice's profile `/users/alice` -> DENIED (PII Isolation).
3. Alice creating `/users/alice` with `role: "admin"` -> DENIED (Self-Assigned Role Prevention).
4. Alice updating `/users/alice` to inject shadow field `isVerified: true` -> DENIED (Strict Schema & `hasOnly`).
5. Alice creating `/users/alice/subjects/sub1` with `ownerId: "bob"` -> DENIED (Identity Integrity).
6. Alice creating `/users/alice/subjects/<150-char-id>` -> DENIED (ID Poisoning Guard).
7. Alice creating `/users/alice/questions/q1` with 10,000-character `text` -> DENIED (Size Enforcement).
8. Alice creating `/users/alice/chapters/c1` with 100 items in `topics` -> DENIED (Array Bounding `<= 40`).
9. Alice updating an `evaluated` attempt's `obtainedMarks` -> DENIED (Terminal State Lock).
10. Alice creating a question with spoofed past `createdAt` timestamp -> DENIED (Temporal Integrity).
11. Unverified email user matching admin email trying to read `/users/alice` -> DENIED (Email Verification Gate).
12. Bob querying `list` on `/users/alice/questions` -> DENIED (Secure List Query Enforcement).
