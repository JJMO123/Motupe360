# Security Specification – Motupe360

## 1. Data Invariants
1. **Identity Integrity (`users/{userId}`)**: A user profile document can only be created or updated by the verified Google user matching `{userId}` (`request.auth.uid == userId && request.auth.token.email_verified == true`), and `uid` inside the payload must equal `request.auth.uid`. Users cannot self-assign `role: "admin"` (must be `"visitor"`). PII (`email`) is readable only by the document owner or the verified app admin (`jjunior.mattos23@gmail.com`).
2. **Comment Integrity (`comments/{commentId}`)**: Comments must contain only public non-PII fields (`placeId`, `placeName`, `authorUid`, `authorName`, `authorPhoto`, `text`, `createdAt`). `authorUid` must strictly equal `request.auth.uid`, `text` must be 3–500 chars, `createdAt` must equal `request.time`, and no shadow fields are allowed. Only the author or verified admin can delete a comment.
3. **Visit Analytics Integrity (`visits/{visitId}`)**: Visit logs are append-only (`update: false`), cannot be read or listed by non-admins (`get, list, delete: if isAdmin()`), and must match strict field types, size limits, and `createdAt == request.time`. If unauthenticated, `uid` must be `""`; if authenticated, `uid` must match `request.auth.uid`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Privilege Escalation**: Creating `/users/{uid}` with `role: "admin"`.
2. **Identity Spoofing on User**: Creating `/users/victimUid` while authenticated as `attackerUid`.
3. **PII Leak (Read)**: Non-admin reading `/users/otherUserUid` or listing `/users`.
4. **Email Spoof Admin**: Unverified email token (`email_verified: false`) with `email: "jjunior.mattos23@gmail.com"` attempting to list `/users` or `/visits`.
5. **Shadow Field Injection on Comment**: Creating `/comments/c1` with extra field `isPinned: true` or `authorEmail: "x@y.com"`.
6. **Comment Impersonation**: Creating `/comments/c1` with `authorUid: "someone_else"`.
7. **Timestamp Forgery on Comment**: Creating `/comments/c1` with a backdated client `createdAt`.
8. **Oversized Comment (DoW)**: Creating `/comments/c1` with `text` > 500 characters.
9. **Unauthorized Comment Deletion**: Non-author non-admin deleting `/comments/c1`.
10. **ID Poisoning**: Creating `/comments/` with an invalid or >128 char document ID containing special characters (`../`).
11. **Visit Log Snooping**: Regular signed-in user attempting `get` or `list` on `/visits`.
12. **Visit Log Tampering**: Any user attempting `update` on `/visits/{visitId}` or creating a visit with spoofed `uid` while unauthenticated.
