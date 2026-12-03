export type UserRole = 'admin' | 'guru';

export type PageId =
  | 'dashboard'
  | 'absensi'
  | 'progres'
  | 'rekap'
  | 'honor'
  | 'pengaturan';

export interface AuthUser {
  id: string;
  name: string;
  role: UserRole;
  teacherId?: string;
}

export interface Student {
  id: string;
  name: string;
  active: boolean;
  createdAt: string;
}

export interface Program {
  id: string;
  name: string;
  color: string;
}

export interface Teacher {
  id: string;
  name: string;
  hasPin?: boolean;
}

export interface AttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD
  studentId: string;
  studentName: string;
  programId: string;
  programName: string;
  level: string;
  poinBacaan: string;
  teacherId: string;
  teacherName: string;
  createdByRole: UserRole;
  createdAt: string;
}

export interface InstitutionPublic {
  name: string;
  unitNumber: string;
  ownerName: string;
  whatsapp: string;
  address: string;
  logoUrl: string;
}

export interface InstitutionSettings extends InstitutionPublic {
  honorPerChild: number;
  transportPerDay: number;
  signatureUrl: string;
  stampUrl: string;
}

export interface ProgramChartItem {
  programId: string;
  programName: string;
  color: string;
  studentCount: number;
  sessionCount: number;
  percentage: number;
}

export interface DailyAttendancePoint {
  date: string;
  label: string;
  sessions: number;
  isToday?: boolean;
}

export interface DashboardBootstrap {
  institution: InstitutionPublic;
  programs: Program[];
  stats: {
    totalStudents: number;
    todayPresentCount: number;
    activeStudentsThisMonth: number;
    sessionsThisMonth: number;
    currentMonth: string;
    todayDate: string;
  };
  programDistribution: ProgramChartItem[];
  dailyTrend: DailyAttendancePoint[];
}

export interface WorkspacePayload {
  students: Student[];
  programs: Program[];
  teachers: Teacher[];
  attendance: AttendanceRecord[];
}

export interface HonorDailyRow {
  date: string;
  studentCount: number;
  studentNames: string[];
  teachingPay: number;
  transportPay: number;
  totalPay: number;
}

export interface HonorTeacherSummary {
  teacherId: string;
  teacherName: string;
  totalSessions: number;
  totalDays: number;
  totalTeachingPay: number;
  totalTransportPay: number;
  grandTotal: number;
  dailyRows: HonorDailyRow[];
}

export interface HonorReportResponse {
  month: string;
  honorPerChild: number;
  transportPerDay: number;
  institution: InstitutionSettings;
  teachers: HonorTeacherSummary[];
}
