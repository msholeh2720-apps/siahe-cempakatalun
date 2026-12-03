import { Banknote, FileDown, Printer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  AttendanceRecord,
  HonorDailyRow,
  HonorTeacherSummary,
  InstitutionSettings,
  Teacher,
} from '../types';
import {
  formatIndonesianMonth,
  formatRupiah,
  formatShortDate,
  getCurrentYearMonth,
  getTodayIsoDate,
  isSafeDisplayImage,
} from '../utils/format';
import { exportTeacherHonorPdf } from '../utils/pdfExport';

interface HonorGuruViewProps {
  attendance: AttendanceRecord[];
  teachers: Teacher[];
  institution: InstitutionSettings;
}

export function HonorGuruView({
  attendance,
  teachers,
  institution,
}: HonorGuruViewProps) {
  const [month, setMonth] = useState<string>(getCurrentYearMonth());
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('');
  const [exporting, setExporting] = useState(false);

  const teacherSummaries: HonorTeacherSummary[] = useMemo(() => {
    const monthRecords = attendance.filter((a) => a.date.startsWith(month));
    const { honorPerChild, transportPerDay } = institution;

    return teachers.map((teacher) => {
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
      const totalTransportPay = dailyRows.reduce(
        (s, r) => s + r.transportPay,
        0
      );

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
  }, [attendance, teachers, institution, month]);

  useEffect(() => {
    if (
      teacherSummaries.length > 0 &&
      !teacherSummaries.some((t) => t.teacherId === selectedTeacherId)
    ) {
      setSelectedTeacherId(teacherSummaries[0].teacherId);
    }
  }, [teacherSummaries, selectedTeacherId]);

  const activeTeacher: HonorTeacherSummary | null =
    teacherSummaries.find((t) => t.teacherId === selectedTeacherId) ||
    teacherSummaries[0] ||
    null;

  const handleExportPdf = async () => {
    if (!activeTeacher) return;
    setExporting(true);
    try {
      await exportTeacherHonorPdf({
        month,
        teacher: activeTeacher,
        honorPerChild: institution.honorPerChild,
        transportPerDay: institution.transportPerDay,
        institution,
      });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Banknote className="w-6 h-6 text-[#6D1267] dark:text-[#E58AC3]" />
            <h2 className="text-2xl font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
              Honor Guru Pendamping
            </h2>
          </div>
          <p className="text-sm text-[#6B5A6B] dark:text-[#A996AA] mt-0.5">
            Periode {formatIndonesianMonth(month)} · Tarif{' '}
            <span className="font-mono">
              {formatRupiah(institution.honorPerChild)}
            </span>
            /anak +{' '}
            <span className="font-mono">
              {formatRupiah(institution.transportPerDay)}
            </span>
            /hari masuk
          </p>
        </div>

        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          aria-label="Pilih bulan honor"
          className="px-3.5 py-2 text-sm font-medium rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-white dark:bg-[#1B131E] text-[#2A0E29] dark:text-[#F4EDF4] focus:outline-none focus:ring-2 focus:ring-[#6D1267]"
        />
      </div>

      {/* Teacher Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {teacherSummaries.map((t) => {
          const selected = t.teacherId === activeTeacher?.teacherId;
          return (
            <button
              key={t.teacherId}
              type="button"
              onClick={() => setSelectedTeacherId(t.teacherId)}
              className={`text-left rounded-xl p-5 border transition-all cursor-pointer ${
                selected
                  ? 'border-[#6D1267] dark:border-[#C42E8A] bg-[#FAF2F9] dark:bg-[#27182B] ring-1 ring-[#6D1267] dark:ring-[#C42E8A]'
                  : 'border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] hover:border-[#C9AFC8]'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-base font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
                  {t.teacherName}
                </h3>
                <span className="text-xs font-mono tabular-nums text-[#6B5A6B] dark:text-[#A996AA]">
                  {t.totalDays} hari · {t.totalSessions} anak
                </span>
              </div>

              <div className="mt-3 text-2xl font-bold font-mono tabular-nums text-[#6D1267] dark:text-[#E58AC3]">
                {formatRupiah(t.grandTotal)}
              </div>

              <div className="mt-2 pt-2 border-t border-[#EFE5EE] dark:border-[#34233B] flex items-center justify-between text-xs text-[#5E4D5E] dark:text-[#B8A5B9] font-mono tabular-nums">
                <span>Mengajar: {formatRupiah(t.totalTeachingPay)}</span>
                <span>Transport: {formatRupiah(t.totalTransportPay)}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Slip Honor Preview + Daily Breakdown */}
      {activeTeacher && (
        <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#EFE5EE] dark:border-[#2F2135]">
            <div className="flex items-center gap-2.5">
              <Printer className="w-5 h-5 text-[#6D1267] dark:text-[#E58AC3]" />
              <div>
                <h3 className="text-lg font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
                  Pratinjau Slip Honor — {activeTeacher.teacherName}
                </h3>
                <p className="text-xs text-[#6B5A6B] dark:text-[#A996AA]">
                  Rincian per tanggal mengajar (transport dihitung 1x per hari hadir)
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportPdf()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#6D1267] hover:bg-[#570D52] disabled:opacity-50 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              {exporting ? 'Menyiapkan PDF...' : 'Ekspor PDF Slip Honor'}
            </button>
          </div>

          {/* Paper Slip Preview */}
          <div className="mt-6 rounded-xl border border-[#E2D3E1] dark:border-[#3A2840] bg-[#FFFDFF] dark:bg-[#160F19] p-5 sm:p-8 max-w-4xl mx-auto">
            {/* Slip Letterhead */}
            <div className="flex items-center gap-4 pb-4 border-b-2 border-[#6D1267]">
              {isSafeDisplayImage(institution.logoUrl) && (
                <img
                  src={institution.logoUrl}
                  alt={institution.name}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 rounded-full object-cover border border-[#E9DCE8] bg-white shrink-0"
                />
              )}
              <div className="min-w-0">
                <h4 className="text-lg font-bold text-[#6D1267] dark:text-[#E58AC3]">
                  {institution.name} (Unit {institution.unitNumber})
                </h4>
                <p className="text-xs text-[#5E4D5E] dark:text-[#B8A5B9]">
                  {institution.address} · WA: {institution.whatsapp}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <div>
                <div className="text-xs text-[#6B5A6B] dark:text-[#A996AA]">
                  SLIP HONOR GURU PENDAMPING
                </div>
                <div className="text-base font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
                  {activeTeacher.teacherName}
                </div>
              </div>
              <div className="sm:text-right text-xs text-[#5E4D5E] dark:text-[#B8A5B9]">
                <div>
                  Periode: <strong>{formatIndonesianMonth(month)}</strong>
                </div>
                <div className="font-mono tabular-nums">
                  Tarif: {formatRupiah(institution.honorPerChild)}/anak +{' '}
                  {formatRupiah(institution.transportPerDay)}/hari
                </div>
              </div>
            </div>

            {/* Daily Table */}
            <div className="mt-5 overflow-x-auto">
              {activeTeacher.dailyRows.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#6B5A6B] dark:text-[#A996AA] border border-dashed border-[#E2D3E1] dark:border-[#34233B] rounded-xl">
                  Belum ada pertemuan mengajar untuk {activeTeacher.teacherName}{' '}
                  pada bulan ini.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[#6D1267] text-white">
                      <th className="py-2.5 px-3 rounded-tl-lg">Tanggal</th>
                      <th className="py-2.5 px-3">Siswa Diajar</th>
                      <th className="py-2.5 px-3 text-center">Jml Anak</th>
                      <th className="py-2.5 px-3 text-right">
                        Honor Mengajar
                      </th>
                      <th className="py-2.5 px-3 text-right">Transport</th>
                      <th className="py-2.5 px-3 text-right rounded-tr-lg">
                        Total Harian
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE5EE] dark:divide-[#2D2033]">
                    {activeTeacher.dailyRows.map((row) => (
                      <tr key={row.date}>
                        <td className="py-2.5 px-3 font-mono text-xs tabular-nums whitespace-nowrap">
                          {formatShortDate(row.date)}
                        </td>
                        <td className="py-2.5 px-3 text-[#4A3B4B] dark:text-[#D1C0D2]">
                          {row.studentNames.join(', ')}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono tabular-nums">
                          {row.studentCount}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatRupiah(row.teachingPay)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {formatRupiah(row.transportPay)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums text-[#2A0E29] dark:text-[#F4EDF4] whitespace-nowrap">
                          {formatRupiah(row.totalPay)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-[#F6ECF5] dark:bg-[#27182B] font-bold text-[#6D1267] dark:text-[#E58AC3]">
                      <td className="py-3 px-3" colSpan={2}>
                        Total ({activeTeacher.totalDays} hari aktif)
                      </td>
                      <td className="py-3 px-3 text-center font-mono tabular-nums">
                        {activeTeacher.totalSessions}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatRupiah(activeTeacher.totalTeachingPay)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatRupiah(activeTeacher.totalTransportPay)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatRupiah(activeTeacher.grandTotal)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>

            {/* Grand Total & Pengelola Signature + Stamp */}
            <div className="mt-6 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
              <div className="rounded-xl bg-[#6D1267] text-white px-5 py-3.5">
                <div className="text-[11px] uppercase tracking-wider opacity-85">
                  Total Honor Diterima
                </div>
                <div className="text-2xl font-bold font-mono tabular-nums mt-0.5">
                  {formatRupiah(activeTeacher.grandTotal)}
                </div>
              </div>

              {/* Single Pengelola Signature + Stamp block */}
              <div className="text-center min-w-[210px] self-end">
                <p className="text-xs text-[#4A3B4B] dark:text-[#D1C0D2]">
                  Talun, {formatShortDate(getTodayIsoDate())}
                </p>
                <p className="text-xs font-medium text-[#2A0E29] dark:text-[#F4EDF4]">
                  Pengelola {institution.name}
                </p>

                <div className="relative h-24 w-48 mx-auto my-1 flex items-center justify-center">
                  {isSafeDisplayImage(institution.stampUrl) && (
                    <img
                      src={institution.stampUrl}
                      alt="Cap Lembaga Ahe Cempaka"
                      referrerPolicy="no-referrer"
                      className="absolute left-3 top-1 w-22 h-22 object-contain opacity-90 pointer-events-none select-none"
                    />
                  )}
                  {isSafeDisplayImage(institution.signatureUrl) && (
                    <img
                      src={institution.signatureUrl}
                      alt="Tanda Tangan Pengelola"
                      referrerPolicy="no-referrer"
                      className="relative z-10 max-h-20 max-w-36 object-contain dark:invert"
                    />
                  )}
                  {!isSafeDisplayImage(institution.stampUrl) &&
                    !isSafeDisplayImage(institution.signatureUrl) && (
                      <span className="text-[11px] italic text-[#9C8B9C]">
                        (Atur Tanda Tangan & Cap di Pengaturan)
                      </span>
                    )}
                </div>

                <div className="text-xs font-bold text-[#2A0E29] dark:text-[#F4EDF4] border-b border-[#6D1267] pb-0.5 inline-block px-3">
                  {institution.ownerName}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
