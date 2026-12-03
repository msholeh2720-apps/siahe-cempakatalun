import { ChevronDown, ChevronUp, KeyRound, Search, TrendingUp } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AttendanceRecord, AuthUser, Program, Student } from '../types';
import { formatShortDate } from '../utils/format';

interface ProgresSiswaViewProps {
  authUser: AuthUser | null;
  students: Student[];
  programs: Program[];
  attendance: AttendanceRecord[];
  onOpenLogin: () => void;
}

export function ProgresSiswaView({
  authUser,
  students,
  programs,
  attendance,
  onOpenLogin,
}: ProgresSiswaViewProps) {
  const [search, setSearch] = useState('');
  const [programFilter, setProgramFilter] = useState('all');
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);

  const studentSummaries = useMemo(() => {
    return students
      .map((student) => {
        const records = attendance.filter((a) => a.studentId === student.id);
        const latest = records[0] || null;
        return {
          student,
          records,
          latest,
          totalMeetings: records.length,
        };
      })
      .filter((item) => {
        const matchesName = item.student.name
          .toLowerCase()
          .includes(search.trim().toLowerCase());
        const matchesProgram =
          programFilter === 'all' ||
          item.latest?.programId === programFilter ||
          item.records.some((r) => r.programId === programFilter);
        return matchesName && matchesProgram;
      });
  }, [students, attendance, search, programFilter]);

  if (!authUser) {
    return (
      <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-8 text-center max-w-xl mx-auto my-8">
        <div className="w-12 h-12 rounded-2xl bg-[#6D1267]/10 dark:bg-[#C42E8A]/20 text-[#6D1267] dark:text-[#E58AC3] flex items-center justify-center mx-auto mb-4">
          <KeyRound className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
          Masuk dengan PIN untuk Melihat Progres Siswa
        </h2>
        <p className="mt-2 text-sm text-[#5E4D5E] dark:text-[#B8A5B9]">
          Capaian level dan poin bacaan siswa dapat diakses oleh Guru Pendamping dan Admin.
        </p>
        <button
          type="button"
          onClick={onOpenLogin}
          className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6D1267] hover:bg-[#570D52] text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          <KeyRound className="w-4 h-4" />
          Masukkan PIN
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A778A]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama siswa..."
            aria-label="Cari nama siswa"
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17] text-[#2A0E29] dark:text-[#F4EDF4] focus:outline-none focus:ring-2 focus:ring-[#6D1267]"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          <button
            type="button"
            onClick={() => setProgramFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              programFilter === 'all'
                ? 'bg-[#6D1267] text-white'
                : 'bg-[#FAF5FA] dark:bg-[#251A29] text-[#5E4D5E] dark:text-[#C4B2C5] hover:bg-[#F2E6F1]'
            }`}
          >
            Semua Program
          </button>
          {programs.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setProgramFilter(p.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                programFilter === p.id
                  ? 'bg-[#6D1267] text-white'
                  : 'bg-[#FAF5FA] dark:bg-[#251A29] text-[#5E4D5E] dark:text-[#C4B2C5] hover:bg-[#F2E6F1]'
              }`}
            >
              {p.name.replace(/^Les\s+/i, '')}
            </button>
          ))}
        </div>
      </div>

      {/* Table of Latest Achievements */}
      <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EFE5EE] dark:border-[#2F2135] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#6D1267] dark:text-[#E58AC3]" />
            <h2 className="text-base font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
              Capaian Belajar Terakhir
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#6B5A6B] dark:text-[#A996AA]">
            {studentSummaries.length} siswa
          </span>
        </div>

        <div className="divide-y divide-[#F5EEF4] dark:divide-[#281C2D]">
          {studentSummaries.map(({ student, records, latest, totalMeetings }) => {
            const isExpanded = expandedStudentId === student.id;
            return (
              <div key={student.id}>
                <button
                  type="button"
                  onClick={() =>
                    setExpandedStudentId(isExpanded ? null : student.id)
                  }
                  className="w-full px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left hover:bg-[#FAF6FA] dark:hover:bg-[#231828] transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-semibold text-sm text-[#2A0E29] dark:text-[#F4EDF4]">
                        {student.name}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[#7D6B7E] dark:text-[#968397]">
                        {totalMeetings} pertemuan
                      </span>
                    </div>
                    {latest ? (
                      <div className="mt-0.5 text-xs text-[#5E4D5E] dark:text-[#B8A5B9] flex flex-wrap items-center gap-x-2">
                        <span>{latest.programName}</span>
                        <span aria-hidden="true">·</span>
                        <strong className="font-semibold text-[#2A0E29] dark:text-[#F4EDF4]">
                          {latest.level}
                        </strong>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[#6D1267] dark:text-[#E58AC3]">
                          {latest.poinBacaan}
                        </span>
                      </div>
                    ) : (
                      <div className="mt-0.5 text-xs text-[#8A778A] dark:text-[#8E7C90]">
                        Belum ada catatan pertemuan
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    {latest && (
                      <div className="text-left sm:text-right text-xs text-[#6B5A6B] dark:text-[#A996AA]">
                        <div className="font-mono tabular-nums">
                          {formatShortDate(latest.date)}
                        </div>
                        <div>{latest.teacherName}</div>
                      </div>
                    )}
                    {records.length > 0 &&
                      (isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-[#8A778A]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#8A778A]" />
                      ))}
                  </div>
                </button>

                {isExpanded && records.length > 0 && (
                  <div className="px-5 pb-4 pt-1 bg-[#FAF7FA] dark:bg-[#150F18]">
                    <div className="text-xs font-semibold text-[#6B5A6B] dark:text-[#A996AA] mb-2">
                      Riwayat Pertemuan {student.name}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-[#E9DCE8] dark:border-[#2F2135] text-[#6B5A6B] dark:text-[#A996AA]">
                            <th className="py-1.5 pr-3">Tanggal</th>
                            <th className="py-1.5 px-3">Program</th>
                            <th className="py-1.5 px-3">Level</th>
                            <th className="py-1.5 px-3">PB</th>
                            <th className="py-1.5 pl-3">Guru Pendamping</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFE5EE] dark:divide-[#281C2D]">
                          {records.slice(0, 15).map((r) => (
                            <tr key={r.id}>
                              <td className="py-2 pr-3 font-mono tabular-nums whitespace-nowrap">
                                {formatShortDate(r.date)}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {r.programName}
                              </td>
                              <td className="py-2 px-3 whitespace-nowrap">
                                {r.level}
                              </td>
                              <td className="py-2 px-3 font-mono text-[#6D1267] dark:text-[#E58AC3] whitespace-nowrap">
                                {r.poinBacaan}
                              </td>
                              <td className="py-2 pl-3 whitespace-nowrap">
                                {r.teacherName}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
