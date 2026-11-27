# Security Specification – Motupe360

## 1. Data Invariants
1. **Identity Integrity (`users/{userId}`)**: A user profile document can only be created or updated by the verified Google user matching `{userId}` (`request.auth.uid == userId && request.auth.token.email_verified == true`), and `uid` inside the payload must equal `request.auth.uid`. Users cannot self-assign `role: "admin"` (must be `"visitor"`). PII (`email`) is readable only by the document owner or the verified app admin (`jjunior.mattos23@gmail.com`).
2. **Cloud Progress Integrity (`user_progress/{userId}`)**: Only the owner `{userId}` with verified email can read/write their `savedIds` and `visitedIds` lists. Lists are strictly bounded (`size() <= 30`) and guarded (`size() == 0 || list[0] is string`). No listing is allowed.
3. **Comment Integrity (`comments/{commentId}`)**: Comments contain only public non-PII fields (`placeId`, `placeName`, `authorUid`, `authorName`, `authorPhoto`, `text`, `createdAt`). `authorUid` must strictly equal `request.auth.uid`, `text` must be 3–500 chars, `createdAt` must equal `request.time`, and no shadow fields are allowed. Only the author or verified admin can delete a comment.
4. **Rating Integrity (`ratings/{ratingId}`)**: Deterministic ID `{placeId}_{uid}` ensures max 1 rating per user per place. `stars` must be integer `1..5`, `uid == request.auth.uid`, and `updatedAt == request.time`.
5. **Comment Report Integrity (`comment_reports/{reportId}`)**: Deterministic ID `{commentId}_{uid}` prevents duplicate spam reports. `exists(/comments/{commentId})` is verified on create. Only the verified admin can list/delete reports.
6. **Visit Analytics Integrity (`visits/{visitId}`)**: Visit logs are append-only (`update: false`), cannot be read or listed by non-admins (`get, list, delete: if isAdmin()`), and must match strict field types, size limits, and `createdAt == request.time`.
7. **Community Social Feed Moderation (`community_photos/{photoId}`)**: Only verified Google users can create community photo posts, and new posts MUST enter with `status == 'approved'`, empty `rejectionReason`, `authorUid == request.auth.uid`, `createdAt == request.time`, and `reviewedAt == request.time`. Public readers can only `get` or `list` approved posts (plus owners/admin). Only the verified admin (`jjunior.mattos23@gmail.com`) or the post author can delete a photo post (`allow delete`), enabling immediate post-publish removal of harmful or abusive content.
8. **Community Likes & Comments (`community_likes/{likeId}`, `community_comments/{commentId}`)**: Only verified Google users can like or comment on existing `community_photos/{photoId}` posts (`exists()` enforced on create). Likes use deterministic ID `{photoId}_{uid}` to enforce 1 like per user per photo, with `uid == request.auth.uid`. Comments enforce `authorUid == request.auth.uid`, `text` 2–400 chars, and `createdAt == request.time`. Only the author or verified admin can delete a like or comment.
9. **Business Membership Integrity (`businesses/{businessId}`)**: Only the verified admin can create, update, pause, renew, or delete business listings. Supports 3 membership tiers (`standard`, `featured`, `tourist`) plus bounded optional `promoText`, `passportBenefit`, and `is360` fields. Public users can only read/list `status == 'active'` listings (and client hides expired memberships).
10. **Custom 360° Places Integrity (`custom_places/{placeId}`)**: Only the verified admin (`jjunior.mattos23@gmail.com`) can create, update, pause, or delete custom 360° places/parks. Public visitors can only `get` or `list` `status == 'active'` places. All strings, coordinates, and image payloads are strictly bounded.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Privilege Escalation**: Creating `/users/{uid}` with `role: "admin"`.
2. **Identity Spoofing on User**: Creating `/users/victimUid` while authenticated as `attackerUid`.
3. **PII Leak (Read)**: Non-admin reading `/users/otherUserUid` or listing `/users`.
4. **Email Spoof Admin**: Unverified email token (`email_verified: false`) with `email: "jjunior.mattos23@gmail.com"` attempting to list `/users`, `/visits`, or `/comment_reports`.
5. **Shadow Field Injection on Comment**: Creating `/comments/c1` with extra field `isPinned: true` or `authorEmail: "x@y.com"`.
6. **Comment Impersonation**: Creating `/comments/c1` with `authorUid: "someone_else"`.
7. **Rating Out-of-Range or Spoofed ID**: Creating `/ratings/randomId` with `stars: 99` or mismatched `placeId_uid` document ID.
8. **Unbounded Array Attack**: Updating `/user_progress/{uid}` with `savedIds` containing > 30 entries or non-string element `[123]`.
9. **Orphaned Report**: Creating `/comment_reports/nonexistent_uid` referencing a deleted/non-existent comment.
10. **Report Snooping**: Non-admin attempting `list` on `/comment_reports`.
11. **Community Impersonation / Unauthorized Deletion**: Verified user creating `/community_photos/cp1` with `authorUid: "someone_else"` or a non-admin attempting to delete another user's community photo.
12. **Unauthorized Business Creation**: Non-admin attempting to create or extend `membershipExpiresAtMs` on `/businesses/b1`, or listing `paused` businesses.
