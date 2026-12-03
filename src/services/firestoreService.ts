import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AttendanceRecord,
  InstitutionSettings,
  Program,
  Student,
  Teacher,
} from '../types';

export const BOOTSTRAP_ADMIN_EMAIL = 'm.shalahudin58@guru.smp.belajar.id';
export const DEFAULT_LOGO_URL = '/assets/aistudio/Logo_Ahe_Cempaka_12776dea.jpg';

const INITIAL_STUDENTS = [
  'Adzril',
  'Aidil',
  'Chia',
  'Ezario',
  'Fathia',
  'Hasbi',
  'Kakang',
  'Nisa',
  'Radea',
  'Syifa',
  'Tania',
  'Verda',
  'Althaf',
  'Alwa',
  'Athaya',
  'Hilya',
  'Rahma',
  'Arsya',
  'Hanna',
  'Hasna',
  'Husna',
  'Nana',
];

const INITIAL_PROGRAMS = [
  { id: 'prog-baca-ahe', name: 'Les Baca AHE', color: '#6D1267' },
  { id: 'prog-hitung-ase', name: 'Les Berhitung ASE', color: '#C42E8A' },
  { id: 'prog-pra-calis', name: 'Les Pra Calis', color: '#447A92' },
  { id: 'prog-pelajaran', name: 'Les Pelajaran', color: '#E87C24' },
];

const PROGRAM_COLORS = [
  '#6D1267',
  '#C42E8A',
  '#447A92',
  '#E87C24',
  '#0F766E',
  '#4F46E5',
];

export const DEFAULT_INSTITUTION: InstitutionSettings = {
  name: 'Ahe Cempaka Talun',
  unitNumber: '10.254',
  ownerName: 'Siti Maryam, A.M.d.',
  whatsapp: '0895373144043',
  address: 'Perumahan Cempaka Village Blok E8, Kecamatan Talun',
  logoUrl: DEFAULT_LOGO_URL,
  honorPerChild: 3000,
  transportPerDay: 5000,
  signatureUrl: '',
  stampUrl: '',
};

export interface StoredTeacherDoc extends Teacher {
  pinSalt: string;
  pinHash: string;
  staffUids: string[];
}

export interface StoredInstitutionDoc extends InstitutionSettings {
  staffUids: string[];
}

