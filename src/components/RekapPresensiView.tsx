import {
  CalendarCheck2,
  Edit3,
  FileDown,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  AttendanceRecord,
  InstitutionPublic,
  Program,
  Student,
  Teacher,
} from '../types';
import {
  formatIndonesianMonth,
  formatShortDate,
  getCurrentYearMonth,
} from '../utils/format';
import { exportAttendanceRecapPdf } from '../utils/pdfExport';

interface RekapPresensiViewProps {
  attendance: AttendanceRecord[];
  students: Student[];
  programs: Program[];
  teachers: Teacher[];
  institution: InstitutionPublic;
  onUpdateRecord: (
    id: string,
    payload: {
      date: string;
      studentId: string;
      programId: string;
      level: string;
      poinBacaan: string;
      teacherId: string;
    }
  ) => Promise<string | null>;
  onDeleteRecord: (id: string) => Promise<void>;
  onDeleteMonth: (yearMonth: string) => Promise<void>;
}

export function RekapPresensiView({
  attendance,
  students,
  programs,
  teachers,
  institution,
  onUpdateRecord,
  onDeleteRecord,
  onDeleteMonth,
}: RekapPresensiViewProps) {
  const [month, setMonth] = useState<string>(getCurrentYearMonth());
  const [search, setSearch] = useState('');
  const [teacherFilter, setTeacherFilter] = useState('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Edit modal state
  const [editing, setEditing] = useState<AttendanceRecord | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editStudentId, setEditStudentId] = useState('');
  const [editProgramId, setEditProgramId] = useState('');
  const [editLevel, setEditLevel] = useState('');
  const [editPb, setEditPb] = useState('');
  const [editTeacherId, setEditTeacherId] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const monthRecords = useMemo(() => {
    return attendance.filter((a) => a.date.startsWith(month));
  }, [attendance, month]);

  const filteredRecords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monthRecords.filter((r) => {
      const matchTeacher =
        teacherFilter === 'all' || r.teacherId === teacherFilter;
      const matchSearch =
        !q ||
        r.studentName.toLowerCase().includes(q) ||
        r.programName.toLowerCase().includes(q) ||
        r.level.toLowerCase().includes(q) ||
        r.poinBacaan.toLowerCase().includes(q);
      return matchTeacher && matchSearch;
    });
  }, [monthRecords, teacherFilter, search]);

  const openEdit = (rec: AttendanceRecord) => {
    setEditing(rec);
    setEditDate(rec.date);
    setEditStudentId(rec.studentId);
    setEditProgramId(rec.programId);
    setEditLevel(rec.level);
    setEditPb(rec.poinBacaan);
    setEditTeacherId(rec.teacherId);
    setEditError(null);
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const err = await onUpdateRecord(editing.id, {
      date: editDate,
      studentId: editStudentId,
      programId: editProgramId,
      level: editLevel,
      poinBacaan: editPb,
      teacherId: editTeacherId,
    });
    if (err) {
      setEditError(err);
    } else {
      setEditing(null);
    }
  };

  const handleExportPdf = async () => {
    setExporting(true);
    try {
      await exportAttendanceRecapPdf({
        month,
        records: filteredRecords,
        institution,
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Action Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <CalendarCheck2 className="w-6 h-6 text-[#6D1267] dark:text-[#E58AC3]" />
            <h2 className="text-2xl font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
              Rekap Presensi
            </h2>
          </div>
          <p className="text-sm text-[#6B5A6B] dark:text-[#A996AA] mt-0.5">
            Rekapitulasi kehadiran bulanan — {formatIndonesianMonth(month)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            aria-label="Pilih bulan rekap"
            className="px-3.5 py-2 text-sm font-medium rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-white dark:bg-[#1B131E] text-[#2A0E29] dark:text-[#F4EDF4] focus:outline-none focus:ring-2 focus:ring-[#6D1267]"
          />

          <button
            type="button"
            disabled={filteredRecords.length === 0 || exporting}
            onClick={() => void handleExportPdf()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-[#6D1267] hover:bg-[#570D52] disabled:opacity-45 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            {exporting ? 'Menyiapkan PDF...' : 'Ekspor PDF'}
          </button>

          <button
            type="button"
            disabled={monthRecords.length === 0}
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Hapus Semua
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A778A]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari siswa, program, level, PB..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17] text-[#2A0E29] dark:text-[#F4EDF4] focus:outline-none focus:ring-2 focus:ring-[#6D1267]"
          />
        </div>

        <select
          value={teacherFilter}
          onChange={(e) => setTeacherFilter(e.target.value)}
          aria-label="Filter guru pendamping"
          className="px-3.5 py-2 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17] text-[#2A0E29] dark:text-[#F4EDF4] focus:outline-none focus:ring-2 focus:ring-[#6D1267]"
        >
          <option value="all">Semua Guru Pendamping</option>
          {teachers.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] overflow-hidden">
        {filteredRecords.length === 0 ? (
          <div className="py-16 px-4 text-center text-sm text-[#6B5A6B] dark:text-[#A996AA]">
            Belum ada data pada periode ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFE5EE] dark:border-[#2F2135] text-[11px] font-semibold text-[#6B5A6B] dark:text-[#A996AA] uppercase tracking-wider">
                  <th className="py-3.5 px-5">Tanggal</th>
                  <th className="py-3.5 px-4">Nama Siswa</th>
                  <th className="py-3.5 px-4">Program</th>
                  <th className="py-3.5 px-4">Level</th>
                  <th className="py-3.5 px-4">PB</th>
                  <th className="py-3.5 px-4">Guru Pendamping</th>
                  <th className="py-3.5 px-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5EEF4] dark:divide-[#281C2D] text-sm">
                {filteredRecords.map((rec) => (
                  <tr
                    key={rec.id}
                    className="hover:bg-[#FAF6FA] dark:hover:bg-[#231828] transition-colors"
                  >
                    <td className="py-3 px-5 font-mono text-xs tabular-nums text-[#5E4D5E] dark:text-[#B8A5B9] whitespace-nowrap">
                      {formatShortDate(rec.date)}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[#2A0E29] dark:text-[#F4EDF4] whitespace-nowrap">
                      {rec.studentName}
                    </td>
                    <td className="py-3 px-4 text-[#4A3B4B] dark:text-[#D1C0D2] whitespace-nowrap">
                      {rec.programName}
                    </td>
                    <td className="py-3 px-4 text-[#4A3B4B] dark:text-[#D1C0D2] whitespace-nowrap">
                      {rec.level}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#6D1267] dark:text-[#E58AC3] whitespace-nowrap">
                      {rec.poinBacaan}
                    </td>
                    <td className="py-3 px-4 text-[#4A3B4B] dark:text-[#D1C0D2] whitespace-nowrap">
                      {rec.teacherName}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(rec)}
                        aria-label={`Ubah data ${rec.studentName}`}
                        className="p-1.5 rounded-lg text-[#6B5A6B] hover:text-[#6D1267] hover:bg-[#FAF5FA] dark:hover:bg-[#2A1D2E] cursor-pointer mr-1"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteRecord(rec.id)}
                        aria-label={`Hapus data ${rec.studentName}`}
                        className="p-1.5 rounded-lg text-[#6B5A6B] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-sm text-[#6B5A6B] dark:text-[#A996AA] font-mono tabular-nums">
        Total {filteredRecords.length} pertemuan tercatat.
      </p>

      {/* Confirm Clear Month Modal */}
      {confirmClearOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[#E9DCE8] dark:border-[#34233B] bg-white dark:bg-[#1B131E] p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
              Hapus Semua Presensi?
            </h3>
            <p className="mt-2 text-sm text-[#5E4D5E] dark:text-[#B8A5B9]">
              Seluruh data presensi pada bulan{' '}
              <strong>{formatIndonesianMonth(month)}</strong> ({monthRecords.length}{' '}
              pertemuan) akan dihapus permanen.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg text-[#5E4D5E] dark:text-[#C4B2C5] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDeleteMonth(month);
                  setConfirmClearOpen(false);
                }}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-600 hover:bg-red-700 text-white cursor-pointer"
              >
                Ya, Hapus Semua
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Attendance Modal */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E9DCE8] dark:border-[#34233B] bg-white dark:bg-[#1B131E] p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
                Ubah Data Presensi
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-[#6B5A6B] hover:bg-[#FAF5FA] dark:hover:bg-[#2A1D2E] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1 text-[#4A3B4B] dark:text-[#D1C0D2]">
                  Tanggal
                </label>
                <input
                  type="date"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1 text-[#4A3B4B] dark:text-[#D1C0D2]">
                  Nama Siswa
                </label>
                <select
                  value={editStudentId}
                  onChange={(e) => setEditStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
                >
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1 text-[#4A3B4B] dark:text-[#D1C0D2]">
                  Program Les
                </label>
                <select
                  value={editProgramId}
                  onChange={(e) => setEditProgramId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
                >
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-[#4A3B4B] dark:text-[#D1C0D2]">
                    Level
                  </label>
                  <input
                    type="text"
                    required
                    value={editLevel}
                    onChange={(e) => setEditLevel(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1 text-[#4A3B4B] dark:text-[#D1C0D2]">
                    Poin Bacaan (PB)
                  </label>
                  <input
                    type="text"
                    required
                    value={editPb}
                    onChange={(e) => setEditPb(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1 text-[#4A3B4B] dark:text-[#D1C0D2]">
                  Guru Pendamping
                </label>
                <select
                  value={editTeacherId}
                  onChange={(e) => setEditTeacherId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
                >
                  {teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              {editError && (
                <p className="text-xs text-red-600 dark:text-red-300">{editError}</p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 text-xs font-semibold rounded-lg text-[#5E4D5E] dark:text-[#C4B2C5] hover:bg-[#FAF5FA] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#6D1267] hover:bg-[#570D52] text-white cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
