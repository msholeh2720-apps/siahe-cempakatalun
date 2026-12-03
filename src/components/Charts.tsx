import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DailyAttendancePoint, ProgramChartItem } from '../types';
import { formatIndonesianDate } from '../utils/format';

interface ChartsProps {
  data: ProgramChartItem[];
  onStartAttendance?: () => void;
}

export function ProgramDonutChart({ data, onStartAttendance }: ChartsProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const totalSessions = data.reduce((sum, item) => sum + item.sessionCount, 0);

  const size = 210;
  const strokeWidth = 34;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  // Build SVG arc segments
  let cumulativeFraction = 0;
  const segments = data
    .filter((item) => item.sessionCount > 0)
    .map((item) => {
      const fraction = totalSessions > 0 ? item.sessionCount / totalSessions : 0;
      const dashLength = Math.max(0, fraction * circumference - 3);
      const offset = -cumulativeFraction * circumference;
      cumulativeFraction += fraction;
      return {
        ...item,
        dashLength,
        offset,
      };
    });

  const activeItem = data.find((d) => d.programId === hoveredId) || null;

  return (
    <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-6">
      <div className="flex items-baseline justify-between gap-4 mb-5">
        <div>
          <h3 className="text-lg font-semibold text-[#2A0E29] dark:text-[#F4EDF4]">
            Persentase Program Les
          </h3>
          <p className="text-xs text-[#6B5A6B] dark:text-[#A996AA] mt-0.5">
            Distribusi sesi tatap muka bulan ini
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-[#6B5A6B] dark:text-[#A996AA]">
          {totalSessions} sesi
        </span>
      </div>

      {totalSessions === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <div className="w-36 h-36 rounded-full border-[14px] border-[#F3EAF2] dark:border-[#2A1D2E] flex items-center justify-center mb-4">
            <span className="text-xs font-mono text-[#7C6A7C] dark:text-[#9D8B9E]">
              0%
            </span>
          </div>
          <p className="text-sm text-[#5E4D5E] dark:text-[#B8A5B9]">
            Belum ada presensi tercatat pada bulan ini.
          </p>
          {onStartAttendance && (
            <button
              type="button"
              onClick={onStartAttendance}
              className="mt-3 px-4 py-2 text-xs font-semibold rounded-lg bg-[#6D1267] text-white hover:bg-[#570D52] transition-colors cursor-pointer"
            >
              Catat Presensi Pertama
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-6">
          <div className="relative shrink-0" style={{ width: size, height: size }}>
            <svg
              viewBox={`0 0 ${size} ${size}`}
              className="w-full h-full -rotate-90"
              role="img"
              aria-label="Diagram persentase program les"
            >
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke="currentColor"
                strokeWidth={strokeWidth}
                className="text-[#F3EAF2] dark:text-[#2A1D2E]"
              />
              {segments.map((seg) => (
                <circle
                  key={seg.programId}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth={hoveredId === seg.programId ? strokeWidth + 4 : strokeWidth}
                  strokeDasharray={`${seg.dashLength} ${circumference}`}
                  strokeDashoffset={seg.offset}
                  strokeLinecap="butt"
                  className="transition-all duration-200 cursor-pointer"
                  onMouseEnter={() => setHoveredId(seg.programId)}
                  onMouseLeave={() => setHoveredId(null)}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-4 text-center">
              <span className="text-2xl font-bold font-mono tabular-nums text-[#2A0E29] dark:text-[#F4EDF4]">
                {activeItem ? `${activeItem.percentage}%` : totalSessions}
              </span>
              <span className="text-[11px] text-[#6B5A6B] dark:text-[#A996AA] truncate max-w-[110px]">
                {activeItem ? activeItem.programName : 'Total Sesi'}
              </span>
            </div>
          </div>

          <ul className="w-full space-y-2.5">
            {data.map((item) => (
              <li
                key={item.programId}
                onMouseEnter={() => setHoveredId(item.programId)}
                onMouseLeave={() => setHoveredId(null)}
                className="flex items-center justify-between gap-3 py-1.5 px-2.5 rounded-lg hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] transition-colors cursor-default"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-3 h-3 rounded-sm shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-sm text-[#2A192A] dark:text-[#EAE0EA] truncate">
                    {item.programName}
                  </span>
                </div>
                <span className="text-sm font-semibold font-mono tabular-nums text-[#2A0E29] dark:text-[#F4EDF4] shrink-0">
                  {item.percentage}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ProgramBarChart({ data }: { data: ProgramChartItem[] }) {
  const maxStudents = Math.max(1, ...data.map((d) => d.studentCount));
  const yTicks = [0, Math.ceil(maxStudents / 2), maxStudents];

  return (
    <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-6">
      <div className="flex items-baseline justify-between gap-4 mb-5">
        <div>
          <h3 className="text-lg font-semibold text-[#2A0E29] dark:text-[#F4EDF4]">
            Jumlah Siswa per Program
          </h3>
          <p className="text-xs text-[#6B5A6B] dark:text-[#A996AA] mt-0.5">
            Siswa aktif yang mengikuti tiap program bulan ini
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-[#6B5A6B] dark:text-[#A996AA]">
          {data.length} program
        </span>
      </div>

      <div className="relative pt-4 pb-2">
        {/* Horizontal guide lines */}
        <div className="relative h-52 flex items-end gap-4 sm:gap-6 px-2 border-b border-[#E9DCE8] dark:border-[#2F2135]">
          <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
            {yTicks
              .slice()
              .reverse()
              .map((tick, idx) => (
                <div
                  key={`${tick}-${idx}`}
                  className="w-full border-t border-dashed border-[#EFE5EE] dark:border-[#2A1D2E] flex items-center"
                >
                  <span className="-mt-4 text-[10px] font-mono tabular-nums text-[#8A778A] dark:text-[#8E7C90]">
                    {tick}
                  </span>
                </div>
              ))}
          </div>

          {data.map((item) => {
            const heightPct =
              item.studentCount > 0
                ? Math.max(12, Math.round((item.studentCount / maxStudents) * 100))
                : 4;
            return (
              <div
                key={item.programId}
                className="relative z-10 flex-1 flex flex-col items-center justify-end h-full group"
              >
                <span className="mb-1.5 text-xs font-semibold font-mono tabular-nums text-[#2A0E29] dark:text-[#F4EDF4]">
                  {item.studentCount}
                </span>
                <div
                  className="w-full max-w-[84px] rounded-t-lg transition-all duration-300 group-hover:opacity-90"
                  style={{
                    height: `${heightPct}%`,
                    backgroundColor:
                      item.studentCount > 0 ? item.color : 'rgba(196, 46, 138, 0.16)',
                  }}
                  title={`${item.programName}: ${item.studentCount} siswa (${item.sessionCount} sesi)`}
                />
              </div>
            );
          })}
        </div>

        <div className="flex items-start gap-4 sm:gap-6 px-2 mt-2.5">
          {data.map((item) => (
            <div key={item.programId} className="flex-1 text-center min-w-0">
              <span className="block text-xs font-medium text-[#5E4D5E] dark:text-[#C4B2C5] truncate">
                {item.programName.replace(/^Les\s+/i, '')}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

interface DailyTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: DailyAttendancePoint; value: number }>;
}

function DailyTrendTooltip({ active, payload }: DailyTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="rounded-lg border border-[#E9DCE8] dark:border-[#3A2840] bg-white dark:bg-[#241928] px-3 py-2 shadow-md text-xs">
      <div className="font-medium text-[#2A0E29] dark:text-[#F4EDF4]">
        {formatIndonesianDate(point.date)}
        {point.isToday ? ' (Hari Ini)' : ''}
      </div>
      <div className="mt-1 flex items-center gap-2 text-[#5E4D5E] dark:text-[#C4B2C5]">
        <span
          className="w-2.5 h-2.5 rounded-sm shrink-0"
          style={{ backgroundColor: point.isToday ? '#6D1267' : '#C42E8A' }}
        />
        <span>Kehadiran:</span>
        <strong className="font-mono tabular-nums text-[#2A0E29] dark:text-[#F4EDF4]">
          {point.sessions} sesi
        </strong>
      </div>
    </div>
  );
}

export function DailyAttendanceTrendChart({
  data,
}: {
  data: DailyAttendancePoint[];
}) {
  const totalSessions = data.reduce((sum, item) => sum + item.sessions, 0);
  const maxSessions = Math.max(0, ...data.map((d) => d.sessions));

  return (
    <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-6">
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 mb-5">
        <div>
          <h3 className="text-lg font-semibold text-[#2A0E29] dark:text-[#F4EDF4]">
            Tren Kehadiran Harian (30 Hari Terakhir)
          </h3>
          <p className="text-xs text-[#6B5A6B] dark:text-[#A996AA] mt-0.5">
            Jumlah sesi absensi tatap muka per hari selama satu bulan terakhir
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-[#6B5A6B] dark:text-[#A996AA]">
          <span>{totalSessions} sesi total</span>
          <span>Puncak: {maxSessions}/hari</span>
        </div>
      </div>

      <div className="h-64 sm:h-72 w-full text-[#7D6B7E] dark:text-[#9D8B9E]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 8, left: -18, bottom: 4 }}
            barCategoryGap="20%"
          >
            <CartesianGrid
              vertical={false}
              stroke="currentColor"
              strokeOpacity={0.16}
              strokeDasharray="3 3"
            />
            <XAxis
              dataKey="label"
              tick={{ fill: 'currentColor', fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: 'currentColor', strokeOpacity: 0.2 }}
              interval="preserveStartEnd"
              minTickGap={22}
            />
            <YAxis
              allowDecimals={false}
              domain={[0, (dataMax: number) => Math.max(4, dataMax + 1)]}
              tick={{ fill: 'currentColor', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              content={<DailyTrendTooltip />}
              cursor={{ fill: 'rgba(196, 46, 138, 0.08)' }}
            />
            <Bar
              dataKey="sessions"
              name="Sesi Absensi"
              radius={[5, 5, 0, 0]}
              maxBarSize={24}
            >
              {data.map((entry) => (
                <Cell
                  key={entry.date}
                  fill={
                    entry.sessions === 0
                      ? 'rgba(196, 46, 138, 0.16)'
                      : entry.isToday
                        ? '#6D1267'
                        : '#C42E8A'
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B5A6B] dark:text-[#A996AA]">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#C42E8A]" />
            Sesi Harian
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#6D1267]" />
            Hari Ini
          </span>
        </div>
        {totalSessions === 0 && (
          <span>Belum ada sesi presensi tercatat dalam 30 hari terakhir.</span>
        )}
      </div>
    </div>
  );
}

