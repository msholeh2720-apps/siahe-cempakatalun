import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  DEFAULT_LOGO_URL,
  authenticateByPin,
  getJakartaDateString,
  hashPin,
  loadDb,
  mutateDb,
  sanitizeTeachers,
} from './server/store.ts';
import type {
  AttendanceRecord,
  AuthUser,
  DailyAttendancePoint,
  DashboardBootstrap,
  HonorDailyRow,
  HonorTeacherSummary,
  ProgramChartItem,
} from './src/types.ts';

dotenv.config();

const PORT = 3000;
const SESSION_SECRET =
  (process.env.SESSION_SECRET || '').trim() ||
  crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

interface SessionTokenPayload {
  user: AuthUser;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

function signToken(user: AuthUser): string {
  const payload: SessionTokenPayload = {
    user,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): AuthUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionTokenPayload;
    if (!parsed.user || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed.user;
  } catch {
    return null;
  }
}

function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const user = verifyToken(token);
  if (!user) {
    res.status(401).json({ error: 'Sesi tidak valid atau belum masuk dengan PIN.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser || req.authUser.role !== 'admin') {
    res.status(403).json({ error: 'Akses ditolak. Hanya Admin yang diizinkan.' });
    return;
  }
  next();
}

function isSafeImageAsset(value: string): boolean {
  if (value === '') return true;
  if (value.startsWith('/assets/')) return true;
  if (/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(value)) {
    return value.length <= 3_500_000;
  }
  return false;
}

function isValidDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidMonthString(value: string): boolean {
  return /^\d{4}-\d{2}$/.test(value);
}

function sanitizeShortText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

// SSE connected clients for real-time cross-device sync
const sseClients = new Set<Response>();

function broadcastSync(eventType = 'sync'): void {
  const payload = `event: ${eventType}\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

async function startServer(): Promise<void> {
  await loadDb();

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // SSE stream for real-time updates across multiple connected teachers
  app.get('/api/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

    sseClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // Public bootstrap for Dashboard (no PII, no PINs, no honor payroll)
  app.get('/api/public/bootstrap', async (req: Request, res: Response) => {
    const db = await loadDb();
    const clientDate =
      typeof req.query.today === 'string' && isValidDateString(req.query.today)
        ? req.query.today
        : getJakartaDateString();
    const currentMonth = clientDate.slice(0, 7);

    const activeStudents = db.students.filter((s) => s.active);
    const todayRecords = db.attendance.filter((a) => a.date === clientDate);
    const monthRecords = db.attendance.filter((a) =>
      a.date.startsWith(currentMonth)
    );

    const uniqueTodayStudents = new Set(todayRecords.map((a) => a.studentId));
    const uniqueMonthStudents = new Set(monthRecords.map((a) => a.studentId));

    const totalSessionsMonth = monthRecords.length;
    const programDistribution: ProgramChartItem[] = db.programs.map((prog) => {
      const progMonthRecords = monthRecords.filter((r) => r.programId === prog.id);
      const uniqueProgStudents = new Set(progMonthRecords.map((r) => r.studentId));
      const pct =
        totalSessionsMonth > 0
          ? Math.round((progMonthRecords.length / totalSessionsMonth) * 100)
          : 0;
      return {
        programId: prog.id,
        programName: prog.name,
        color: prog.color,
        studentCount: uniqueProgStudents.size,
        sessionCount: progMonthRecords.length,
        percentage: pct,
      };
    });

    const shortMonths = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'Mei',
      'Jun',
      'Jul',
      'Agu',
      'Sep',
      'Okt',
      'Nov',
      'Des',
    ];
    const countsByDate = new Map<string, number>();
    for (const rec of db.attendance) {
      countsByDate.set(rec.date, (countsByDate.get(rec.date) || 0) + 1);
    }
    const [tYear, tMonth, tDay] = clientDate.split('-').map(Number);
    const dailyTrend: DailyAttendancePoint[] = [];
    for (let offset = 29; offset >= 0; offset--) {
      const d = new Date(tYear, tMonth - 1, tDay - offset);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const dayNum = d.getDate();
      const dayStr = String(dayNum).padStart(2, '0');
      const iso = `${y}-${m}-${dayStr}`;
      dailyTrend.push({
        date: iso,
        label: `${dayNum} ${shortMonths[d.getMonth()] || ''}`,
        sessions: countsByDate.get(iso) || 0,
        isToday: offset === 0,
      });
    }

    const payload: DashboardBootstrap = {
      institution: {
        name: db.institution.name,
        unitNumber: db.institution.unitNumber,
        ownerName: db.institution.ownerName,
        whatsapp: db.institution.whatsapp,
        address: db.institution.address,
        logoUrl: db.institution.logoUrl,
      },
      programs: db.programs,
      stats: {
        totalStudents: activeStudents.length,
        todayPresentCount: uniqueTodayStudents.size,
        activeStudentsThisMonth: uniqueMonthStudents.size,
        sessionsThisMonth: totalSessionsMonth,
        currentMonth,
        todayDate: clientDate,
      },
      programDistribution,
      dailyTrend,
    };

    res.json(payload);
  });

  // Auth: Login with PIN
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!pin || pin.length < 4 || pin.length > 12) {
      res.status(400).json({ error: 'PIN harus terdiri dari 4–12 karakter.' });
      return;
    }

    const db = await loadDb();
    const user = authenticateByPin(db, pin);
    if (!user) {
      res.status(401).json({ error: 'PIN tidak dikenali. Silakan periksa kembali.' });
      return;
    }

    const token = signToken(user);
    res.json({ token, user });
  });

  // Auth: Check current session
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.authUser });
  });

  // Workspace data (Guru & Admin)
  app.get(
    '/api/workspace',
    requireAuth,
    async (_req: AuthenticatedRequest, res: Response) => {
      const db = await loadDb();
      res.json({
        students: db.students,
        programs: db.programs,
        teachers: sanitizeTeachers(db.teachers),
        attendance: [...db.attendance].sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date);
          return b.createdAt.localeCompare(a.createdAt);
        }),
      });
    }
  );

  // Create attendance record (Guru & Admin)
  app.post(
    '/api/attendance',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const user = req.authUser!;
      const date = sanitizeShortText(req.body?.date, 10);
      const studentId = sanitizeShortText(req.body?.studentId, 64);
      const programId = sanitizeShortText(req.body?.programId, 64);
      const level = sanitizeShortText(req.body?.level, 60);
      const poinBacaan = sanitizeShortText(req.body?.poinBacaan, 80);
      const requestedTeacherId = sanitizeShortText(req.body?.teacherId, 64);

      if (!isValidDateString(date)) {
        res.status(400).json({ error: 'Format tanggal tidak valid (YYYY-MM-DD).' });
        return;
      }
      if (!studentId || !programId || !level || !poinBacaan) {
        res.status(400).json({
          error: 'Siswa, Program Les, Level, dan Poin Bacaan wajib diisi.',
        });
        return;
      }

      // Enforce teacher lock when logged in as Guru Pendamping
      const effectiveTeacherId =
        user.role === 'guru' ? user.teacherId || '' : requestedTeacherId;

      if (!effectiveTeacherId) {
        res.status(400).json({ error: 'Guru Pendamping wajib dipilih.' });
        return;
      }

      try {
        const record = await mutateDb((draft) => {
          const student = draft.students.find((s) => s.id === studentId);
          const program = draft.programs.find((p) => p.id === programId);
          const teacher = draft.teachers.find((t) => t.id === effectiveTeacherId);

          if (!student) throw new Error('Siswa tidak ditemukan.');
          if (!program) throw new Error('Program les tidak ditemukan.');
          if (!teacher) throw new Error('Guru pendamping tidak ditemukan.');

          const created: AttendanceRecord = {
            id: `att-${crypto.randomUUID()}`,
            date,
            studentId: student.id,
            studentName: student.name,
            programId: program.id,
            programName: program.name,
            level,
            poinBacaan,
            teacherId: teacher.id,
            teacherName: teacher.name,
            createdByRole: user.role,
            createdAt: new Date().toISOString(),
          };
          draft.attendance.push(created);
          return created;
        });

        broadcastSync();
        res.status(201).json({ record });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal menyimpan presensi.';
        res.status(400).json({ error: msg });
      }
    }
  );

  // Update attendance (Admin only)
  app.put(
    '/api/attendance/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const id = sanitizeShortText(req.params.id, 80);
      const date = sanitizeShortText(req.body?.date, 10);
      const studentId = sanitizeShortText(req.body?.studentId, 64);
      const programId = sanitizeShortText(req.body?.programId, 64);
      const level = sanitizeShortText(req.body?.level, 60);
      const poinBacaan = sanitizeShortText(req.body?.poinBacaan, 80);
      const teacherId = sanitizeShortText(req.body?.teacherId, 64);

      if (!isValidDateString(date) || !studentId || !programId || !level || !poinBacaan || !teacherId) {
        res.status(400).json({ error: 'Semua kolom presensi harus diisi dengan benar.' });
        return;
      }

      try {
        const updated = await mutateDb((draft) => {
          const idx = draft.attendance.findIndex((a) => a.id === id);
          if (idx === -1) throw new Error('Data presensi tidak ditemukan.');
          const student = draft.students.find((s) => s.id === studentId);
          const program = draft.programs.find((p) => p.id === programId);
          const teacher = draft.teachers.find((t) => t.id === teacherId);
          if (!student || !program || !teacher) {
            throw new Error('Referensi siswa, program, atau guru tidak valid.');
          }

          draft.attendance[idx] = {
            ...draft.attendance[idx],
            date,
            studentId: student.id,
            studentName: student.name,
            programId: program.id,
            programName: program.name,
            level,
            poinBacaan,
            teacherId: teacher.id,
            teacherName: teacher.name,
          };
          return draft.attendance[idx];
        });

        broadcastSync();
        res.json({ record: updated });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal memperbarui presensi.',
        });
      }
    }
  );

  // Delete single attendance record (Admin anytime, Guru only for own records today)
  app.delete(
    '/api/attendance/:id',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const id = sanitizeShortText(req.params.id, 80);
      const user = req.authUser!;
      const today = getJakartaDateString();

      try {
        await mutateDb((draft) => {
          const idx = draft.attendance.findIndex((a) => a.id === id);
          if (idx === -1) throw new Error('Data presensi tidak ditemukan.');
          const record = draft.attendance[idx];
          if (user.role === 'guru') {
            if (record.teacherId !== user.teacherId || record.date !== today) {
              throw new Error(
                'Guru hanya dapat menghapus presensi miliknya sendiri pada hari ini.'
              );
            }
          }
          draft.attendance.splice(idx, 1);
        });

        broadcastSync();
        res.json({ ok: true });
      } catch (err) {
        res.status(403).json({
          error: err instanceof Error ? err.message : 'Gagal menghapus presensi.',
        });
      }
    }
  );

  // Delete all attendance for a month (Admin only)
  app.delete(
    '/api/attendance/month/:yearMonth',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const yearMonth = sanitizeShortText(req.params.yearMonth, 7);
      if (!isValidMonthString(yearMonth)) {
        res.status(400).json({ error: 'Format bulan tidak valid (YYYY-MM).' });
        return;
      }

      const deletedCount = await mutateDb((draft) => {
        const before = draft.attendance.length;
        draft.attendance = draft.attendance.filter(
          (a) => !a.date.startsWith(yearMonth)
        );
        return before - draft.attendance.length;
      });

      broadcastSync();
      res.json({ ok: true, deletedCount });
    }
  );

  // Admin: Honor Guru calculation
  app.get(
    '/api/admin/honor',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const monthParam =
        typeof req.query.month === 'string' && isValidMonthString(req.query.month)
          ? req.query.month
          : getJakartaDateString().slice(0, 7);

      const db = await loadDb();
      const { honorPerChild, transportPerDay } = db.institution;
      const monthRecords = db.attendance.filter((a) => a.date.startsWith(monthParam));

      const teacherSummaries: HonorTeacherSummary[] = db.teachers.map((teacher) => {
        const records = monthRecords.filter((r) => r.teacherId === teacher.id);
        const byDate = new Map<string, AttendanceRecord[]>();
        for (const rec of records) {
          const list = byDate.get(rec.date) || [];
          list.push(rec);
          byDate.set(rec.date, list);
        }

        const dailyRows: HonorDailyRow[] = Array.from(byDate.entries())
          .sort(([dA], [dB]) => dA.localeCompare(dB))
          .map(([date, list]) => {
            const studentCount = list.length;
            const teachingPay = studentCount * honorPerChild;
            const transportPay = studentCount > 0 ? transportPerDay : 0;
            return {
              date,
              studentCount,
              studentNames: list.map((l) => l.studentName),
              teachingPay,
              transportPay,
              totalPay: teachingPay + transportPay,
            };
          });

        const totalSessions = dailyRows.reduce((s, r) => s + r.studentCount, 0);
        const totalDays = dailyRows.length;
        const totalTeachingPay = dailyRows.reduce((s, r) => s + r.teachingPay, 0);
        const totalTransportPay = dailyRows.reduce((s, r) => s + r.transportPay, 0);

        return {
          teacherId: teacher.id,
          teacherName: teacher.name,
          totalSessions,
          totalDays,
          totalTeachingPay,
          totalTransportPay,
          grandTotal: totalTeachingPay + totalTransportPay,
          dailyRows,
        };
      });

      res.json({
        month: monthParam,
        honorPerChild,
        transportPerDay,
        institution: db.institution,
        teachers: teacherSummaries,
      });
    }
  );

  // Admin: Get full settings
  app.get(
    '/api/admin/settings',
    requireAuth,
    requireAdmin,
    async (_req: AuthenticatedRequest, res: Response) => {
      const db = await loadDb();
      res.json({
        institution: db.institution,
        students: db.students,
        programs: db.programs,
        teachers: sanitizeTeachers(db.teachers),
        envAdminPinActive: Boolean((process.env.ADMIN_PIN || '').trim()),
      });
    }
  );

  // Admin: Update institution & honor/assets settings
  app.put(
    '/api/admin/settings',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body || {};
      const name = sanitizeShortText(body.name, 100);
      const unitNumber = sanitizeShortText(body.unitNumber, 40);
      const ownerName = sanitizeShortText(body.ownerName, 100);
      const whatsapp = sanitizeShortText(body.whatsapp, 30);
      const address = sanitizeShortText(body.address, 220);

      const honorPerChild = Number(body.honorPerChild);
      const transportPerDay = Number(body.transportPerDay);

      if (!name || !unitNumber || !ownerName) {
        res.status(400).json({
          error: 'Nama Lembaga, Nomor Unit, dan Nama Pemilik wajib diisi.',
        });
        return;
      }
      if (
        !Number.isFinite(honorPerChild) ||
        honorPerChild < 0 ||
        honorPerChild > 10_000_000 ||
        !Number.isFinite(transportPerDay) ||
        transportPerDay < 0 ||
        transportPerDay > 10_000_000
      ) {
        res.status(400).json({ error: 'Nominal honor/transport tidak valid.' });
        return;
      }

      const logoUrl = typeof body.logoUrl === 'string' ? body.logoUrl.trim() : undefined;
      const signatureUrl =
        typeof body.signatureUrl === 'string' ? body.signatureUrl.trim() : undefined;
      const stampUrl =
        typeof body.stampUrl === 'string' ? body.stampUrl.trim() : undefined;

      if (
        (logoUrl !== undefined && !isSafeImageAsset(logoUrl)) ||
        (signatureUrl !== undefined && !isSafeImageAsset(signatureUrl)) ||
        (stampUrl !== undefined && !isSafeImageAsset(stampUrl))
      ) {
        res.status(400).json({
          error: 'Format gambar logo/tanda tangan/cap tidak valid atau terlalu besar.',
        });
        return;
      }

      const updated = await mutateDb((draft) => {
        draft.institution = {
          name,
          unitNumber,
          ownerName,
          whatsapp,
          address,
          honorPerChild: Math.round(honorPerChild),
          transportPerDay: Math.round(transportPerDay),
          logoUrl: logoUrl !== undefined ? logoUrl : draft.institution.logoUrl,
          signatureUrl:
            signatureUrl !== undefined
              ? signatureUrl
              : draft.institution.signatureUrl,
          stampUrl: stampUrl !== undefined ? stampUrl : draft.institution.stampUrl,
        };
        return draft.institution;
      });

      broadcastSync();
      res.json({ institution: updated });
    }
  );

  // Admin: Reset logo to default Ahe logo
  app.post(
    '/api/admin/settings/reset-logo',
    requireAuth,
    requireAdmin,
    async (_req: AuthenticatedRequest, res: Response) => {
      const updated = await mutateDb((draft) => {
        draft.institution.logoUrl = DEFAULT_LOGO_URL;
        return draft.institution;
      });
      broadcastSync();
      res.json({ institution: updated });
    }
  );

  // Admin: Update Admin PIN
  app.put(
    '/api/admin/pin',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      if ((process.env.ADMIN_PIN || '').trim()) {
        res.status(400).json({
          error: 'PIN Admin dikelola melalui environment variable ADMIN_PIN.',
        });
        return;
      }
      const newPin = sanitizeShortText(req.body?.pin, 12);
      if (!/^\d{4,12}$/.test(newPin)) {
        res.status(400).json({ error: 'PIN harus berupa 4–12 digit angka.' });
        return;
      }

      await mutateDb((draft) => {
        const collision = draft.teachers.some((t) =>
          authenticateByPin({ ...draft, adminPinHash: '' }, newPin) !== null
        );
        if (collision) {
          throw new Error('PIN ini sudah digunakan oleh Guru Pendamping.');
        }
        draft.adminPinHash = hashPin(newPin);
      }).catch((err: Error) => {
        res.status(400).json({ error: err.message });
        return null;
      });

      if (!res.headersSent) {
        res.json({ ok: true });
      }
    }
  );

  // Admin: Students CRUD
  app.post(
    '/api/admin/students',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const name = sanitizeShortText(req.body?.name, 80);
      if (!name) {
        res.status(400).json({ error: 'Nama siswa tidak boleh kosong.' });
        return;
      }

      try {
        const student = await mutateDb((draft) => {
          if (
            draft.students.some(
              (s) => s.name.toLowerCase() === name.toLowerCase()
            )
          ) {
            throw new Error('Siswa dengan nama tersebut sudah terdaftar.');
          }
          const created = {
            id: `stu-${crypto.randomUUID().slice(0, 8)}`,
            name,
            active: true,
            createdAt: new Date().toISOString(),
          };
          draft.students.push(created);
          return created;
        });
        broadcastSync();
        res.status(201).json({ student });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal menambah siswa.',
        });
      }
    }
  );

  app.put(
    '/api/admin/students/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const id = sanitizeShortText(req.params.id, 64);
      const name = sanitizeShortText(req.body?.name, 80);
      if (!name) {
        res.status(400).json({ error: 'Nama siswa tidak boleh kosong.' });
        return;
      }

      try {
        const student = await mutateDb((draft) => {
          const item = draft.students.find((s) => s.id === id);
          if (!item) throw new Error('Siswa tidak ditemukan.');
          item.name = name;
          for (const att of draft.attendance) {
            if (att.studentId === id) {
              att.studentName = name;
            }
          }
          return item;
        });
        broadcastSync();
        res.json({ student });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal mengubah siswa.',
        });
      }
    }
  );

  app.delete(
    '/api/admin/students/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const id = sanitizeShortText(req.params.id, 64);
      try {
        await mutateDb((draft) => {
          const idx = draft.students.findIndex((s) => s.id === id);
          if (idx === -1) throw new Error('Siswa tidak ditemukan.');
          draft.students.splice(idx, 1);
        });
        broadcastSync();
        res.json({ ok: true });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal menghapus siswa.',
        });
      }
    }
  );

  // Admin: Programs CRUD
  const PROGRAM_COLORS = ['#6D1267', '#C42E8A', '#447A92', '#E87C24', '#0F766E', '#4F46E5'];

  app.post(
    '/api/admin/programs',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const name = sanitizeShortText(req.body?.name, 80);
      if (!name) {
        res.status(400).json({ error: 'Nama program les tidak boleh kosong.' });
        return;
      }
      try {
        const program = await mutateDb((draft) => {
          if (
            draft.programs.some(
              (p) => p.name.toLowerCase() === name.toLowerCase()
            )
          ) {
            throw new Error('Program les sudah ada.');
          }
          const created = {
            id: `prog-${crypto.randomUUID().slice(0, 8)}`,
            name,
            color: PROGRAM_COLORS[draft.programs.length % PROGRAM_COLORS.length],
          };
          draft.programs.push(created);
          return created;
        });
        broadcastSync();
        res.status(201).json({ program });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal menambah program.',
        });
      }
    }
  );

  app.put(
    '/api/admin/programs/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const id = sanitizeShortText(req.params.id, 64);
      const name = sanitizeShortText(req.body?.name, 80);
      if (!name) {
        res.status(400).json({ error: 'Nama program les tidak boleh kosong.' });
        return;
      }
      try {
        const program = await mutateDb((draft) => {
          const item = draft.programs.find((p) => p.id === id);
          if (!item) throw new Error('Program les tidak ditemukan.');
          item.name = name;
          for (const att of draft.attendance) {
            if (att.programId === id) {
              att.programName = name;
            }
          }
          return item;
        });
        broadcastSync();
        res.json({ program });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal mengubah program.',
        });
      }
    }
  );

  app.delete(
    '/api/admin/programs/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const id = sanitizeShortText(req.params.id, 64);
      try {
        await mutateDb((draft) => {
          if (draft.programs.length <= 1) {
            throw new Error('Minimal harus ada 1 program les aktif.');
          }
          const idx = draft.programs.findIndex((p) => p.id === id);
          if (idx === -1) throw new Error('Program les tidak ditemukan.');
          draft.programs.splice(idx, 1);
        });
        broadcastSync();
        res.json({ ok: true });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal menghapus program.',
        });
      }
    }
  );

  // Admin: Teachers CRUD + PIN management
  app.post(
    '/api/admin/teachers',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const name = sanitizeShortText(req.body?.name, 80);
      const pin = sanitizeShortText(req.body?.pin, 12);
      if (!name) {
        res.status(400).json({ error: 'Nama guru pendamping wajib diisi.' });
        return;
      }
      if (!/^\d{4,12}$/.test(pin)) {
        res.status(400).json({ error: 'PIN guru harus berupa 4–12 digit angka.' });
        return;
      }

      try {
        const teacher = await mutateDb((draft) => {
          if (authenticateByPin(draft, pin) !== null) {
            throw new Error('PIN tersebut sudah digunakan oleh pengguna lain.');
          }
          const created = {
            id: `guru-${crypto.randomUUID().slice(0, 8)}`,
            name,
            pinHash: hashPin(pin),
          };
          draft.teachers.push(created);
          return { id: created.id, name: created.name, hasPin: true };
        });
        broadcastSync();
        res.status(201).json({ teacher });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal menambah guru.',
        });
      }
    }
  );

  app.put(
    '/api/admin/teachers/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const id = sanitizeShortText(req.params.id, 64);
      const name = sanitizeShortText(req.body?.name, 80);
      const pin = sanitizeShortText(req.body?.pin, 12);

      if (!name) {
        res.status(400).json({ error: 'Nama guru pendamping wajib diisi.' });
        return;
      }
      if (pin && !/^\d{4,12}$/.test(pin)) {
        res.status(400).json({ error: 'PIN baru harus berupa 4–12 digit angka.' });
        return;
      }

      try {
        const teacher = await mutateDb((draft) => {
          const item = draft.teachers.find((t) => t.id === id);
          if (!item) throw new Error('Guru pendamping tidak ditemukan.');

          if (pin) {
            const match = authenticateByPin(draft, pin);
            if (match && match.teacherId !== id) {
              throw new Error('PIN tersebut sudah digunakan oleh pengguna lain.');
            }
            item.pinHash = hashPin(pin);
          }

          item.name = name;
          for (const att of draft.attendance) {
            if (att.teacherId === id) {
              att.teacherName = name;
            }
          }
          return { id: item.id, name: item.name, hasPin: true };
        });
        broadcastSync();
        res.json({ teacher });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal memperbarui guru.',
        });
      }
    }
  );

  app.delete(
    '/api/admin/teachers/:id',
    requireAuth,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      const id = sanitizeShortText(req.params.id, 64);
      try {
        await mutateDb((draft) => {
          if (draft.teachers.length <= 1) {
            throw new Error('Minimal harus ada 1 guru pendamping aktif.');
          }
          const idx = draft.teachers.findIndex((t) => t.id === id);
          if (idx === -1) throw new Error('Guru pendamping tidak ditemukan.');
          draft.teachers.splice(idx, 1);
        });
        broadcastSync();
        res.json({ ok: true });
      } catch (err) {
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Gagal menghapus guru.',
        });
      }
    }
  );

  // Vite middleware in dev / static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ahe Cempaka Talun server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
