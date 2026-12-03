# Security Specification — Ahe Cempaka Talun Firestore

## 1. Data Invariants
1. **Verified Identity**: All reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
2. **Zero Blanket Reads**: No collection allows `isSignedIn()` blanket reads. Queries (`list`) validate `resource.data.staffUids` or bootstrap admin email directly without `get()`/`exists()` inside `allow list`.
3. **Referential Integrity on Attendance**: An `attendance` record cannot be created unless `studentId`, `programId`, and `teacherId` exist in `/students`, `/programs`, and `/teachers`.
4. **Immutable Audit & Temporal Integrity**: `createdAt` and `createdByUid` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. **Strict Key & Size Boundaries**: Every document enforces exact `keys().hasAll(...)` and `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, and `.size()` limits on all strings and bounded arrays (`staffUids.size() <= 20`).
6. **Admin Privilege Isolation**: Only the bootstrapped admin (`m.shalahudin58@guru.smp.belajar.id`) or UIDs in `/admins/{uid}` may read/write `/settings/security`, modify `/settings/institution`, manage `/students`, `/programs`, `/teachers`, or `/admins`, and edit/bulk-clear `/attendance`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Creating `/attendance/att-1` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Creating `/settings/institution` with `email == 'm.shalahudin58@guru.smp.belajar.id'` and `email_verified == false` -> `PERMISSION_DENIED`.
3. **Ghost / Shadow Field Injection**: Creating `/students/stu-99` with an extra field `isAdmin: true` -> `PERMISSION_DENIED`.
4. **Privilege Self-Escalation**: Creating `/users/{uid}` with `role: 'admin'` by non-admin -> `PERMISSION_DENIED`.
5. **Orphan Attendance Reference**: Creating `/attendance/att-2` with non-existent `studentId: 'stu-missing'` -> `PERMISSION_DENIED`.
6. **Identity Spoofing on Attendance**: Non-admin creating `/attendance/att-3` with `createdByUid: 'other-uid'` -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: Creating `/attendance/att-4` with client-backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Writing `/students/<200-char-invalid-id>` or special characters `../admin` -> `PERMISSION_DENIED`.
9. **Oversized String DoW**: Writing `/students/stu-5` with `name` > 80 characters -> `PERMISSION_DENIED`.
10. **Unbounded Array Attack**: Writing `/students/stu-6` with `staffUids.size() == 25` (> 20) -> `PERMISSION_DENIED`.
11. **Non-Admin Settings Tampering**: Non-admin updating `/settings/institution` `honorPerChild` -> `PERMISSION_DENIED`.
12. **Blanket List Query by Outsider**: Non-staff signed-in user listing `/attendance` where their `uid` is not in `staffUids` -> `PERMISSION_DENIED`.
