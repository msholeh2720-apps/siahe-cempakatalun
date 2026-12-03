/**
 * Phase 0 Payload-First Security Rule Verification Spec
 * Documents the 12 adversarial "Dirty Dozen" assertions expected to return PERMISSION_DENIED
 * against firestore.rules when run with @firebase/rules-unit-testing.
 */

export const DIRTY_DOZEN_CASES = [
  {
    id: 1,
    name: 'Unauthenticated attendance write',
    collection: 'attendance/att-test-1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified admin email spoof on settings/institution',
    collection: 'settings/institution',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow ghost field injection on students',
    collection: 'students/stu-ghost',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'User self-escalation to role admin',
    collection: 'users/attacker-uid',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Orphan attendance record referencing non-existent studentId',
    collection: 'attendance/att-orphan',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Attendance createdByUid spoofing',
    collection: 'attendance/att-spoof',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Client-forged createdAt timestamp not matching request.time',
    collection: 'attendance/att-time-forge',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Invalid document ID path poisoning',
    collection: 'students/..invalid..id',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Oversized student name string (> 80 chars)',
    collection: 'students/stu-oversize',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unbounded staffUids array (> 20 items)',
    collection: 'students/stu-array-overflow',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Non-admin update to settings/institution honorPerChild',
    collection: 'settings/institution',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Outsider list query on attendance without staffUids membership',
    collection: 'attendance',
    expected: 'PERMISSION_DENIED',
  },
] as const;
