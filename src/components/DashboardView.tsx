import { Building2, CalendarCheck, MapPin, Phone, UserCheck } from 'lucide-react';
import type { DashboardBootstrap } from '../types';
import { formatIndonesianDate, formatIndonesianMonth, isSafeDisplayImage } from '../utils/format';
import {
  DailyAttendanceTrendChart,
  ProgramBarChart,
  ProgramDonutChart,
} from './Charts';

interface DashboardViewProps {
  data: DashboardBootstrap | null;
  loading: boolean;
  onNavigateAbsensi: () => void;
}

export function DashboardView({
  data,
  loading,
  onNavigateAbsensi,
}: DashboardViewProps) {
  if (loading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 rounded-xl bg-white dark:bg-[#1B131E] border border-[#E9DCE8] dark:border-[#2F2135]" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((k) => (
            <div
              key={k}
              className="h-28 rounded-xl bg-white dark:bg-[#1B131E] border border-[#E9DCE8] dark:border-[#2F2135]"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 rounded-xl bg-white dark:bg-[#1B131E] border border-[#E9DCE8] dark:border-[#2F2135]" />
          <div className="h-80 rounded-xl bg-white dark:bg-[#1B131E] border border-[#E9DCE8] dark:border-[#2F2135]" />
        </div>
        <div className="h-80 rounded-xl bg-white dark:bg-[#1B131E] border border-[#E9DCE8] dark:border-[#2F2135]" />
      </div>
    );
  }

  const { institution, stats, programDistribution, dailyTrend } = data;
  const hasLogo = isSafeDisplayImage(institution.logoUrl);

  const kpis = [
    {
      label: 'Total Siswa',
      value: stats.totalStudents,
      sub: 'Terdaftar aktif',
    },
    {
      label: 'Hadir Hari Ini',
      value: stats.todayPresentCount,
      sub: formatIndonesianDate(stats.todayDate),
    },
    {
      label: 'Siswa Aktif Bulan Ini',
      value: stats.activeStudentsThisMonth,
      sub: formatIndonesianMonth(stats.currentMonth),
    },
    {
      label: 'Pertemuan Bulan Ini',
      value: stats.sessionsThisMonth,
      sub: 'Total sesi tatap muka',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Institution Identity Card */}
      <section
        aria-label="Informasi Lembaga"
        className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5"
      >
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full border border-[#E9DCE8] dark:border-[#3A2840] bg-white overflow-hidden shrink-0 flex items-center justify-center">
            {hasLogo ? (
              <img
                src={institution.logoUrl}
                alt={`Logo ${institution.name}`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-lg font-bold text-[#6D1267]">Ahe</span>
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h2 className="text-xl sm:text-2xl font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
                {institution.name}
              </h2>
              <span className="text-sm font-semibold font-mono tabular-nums text-[#6D1267] dark:text-[#E58AC3]">
                Unit {institution.unitNumber}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#5E4D5E] dark:text-[#B8A5B9]">
              <span className="inline-flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-[#C42E8A]" />
                Pemilik: <strong className="font-semibold text-[#2A0E29] dark:text-[#F4EDF4]">{institution.ownerName}</strong>
              </span>
              {institution.address && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#6D1267] dark:text-[#C42E8A]" />
                  {institution.address}
                </span>
              )}
              {institution.whatsapp && (
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <Phone className="w-3.5 h-3.5 text-[#6D1267] dark:text-[#C42E8A]" />
                  {institution.whatsapp}
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onNavigateAbsensi}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#6D1267] hover:bg-[#570D52] text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <CalendarCheck className="w-4 h-4" />
          Catat Presensi
        </button>
      </section>

      {/* 4-column KPI strip */}
      <section aria-label="Ringkasan Statistik" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-5"
          >
            <div className="text-3xl font-bold font-mono tabular-nums text-[#2A0E29] dark:text-[#F4EDF4]">
              {kpi.value}
            </div>
            <div className="mt-1 text-sm font-medium text-[#4A3B4B] dark:text-[#D1C0D2]">
              {kpi.label}
            </div>
            <div className="mt-0.5 text-xs text-[#7D6B7E] dark:text-[#968397] truncate">
              {kpi.sub}
            </div>
          </div>
        ))}
      </section>

      {/* Charts */}
      <section aria-label="Grafik Program Les" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ProgramDonutChart
          data={programDistribution}
          onStartAttendance={onNavigateAbsensi}
        />
        <ProgramBarChart data={programDistribution} />
      </section>

      {/* 30-Day Daily Attendance Trend (Recharts BarChart) */}
      <section aria-label="Tren Kehadiran Harian">
        <DailyAttendanceTrendChart data={dailyTrend} />
      </section>

      {/* Active Programs Summary Strip */}
      <section className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#2A0E29] dark:text-[#F4EDF4] mb-3">
          <Building2 className="w-4 h-4 text-[#6D1267] dark:text-[#E58AC3]" />
          Program Belajar Tersedia
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {programDistribution.map((prog) => (
            <div
              key={prog.programId}
              className="rounded-lg border border-[#EFE5EE] dark:border-[#2B1E30] bg-[#FAF7FA] dark:bg-[#150F18] px-3.5 py-2.5 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: prog.color }}
                />
                <span className="text-xs sm:text-sm font-medium text-[#2A0E29] dark:text-[#EAE0EA] truncate">
                  {prog.programName}
                </span>
              </div>
              <span className="text-xs font-mono tabular-nums text-[#6B5A6B] dark:text-[#A996AA] shrink-0">
                {prog.studentCount} siswa
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