export interface StoredSecurityDoc {
  adminPinSalt: string;
  adminPinHash: string;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPinClient(pin: string): Promise<{
  salt: string;
  hash: string;
}> {
  const saltBytes = new Uint8Array(16);
  crypto.getRandomValues(saltBytes);
  const salt = bytesToHex(saltBytes);
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return {
    salt,
    hash: bytesToHex(new Uint8Array(digest)),
  };
}

export async function verifyPinClient(
  pin: string,
  salt: string,
  expectedHash: string
): Promise<boolean> {
  if (!pin || !salt || !expectedHash) return false;
  const data = new TextEncoder().encode(`${salt}:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const actual = bytesToHex(new Uint8Array(digest));
  if (actual.length !== expectedHash.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) {
    diff |= actual.charCodeAt(i) ^ expectedHash.charCodeAt(i);
  }
  return diff === 0;
}

export async function checkIsCloudAdmin(user: User): Promise<boolean> {
  if (!user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchAdminSecurityDoc(): Promise<StoredSecurityDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'security'));
    return snap.exists() ? (snap.data() as StoredSecurityDoc) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'settings/security');
  }
}

export async function resetAdminPinToDefaultCloud(): Promise<StoredSecurityDoc> {
  const adminPin = await hashPinClient('1234');
  try {
    await setDoc(doc(db, 'settings', 'security'), {
      adminPinSalt: adminPin.salt,
      adminPinHash: adminPin.hash,
      updatedAt: serverTimestamp(),
    });
    return {
      adminPinSalt: adminPin.salt,
      adminPinHash: adminPin.hash,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/security');
  }
}

export async function syncUserProfileAndSeedIfNeeded(
  user: User,
  isCloudAdmin: boolean
): Promise<void> {
  const userRef = doc(db, 'users', user.uid);
  const safeEmail = (user.email || `${user.uid}@users.local`).slice(0, 160);
  const safeName = (user.displayName || user.email || 'Pengguna Ahe').slice(
    0,
    120
  );

  try {
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: safeEmail,
        displayName: safeName,
        role: isCloudAdmin ? 'admin' : 'guru',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = userSnap.data();
      const updatePayload: Record<string, unknown> = {
        displayName: safeName,
        email: safeEmail,
        updatedAt: serverTimestamp(),
      };
      if (isCloudAdmin && existingData?.role !== 'admin') {
        updatePayload.role = 'admin';
      }
      await updateDoc(userRef, updatePayload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }

  if (!isCloudAdmin) return;

  // Ensure institution, security, students, programs, and teachers exist independently
  const instRef = doc(db, 'settings', 'institution');
  let instSnap;
  try {
    instSnap = await getDoc(instRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'settings/institution');
  }

  let staffUids: string[] = [user.uid];

  if (!instSnap.exists()) {
    try {
      await setDoc(instRef, {
        ...DEFAULT_INSTITUTION,
        staffUids,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'settings/institution');
    }
  } else {
    const existingStaff = Array.isArray(instSnap.data()?.staffUids)
      ? (instSnap.data()?.staffUids as string[])
      : [];
    staffUids = Array.from(new Set([user.uid, ...existingStaff].filter(Boolean))).slice(
      0,
      20
    );
    if (!existingStaff.includes(user.uid)) {
      try {
        await updateDoc(instRef, {
          staffUids,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'settings/institution');
      }
    }
  }

  // Ensure settings/security exists with default Admin PIN 1234
  const secRef = doc(db, 'settings', 'security');
  try {
    const secSnap = await getDoc(secRef);
    if (!secSnap.exists()) {
      await resetAdminPinToDefaultCloud();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/security');
  }

  // Check programs, teachers, and students independently so partial resets heal cleanly
  try {
    const [studentsSnap, programsSnap, teachersSnap] = await Promise.all([
      getDocs(collection(db, 'students')),
      getDocs(collection(db, 'programs')),
      getDocs(collection(db, 'teachers')),
    ]);

    const batch = writeBatch(db);
    let hasWrites = false;

    if (studentsSnap.empty) {
      hasWrites = true;
      for (let i = 0; i < INITIAL_STUDENTS.length; i++) {
        const id = `stu-${String(i + 1).padStart(3, '0')}`;
        batch.set(doc(db, 'students', id), {
          id,
          name: INITIAL_STUDENTS[i],
          active: true,
          staffUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (programsSnap.empty) {
      hasWrites = true;
      for (const prog of INITIAL_PROGRAMS) {
        batch.set(doc(db, 'programs', prog.id), {
          id: prog.id,
          name: prog.name,
          color: prog.color,
          staffUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (teachersSnap.empty) {
      hasWrites = true;
      const initialTeachers = [
        { id: 'guru-fiena', name: 'Bu Fiena', pin: '1111' },
        { id: 'guru-aisyah', name: 'Bu Aisyah', pin: '2222' },
        { id: 'guru-maryam', name: 'Bu Maryam', pin: '3333' },
      ];
      for (const t of initialTeachers) {
        const hashed = await hashPinClient(t.pin);
        batch.set(doc(db, 'teachers', t.id), {
          id: t.id,
          name: t.name,
          pinSalt: hashed.salt,
          pinHash: hashed.hash,
          staffUids,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    if (hasWrites) {
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'initial-seed');
  }
}

export function subscribeWorkspace(params: {
  user: User;
  isCloudAdmin: boolean;
  onInstitution: (inst: StoredInstitutionDoc | null) => void;
  onSecurity: (sec: StoredSecurityDoc | null) => void;
  onStudents: (students: Student[]) => void;
  onPrograms: (programs: Program[]) => void;
  onTeachers: (teachers: StoredTeacherDoc[]) => void;
  onAttendance: (attendance: AttendanceRecord[]) => void;
  onPermissionDenied?: () => void;
}): () => void {
  const {
    user,
    isCloudAdmin,
    onInstitution,
    onSecurity,
    onStudents,
    onPrograms,
    onTeachers,
    onAttendance,
    onPermissionDenied,
  } = params;

  const unsubs: Array<() => void> = [];

  const handleListenError = (err: unknown, path: string) => {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      !isCloudAdmin &&
      (msg.includes('Missing or insufficient permissions') ||
        msg.includes('permission-denied'))
    ) {
      onPermissionDenied?.();
      return;
    }
    handleFirestoreError(err, OperationType.GET, path);
  };

  unsubs.push(
    onSnapshot(
      doc(db, 'settings', 'institution'),
      (snap) => {
        if (snap.exists()) {
          onInstitution(snap.data() as StoredInstitutionDoc);
        } else {
          onInstitution(null);
        }
      },
      (err) => handleListenError(err, 'settings/institution')
    )
  );

  if (isCloudAdmin) {
    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'security'),
        (snap) => {
          onSecurity(snap.exists() ? (snap.data() as StoredSecurityDoc) : null);
        },
        (err) => handleListenError(err, 'settings/security')
      )
    );
  } else {
    onSecurity(null);
  }

  const studentsRef = isCloudAdmin
    ? collection(db, 'students')
    : query(
        collection(db, 'students'),
        where('staffUids', 'array-contains', user.uid)
      );

  unsubs.push(
    onSnapshot(
      studentsRef,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              name: String(data.name || ''),
              active: Boolean(data.active ?? true),
              createdAt:
                data.createdAt?.toDate?.()?.toISOString?.() ||
                new Date().toISOString(),
            } satisfies Student;
          })
          .sort((a, b) => a.id.localeCompare(b.id));
        onStudents(list);
      },
      (err) => handleListenError(err, 'students')
    )
  );

  const programsRef = isCloudAdmin
    ? collection(db, 'programs')
    : query(
        collection(db, 'programs'),
        where('staffUids', 'array-contains', user.uid)
      );

  unsubs.push(
    onSnapshot(
      programsRef,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              name: String(data.name || ''),
              color: String(data.color || '#6D1267'),
            } satisfies Program;
          })
          .sort((a, b) => a.name.localeCompare(b.name));
        onPrograms(list);
      },
      (err) => handleListenError(err, 'programs')
    )
  );

  const teachersRef = isCloudAdmin
    ? collection(db, 'teachers')
    : query(
        collection(db, 'teachers'),
        where('staffUids', 'array-contains', user.uid)
      );

  unsubs.push(
    onSnapshot(
      teachersRef,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              name: String(data.name || ''),
              hasPin: Boolean(data.pinHash),
              pinSalt: String(data.pinSalt || ''),
              pinHash: String(data.pinHash || ''),
              staffUids: Array.isArray(data.staffUids) ? data.staffUids : [],
            } satisfies StoredTeacherDoc;
          })
          .sort((a, b) => a.name.localeCompare(b.name));
        onTeachers(list);
      },
      (err) => handleListenError(err, 'teachers')
    )
  );

  const attendanceRef = isCloudAdmin
    ? collection(db, 'attendance')
    : query(
        collection(db, 'attendance'),
        where('staffUids', 'array-contains', user.uid)
      );

  unsubs.push(
    onSnapshot(
      attendanceRef,
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const data = d.data();
            return {
              id: String(data.id || d.id),
              date: String(data.date || ''),
              studentId: String(data.studentId || ''),
              studentName: String(data.studentName || ''),
              programId: String(data.programId || ''),
              programName: String(data.programName || ''),
              level: String(data.level || ''),
              poinBacaan: String(data.poinBacaan || ''),
              teacherId: String(data.teacherId || ''),
              teacherName: String(data.teacherName || ''),
              createdByRole:
                data.createdByRole === 'admin' ? 'admin' : 'guru',
              createdAt:
                data.createdAt?.toDate?.()?.toISOString?.() ||
                new Date().toISOString(),
            } satisfies AttendanceRecord;
          })
          .sort((a, b) => {
            if (a.date !== b.date) return b.date.localeCompare(a.date);
            return b.createdAt.localeCompare(a.createdAt);
          });
        onAttendance(list);
      },
      (err) => handleListenError(err, 'attendance')
    )
  );

  return () => {
    for (const u of unsubs) u();
  };
}

// CRUD Operations
export async function createAttendanceCloud(params: {
  date: string;
  student: Student;
  program: Program;
  level: string;
  poinBacaan: string;
  teacher: Teacher;
  createdByUid: string;
  createdByRole: 'admin' | 'guru';
  staffUids: string[];
}): Promise<void> {
  const id = `att-${crypto.randomUUID()}`;
  const cleanStaff = Array.from(
    new Set([params.createdByUid, ...params.staffUids].filter(Boolean))
  ).slice(0, 20);
  try {
    await setDoc(doc(db, 'attendance', id), {
      id,
      date: params.date,
      studentId: params.student.id,
      studentName: params.student.name,
      programId: params.program.id,
      programName: params.program.name,
      level: params.level.trim().slice(0, 60),
      poinBacaan: params.poinBacaan.trim().slice(0, 80),
      teacherId: params.teacher.id,
      teacherName: params.teacher.name,
      createdByUid: params.createdByUid,
      createdByRole: params.createdByRole,
      staffUids: cleanStaff,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `attendance/${id}`);
  }
}

export async function updateAttendanceCloud(params: {
  id: string;
  date: string;
  student: Student;
  program: Program;
  level: string;
  poinBacaan: string;
  teacher: Teacher;
  staffUids: string[];
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'attendance', params.id), {
      date: params.date,
      studentId: params.student.id,
      studentName: params.student.name,
      programId: params.program.id,
      programName: params.program.name,
      level: params.level.trim().slice(0, 60),
      poinBacaan: params.poinBacaan.trim().slice(0, 80),
      teacherId: params.teacher.id,
      teacherName: params.teacher.name,
      staffUids: params.staffUids,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `attendance/${params.id}`);
  }
}

export async function deleteAttendanceCloud(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'attendance', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `attendance/${id}`);
  }
}

export async function deleteMonthAttendanceCloud(
  records: AttendanceRecord[]
): Promise<void> {
  try {
    const batch = writeBatch(db);
    for (const r of records) {
      batch.delete(doc(db, 'attendance', r.id));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'attendance/batch');
  }
}

export async function saveInstitutionCloud(
  inst: InstitutionSettings,
  staffUids: string[]
): Promise<void> {
  try {
    await updateDoc(doc(db, 'settings', 'institution'), {
      name: inst.name.trim().slice(0, 100),
      unitNumber: inst.unitNumber.trim().slice(0, 40),
      ownerName: inst.ownerName.trim().slice(0, 100),
      whatsapp: inst.whatsapp.trim().slice(0, 30),
      address: inst.address.trim().slice(0, 220),
      logoUrl: inst.logoUrl,
      honorPerChild: Math.max(0, Math.round(inst.honorPerChild)),
      transportPerDay: Math.max(0, Math.round(inst.transportPerDay)),
      signatureUrl: inst.signatureUrl,
      stampUrl: inst.stampUrl,
      staffUids,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'settings/institution');
  }
}

export async function updateAdminPinCloud(newPin: string): Promise<void> {
  const hashed = await hashPinClient(newPin);
  try {
    await setDoc(doc(db, 'settings', 'security'), {
      adminPinSalt: hashed.salt,
      adminPinHash: hashed.hash,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/security');
  }
}

export async function addStudentCloud(
  name: string,
  staffUids: string[]
): Promise<void> {
  const id = `stu-${crypto.randomUUID().slice(0, 8)}`;
  try {
    await setDoc(doc(db, 'students', id), {
      id,
      name: name.trim().slice(0, 80),
      active: true,
      staffUids,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `students/${id}`);
  }
}

export async function updateStudentCloud(
  id: string,
  name: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'students', id), {
      name: name.trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `students/${id}`);
  }
}

export async function deleteStudentCloud(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'students', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `students/${id}`);
  }
}

export async function addProgramCloud(
  name: string,
  count: number,
  staffUids: string[]
): Promise<void> {
  const id = `prog-${crypto.randomUUID().slice(0, 8)}`;
  const color = PROGRAM_COLORS[count % PROGRAM_COLORS.length];
  try {
    await setDoc(doc(db, 'programs', id), {
      id,
      name: name.trim().slice(0, 80),
      color,
      staffUids,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `programs/${id}`);
  }
}

export async function updateProgramCloud(
  id: string,
  name: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'programs', id), {
      name: name.trim().slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `programs/${id}`);
  }
}

export async function deleteProgramCloud(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'programs', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `programs/${id}`);
  }
}

export async function addTeacherCloud(
  name: string,
  pin: string,
  staffUids: string[]
): Promise<void> {
  const id = `guru-${crypto.randomUUID().slice(0, 8)}`;
  const hashed = await hashPinClient(pin);
  try {
    await setDoc(doc(db, 'teachers', id), {
      id,
      name: name.trim().slice(0, 80),
      pinSalt: hashed.salt,
      pinHash: hashed.hash,
      staffUids,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `teachers/${id}`);
  }
}

export async function updateTeacherCloud(params: {
  id: string;
  name: string;
  pin?: string;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    name: params.name.trim().slice(0, 80),
    updatedAt: serverTimestamp(),
  };
  if (params.pin) {
    const hashed = await hashPinClient(params.pin);
    payload.pinSalt = hashed.salt;
    payload.pinHash = hashed.hash;
  }
  try {
    await updateDoc(doc(db, 'teachers', params.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `teachers/${params.id}`);
  }
}

export async function deleteTeacherCloud(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'teachers', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `teachers/${id}`);
  }
}

/**
 * Grants or revokes a Google Account UID access across all unit documents (staffUids)
 * so separate teachers using their own Google accounts stay synced in real-time.
 */
export async function updateStaffUidsAcrossUnit(
  nextStaffUids: string[]
): Promise<void> {
  const clean = Array.from(new Set(nextStaffUids.filter(Boolean))).slice(0, 20);
  if (clean.length === 0) return;

  try {
    const [studentsSnap, programsSnap, teachersSnap, attendanceSnap] =
      await Promise.all([
        getDocs(collection(db, 'students')),
        getDocs(collection(db, 'programs')),
        getDocs(collection(db, 'teachers')),
        getDocs(collection(db, 'attendance')),
      ]);

    const docsToUpdate = [
      doc(db, 'settings', 'institution'),
      ...studentsSnap.docs.map((d) => d.ref),
      ...programsSnap.docs.map((d) => d.ref),
      ...teachersSnap.docs.map((d) => d.ref),
      ...attendanceSnap.docs.map((d) => d.ref),
    ];

    // Commit in chunks of 400 (Firestore batch limit is 500)
    for (let i = 0; i < docsToUpdate.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of docsToUpdate.slice(i, i + 400)) {
        batch.update(ref, {
          staffUids: clean,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'staffUids-sync');
  }
}
