# NIMS Exam Portal — Firestore Security Specification

## 1. Data Invariants
1. **Authenticated Access Only**: Unauthenticated requests cannot read or write any collection.
2. **Owner-Bound Student Profiles**: A student profile at `/student_profiles/{profileId}` can only be read, created, or updated by the user whose `request.auth.uid == profileId` and `request.resource.data.uid == request.auth.uid`.
3. **Immutable Result Submissions**: Exam results at `/results/{resultId}` must carry `studentUid == request.auth.uid` on creation, cannot be modified or deleted by students after submission, and can only be listed by the submitting student (`resource.data.studentUid == request.auth.uid`) or verified Admins.
4. **Admin-Controlled Exam Rooms & Question Bank**: Creating, updating, or deleting `/testRooms` and `/questions` requires `isAdmin()`. Every string and array field is bounded in size, and `options` is capped to 4 items.
5. **Admin Hierarchy Protection**: `/nims_config/power_admin`, `/faculty_admins`, and `/admins` are restricted exclusively to `isPowerAdmin()`. Secrets are stored as SHA-256 hashes, never plaintext.

## 2. Adversarial Payloads Blocked
1. Unauthenticated read of `/results/{id}`.
2. Student reading another student's `/student_profiles/{otherUid}`.
3. Student listing `/results` without filtering by `studentUid == request.auth.uid`.
4. Student forging `studentUid` of another user during result creation.
5. Student updating an existing `/results/{id}` to change `passed: true` or `percentage: 100`.
6. Non-admin creating or deleting a `/testRooms/{id}` or `/questions/{id}`.
7. Shadow field injection (`isAdmin: true`) on `/student_profiles/{uid}`.
8. Oversized string (>1KB) in document ID path parameter.
9. Oversized `options` array (>4 items) in `/questions/{id}`.
10. Non-admin writing to `/admins/{uid}` to escalate privileges.
11. Spoofed unverified email token (`email_verified: false`) attempting Power Admin access.
12. Deleting `/nims_config/power_admin` by a non-power admin.
