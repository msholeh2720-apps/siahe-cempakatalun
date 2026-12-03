import {
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  KeyRound,
  Lock,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  AttendanceRecord,
  AuthUser,
  Program,
  Student,
  Teacher,
} from '../types';
import { formatIndonesianDate, getTodayIsoDate } from '../utils/format';

interface AbsensiViewProps {
  authUser: AuthUser | null;
  students: Student[];
  programs: Program[];
  teachers: Teacher[];
  attendance: AttendanceRecord[];
  onOpenLogin: () => void;
  onSubmitAttendance: (payload: {
    date: string;
    studentId: string;
    programId: string;
    level: string;
    poinBacaan: string;
    teacherId: string;
  }) => Promise<string | null>;
  onDeleteAttendance: (id: string) => Promise<void>;
}

export function AbsensiView({
  authUser,
  students,
  programs,
  teachers,
  attendance,
  onOpenLogin,
  onSubmitAttendance,
  onDeleteAttendance,
}: AbsensiViewProps) {
  const [date, setDate] = useState<string>(getTodayIsoDate());
  const [studentId, setStudentId] = useState<string>('');
  const [programId, setProgramId] = useState<string>('');
  const [level, setLevel] = useState<string>('');
  const [poinBacaan, setPoinBacaan] = useState<string>('');
  const [teacherId, setTeacherId] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const isTeacherLocked = authUser?.role === 'guru' && Boolean(authUser.teacherId);

  // Sync default selections
  useEffect(() => {
    if (!programId && programs.length > 0) {
      setProgramId(programs[0].id);
    }
  }, [programs, programId]);

  useEffect(() => {
    if (isTeacherLocked && authUser?.teacherId) {
      setTeacherId(authUser.teacherId);
    } else if (!teacherId && teachers.length > 0) {
      setTeacherId(teachers[0].id);
    }
  }, [isTeacherLocked, authUser, teachers, teacherId]);

  // Last recorded progress for selected student
  const lastStudentProgress = useMemo(() => {
    if (!studentId) return null;
    return attendance.find((a) => a.studentId === studentId) || null;
  }, [studentId, attendance]);

  // Records for selected date
  const selectedDateRecords = useMemo(() => {
    return attendance.filter((a) => a.date === date);
  }, [attendance, date]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!authUser) {
      onOpenLogin();
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    const effectiveTeacherId = isTeacherLocked
      ? authUser.teacherId || ''
      : teacherId;

    const err = await onSubmitAttendance({
      date,
      studentId,
      programId,
      level,
      poinBacaan,
      teacherId: effectiveTeacherId,
    });

    setSubmitting(false);
    if (err) {
      setFeedback({ type: 'error', message: err });
    } else {
      const stuName =
        students.find((s) => s.id === studentId)?.name || 'Siswa';
      setFeedback({
        type: 'success',
        message: `Presensi ${stuName} berhasil dicatat untuk ${formatIndonesianDate(date)}.`,
      });
      setStudentId('');
      setLevel('');
      setPoinBacaan('');
    }
  };

  if (!authUser) {
    return (
      <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-8 text-center max-w-xl mx-auto my-8">
        <div className="w-12 h-12 rounded-2xl bg-[#6D1267]/10 dark:bg-[#C42E8A]/20 text-[#6D1267] dark:text-[#E58AC3] flex items-center justify-center mx-auto mb-4">
          <KeyRound className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
          Masuk dengan PIN untuk Mencatat Absensi
        </h2>
        <p className="mt-2 text-sm text-[#5E4D5E] dark:text-[#B8A5B9]">
          Masukkan PIN Guru Pendamping atau Admin agar nama pengajar tercatat otomatis dan data tersinkron ke semua perangkat.
        </p>
        <button
          type="button"
          onClick={onOpenLogin}
          className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6D1267] hover:bg-[#570D52] text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          <KeyRound className="w-4 h-4" />
          Masukkan PIN Sekarang
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Form Presensi */}
      <section className="xl:col-span-5 rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-6">
        <div className="flex items-center gap-2.5 mb-5">
          <ClipboardCheck className="w-5 h-5 text-[#6D1267] dark:text-[#E58AC3]" />
          <div>
            <h2 className="text-lg font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
              Formulir Kehadiran Siswa
            </h2>
            <p className="text-xs text-[#6B5A6B] dark:text-[#A996AA]">
              Catat sesi tatap muka, level, dan poin bacaan secara real-time
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Hari / Tanggal */}
          <div>
            <label
              htmlFor="absensi-date"
              className="block text-xs font-semibold text-[#4A3B4B] dark:text-[#D1C0D2] mb-1.5"
            >
              Hari / Tanggal
            </label>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#8A778A] pointer-events-none" />
                <input
                  id="absensi-date"
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 text-sm font-mono rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17] text-[#2A0E29] dark:text-[#F4EDF4] focus:outline-none focus:ring-2 focus:ring-[#6D1267]"
                />
              </div>
              <button
                type="button"
                onClick={() => setDate(getTodayIsoDate())}
                className="px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] text-[#6D1267] dark:text-[#E58AC3] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Hari Ini
              </button>
            </div>
            <p className="mt-1 text-xs text-[#6B5A6B] dark:text-[#A996AA]">
              {formatIndonesianDate(date)}
            </p>
          </div>

          {/* Nama Siswa */}
          <div>
            <label
              htmlFor="absensi-student"
              className="block text-xs font-semibold text-[#4A3B4B] dark:text-[#D1C0D2] mb-1.5"
            >
              Nama Siswa
            </label>
            <select
              id="absensi-student"
              required
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17] text-[#2A0E29] dark:text-[#F4EDF4] focus:outline-none focus:ring-2 focus:ring-[#6D1267]"
            >
              <option value="">-- Pilih Nama Siswa --</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {lastStudentProgress && (
              <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#5E4D5E] dark:text-[#B8A5B9] bg-[#FAF5FA] dark:bg-[#241928] rounded-lg px-3 py-1.5 border border-[#EFE5EE] dark:border-[#34233B]">
                <span className="truncate">
                  Terakhir: {lastStudentProgress.programName} · {lastStudentProgress.level} · {lastStudentProgress.poinBacaan}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setProgramId(lastStudentProgress.programId);
                    setLevel(lastStudentProgress.level);
                    setPoinBacaan(lastStudentProgress.poinBacaan);
                  }}
                  className="text-[#6D1267] dark:text-[#E58AC3] font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Salin
                </button>
              </div>
            )}
          </div>

          {/* Pilihan Program Les */}
          <div>
            <label
              htmlFor="absensi-program"
              className="block text-xs font-semibold text-[#4A3B4B] dark:text-[#D1C0D2] mb-1.5"
            >
              Pilihan Program Les
            </label>
            <select
              id="absensi-program"
              required
              value={programId}
              onChange={(e) => setProgramId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17] text-[#2A0E29] dark:text-[#F4EDF4] focus:outline-none focus:ring-2 focus:ring-[#6D1267]"
            >
              {programs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {/* Level & Poin Bacaan */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="absensi-level"
                className="block text-xs font-semibold text-[#4A3B4B] dark:text-[#D1C0D2] mb-1.5"
              >
                Level
              </label>
              <input
                id="absensi-level"
                type="text"
                required
                maxLength={60}
                placeholder="Misal: Level 2"
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17] text-[#2A0E29] dark:text-[#F4EDF4] focus:outline-none focus:ring-2 focus:ring-[#6D1267]"
              />
            </div>

            <div>
              <label
                htmlFor="absensi-pb"
                className="block text-xs font-semibold text-[#4A3B4B] dark:text-[#D1C0D2] mb-1.5"
              >
                Poin Bacaan (PB)
              </label>
              <input
                id="absensi-pb"
                type="text"
                required
                maxLength={80}
                placeholder="Misal: PB 14 / Hal 8"
                value={poinBacaan}
                onChange={(e) => setPoinBacaan(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17] text-[#2A0E29] dark:text-[#F4EDF4] focus:outline-none focus:ring-2 focus:ring-[#6D1267]"
              />
            </div>
          </div>

          {/* Guru Pendamping */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="absensi-teacher"
                className="text-xs font-semibold text-[#4A3B4B] dark:text-[#D1C0D2]"
              >
                Guru Pendamping
              </label>
              {isTeacherLocked && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6D1267] dark:text-[#E58AC3]">
                  <Lock className="w-3 h-3" />
                  Terkunci sesuai PIN
                </span>
              )}
            </div>
            <select
              id="absensi-teacher"
              required
              disabled={isTeacherLocked}
              value={isTeacherLocked ? authUser.teacherId || '' : teacherId}
              onChange={(e) => setTeacherId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17] text-[#2A0E29] dark:text-[#F4EDF4] disabled:opacity-75 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-[#6D1267]"
            >
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          {feedback && (
            <div
              role="status"
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900'
                  : 'bg-red-50 text-red-800 border border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-900'
              }`}
            >
              {feedback.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
              <span>{feedback.message}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 rounded-xl bg-[#6D1267] hover:bg-[#570D52] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {submitting ? 'Menyimpan...' : 'Simpan Presensi'}
          </button>
        </form>
      </section>

      {/* Daftar Presensi pada Tanggal Terpilih */}
      <section className="xl:col-span-7 rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
          <div>
            <h3 className="text-lg font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
              Daftar Hadir — {formatIndonesianDate(date)}
            </h3>
            <p className="text-xs text-[#6B5A6B] dark:text-[#A996AA]">
              Tersinkron otomatis antar guru pendamping
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#6D1267] dark:text-[#E58AC3] font-semibold">
            {selectedDateRecords.length} pertemuan
          </span>
        </div>

        {selectedDateRecords.length === 0 ? (
          <div className="py-14 text-center border border-dashed border-[#E2D3E1] dark:border-[#34233B] rounded-xl">
            <p className="text-sm text-[#6B5A6B] dark:text-[#A996AA]">
              Belum ada siswa yang dicatat pada tanggal ini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFE5EE] dark:border-[#2F2135] text-[11px] font-semibold text-[#6B5A6B] dark:text-[#A996AA] uppercase tracking-wider">
                  <th className="py-2.5 pr-3">Siswa</th>
                  <th className="py-2.5 px-3">Program</th>
                  <th className="py-2.5 px-3">Level</th>
                  <th className="py-2.5 px-3">PB</th>
                  <th className="py-2.5 px-3">Guru</th>
                  <th className="py-2.5 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5EEF4] dark:divide-[#281C2D] text-sm">
                {selectedDateRecords.map((rec) => {
                  const canDelete =
                    authUser.role === 'admin' ||
                    (authUser.role === 'guru' &&
                      rec.teacherId === authUser.teacherId &&
                      rec.date === getTodayIsoDate());
                  return (
                    <tr
                      key={rec.id}
                      className="hover:bg-[#FAF6FA] dark:hover:bg-[#231828] transition-colors"
                    >
                      <td className="py-3 pr-3 font-semibold text-[#2A0E29] dark:text-[#F4EDF4] whitespace-nowrap">
                        {rec.studentName}
                      </td>
                      <td className="py-3 px-3 text-[#4A3B4B] dark:text-[#D1C0D2] whitespace-nowrap">
                        {rec.programName}
                      </td>
                      <td className="py-3 px-3 text-[#4A3B4B] dark:text-[#D1C0D2] whitespace-nowrap">
                        {rec.level}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-[#6D1267] dark:text-[#E58AC3] whitespace-nowrap">
                        {rec.poinBacaan}
                      </td>
                      <td className="py-3 px-3 text-[#4A3B4B] dark:text-[#D1C0D2] whitespace-nowrap">
                        {rec.teacherName}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        {canDelete ? (
                          <button
                            type="button"
                            onClick={() => void onDeleteAttendance(rec.id)}
                            aria-label={`Hapus presensi ${rec.studentName}`}
                            className="p-1.5 rounded-lg text-[#8A778A] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ) : (
                          <span className="text-xs text-[#9C8B9C]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
