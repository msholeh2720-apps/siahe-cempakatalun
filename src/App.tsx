import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  Banknote,
  CalendarCheck2,
  CheckCircle2,
  ClipboardList,
  Cloud,
  Copy,
  Home,
  KeyRound,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AbsensiView } from './components/AbsensiView';
import { DashboardView } from './components/DashboardView';
import { HonorGuruView } from './components/HonorGuruView';
import { PengaturanView } from './components/PengaturanView';
import { PinLoginModal } from './components/PinLoginModal';
import { ProgresSiswaView } from './components/ProgresSiswaView';
import { RekapPresensiView } from './components/RekapPresensiView';
import { auth, googleProvider } from './firebase';
import {
  DEFAULT_INSTITUTION,
  checkIsCloudAdmin,
  createAttendanceCloud,
  deleteAttendanceCloud,
  deleteMonthAttendanceCloud,
  fetchAdminSecurityDoc,
  resetAdminPinToDefaultCloud,
  subscribeWorkspace,
  syncUserProfileAndSeedIfNeeded,
  updateAttendanceCloud,
  verifyPinClient,
} from './services/firestoreService';
import type {
  StoredInstitutionDoc,
  StoredSecurityDoc,
  StoredTeacherDoc,
} from './services/firestoreService';
import type {
  AttendanceRecord,
  AuthUser,
  DailyAttendancePoint,
  DashboardBootstrap,
  PageId,
  Program,
  ProgramChartItem,
  Student,
} from './types';
import { getTodayIsoDate, isSafeDisplayImage } from './utils/format';

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ahe_theme') === 'dark';
    } catch {
      return false;
    }
  });

  // Sidebar & Drawer
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Firebase Auth state
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isCloudAdmin, setIsCloudAdmin] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [cloudConnecting, setCloudConnecting] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [awaitingAdminApproval, setAwaitingAdminApproval] = useState(false);

  // PIN Workspace Role (held strictly in React memory)
  const [pinUser, setPinUser] = useState<AuthUser | null>(null);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  // Navigation
  const [activePage, setActivePage] = useState<PageId>('dashboard');

  // Firestore Live State
  const [institutionDoc, setInstitutionDoc] =
    useState<StoredInstitutionDoc | null>(null);
  const [securityDoc, setSecurityDoc] = useState<StoredSecurityDoc | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [teachers, setTeachers] = useState<StoredTeacherDoc[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [dataLoading, setDataLoading] = useState(false);

  // Centered Green Notification
  const [centerNotice, setCenterNotice] = useState<{
    id: number;
    message: string;
  } | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showCenterNotice = useCallback((message: string) => {
    if (noticeTimerRef.current) {
      window.clearTimeout(noticeTimerRef.current);
    }
    const id = Date.now();
    setCenterNotice({ id, message });
    noticeTimerRef.current = window.setTimeout(() => {
      setCenterNotice((curr) => (curr?.id === id ? null : curr));
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  // Apply dark mode class
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('ahe_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  }, [darkMode]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAwaitingAdminApproval(false);
      setCloudError(null);

      if (!user) {
        setFirebaseUser(null);
        setIsCloudAdmin(false);
        setCloudSynced(false);
        setPinUser(null);
        setInstitutionDoc(null);
        setSecurityDoc(null);
        setStudents([]);
        setPrograms([]);
        setTeachers([]);
        setAttendance([]);
        setAuthReady(true);
        setDataLoading(false);
        return;
      }

      setCloudSynced(false);
      setFirebaseUser(user);
      setDataLoading(true);
      try {
        const adminStatus = await checkIsCloudAdmin(user);
        setIsCloudAdmin(adminStatus);
        await syncUserProfileAndSeedIfNeeded(user, adminStatus);
        setCloudSynced(true);
      } catch (err) {
        let readable =
          err instanceof Error ? err.message : 'Gagal menyinkronkan profil.';
        try {
          const parsed = JSON.parse(readable) as { error?: string };
          if (parsed.error) readable = parsed.error;
        } catch {
          // Keep original string
        }
        setCloudError(readable);
        setCloudSynced(true);
      } finally {
        setAuthReady(true);
        setDataLoading(false);
      }
    });

    return () => unsub();
  }, []);

  // Attach Firestore real-time onSnapshot listeners ONLY after Auth & sync finish
  useEffect(() => {
    if (!authReady || !firebaseUser || !cloudSynced) return;

    setDataLoading(true);
    const unsub = subscribeWorkspace({
      user: firebaseUser,
      isCloudAdmin,
      onInstitution: (inst) => {
        setInstitutionDoc(inst);
        setDataLoading(false);
      },
      onSecurity: (sec) => {
        setSecurityDoc(sec);
      },
      onStudents: (list) => {
        setStudents(list);
        setDataLoading(false);
      },
      onPrograms: (list) => {
        setPrograms(list);
      },
      onTeachers: (list) => {
        setTeachers(list);
      },
      onAttendance: (list) => {
        setAttendance(list);
      },
      onPermissionDenied: () => {
        setAwaitingAdminApproval(true);
        setDataLoading(false);
      },
    });

    return () => unsub();
  }, [authReady, firebaseUser, isCloudAdmin, cloudSynced]);

  // Redirect off Admin-only pages if logged out or switched to Guru
  useEffect(() => {
    const adminPages: PageId[] = ['rekap', 'honor', 'pengaturan'];
    if (adminPages.includes(activePage) && pinUser?.role !== 'admin') {
      setActivePage('dashboard');
    }
  }, [pinUser, activePage]);

  const handleConnectGoogle = async (openPinAfter = false) => {
    if (cloudConnecting) return;
    setCloudConnecting(true);
    setCloudError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      if (openPinAfter) {
        setLoginModalOpen(true);
      }
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const msg =
        err instanceof Error ? err.message : 'Gagal masuk dengan Google.';

      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        msg.includes('popup-closed-by-user') ||
        msg.includes('cancelled-popup-request')
      ) {
        // User intentionally closed popup
      } else if (
        code === 'auth/popup-blocked' ||
        msg.includes('popup-blocked')
      ) {
        setCloudError(
          'Popup login Google diblokir oleh browser. Mohon izinkan popup untuk situs ini lalu klik Hubungkan Cloud lagi.'
        );
      } else if (
        code === 'auth/unauthorized-domain' ||
        msg.includes('unauthorized-domain')
      ) {
        setCloudError(
          `Domain (${window.location.hostname}) belum terdaftar di Firebase Authorized Domains.`
        );
      } else {
        setCloudError(msg);
      }
    } finally {
      setCloudConnecting(false);
    }
  };

  const handleOpenPinOrGoogle = () => {
    if (!firebaseUser) {
      void handleConnectGoogle(true);
      return;
    }
    setLoginModalOpen(true);
  };

  const handleResetAdminPin = async (): Promise<string | null> => {
    if (!firebaseUser || !isCloudAdmin) {
      return 'Hanya akun Cloud Admin yang dapat menyetel ulang PIN Admin.';
    }
    try {
      const nextSec = await resetAdminPinToDefaultCloud();
      setSecurityDoc(nextSec);
      return null;
    } catch (err) {
      return err instanceof Error
        ? err.message
        : 'Gagal menyetel ulang PIN Admin.';
    }
  };

  const handlePinLogin = async (pin: string): Promise<string | null> => {
    if (!firebaseUser) {
      return 'Hubungkan akun Google terlebih dahulu.';
    }

    // Check Admin PIN if cloud user is an admin (fetch directly if snapshot hasn't arrived)
    if (isCloudAdmin) {
      let sec = securityDoc;
      if (!sec) {
        try {
          sec = await fetchAdminSecurityDoc();
          if (!sec) {
            sec = await resetAdminPinToDefaultCloud();
          }
          setSecurityDoc(sec);
        } catch {
          // Fall through to teacher check if security doc read failed
        }
      }

      if (sec) {
        const matchesAdmin = await verifyPinClient(
          pin,
          sec.adminPinSalt,
          sec.adminPinHash
        );
        if (matchesAdmin) {
          const ownerName =
            institutionDoc?.ownerName || DEFAULT_INSTITUTION.ownerName;
          setPinUser({
            id: 'admin',
            name: ownerName,
            role: 'admin',
          });
          setLoginModalOpen(false);
          const greetingName = /^(bu|ibu|pak|bapak)\b/i.test(ownerName)
            ? ownerName
            : `Bu ${ownerName}`;
          showCenterNotice(`Selamat Datang ${greetingName}`);
          return null;
        }
      }
    }

    // Check Teachers collection
    for (const t of teachers) {
      const matchesTeacher = await verifyPinClient(pin, t.pinSalt, t.pinHash);
      if (matchesTeacher) {
        setPinUser({
          id: t.id,
          name: t.name,
          role: 'guru',
          teacherId: t.id,
        });
        setLoginModalOpen(false);
        const greetingName = /^(bu|ibu|pak|bapak)\b/i.test(t.name)
          ? t.name
          : `Bu ${t.name}`;
        showCenterNotice(`Selamat Datang ${greetingName}`);
        return null;
      }
    }

    if (!isCloudAdmin && pin === '1234') {
      return `Akun Google (${firebaseUser.email || 'saat ini'}) bukan akun Admin. Klik "Ganti Akun" di atas untuk login dengan akun Google Admin.`;
    }
    if (isCloudAdmin) {
      return 'PIN tidak sesuai. Jika lupa PIN Admin, klik "Setel Ulang PIN Admin ke Default (1234)" di bawah.';
    }
    return 'PIN tidak dikenali. Silakan periksa kembali.';
  };

  const handleLogoutPin = () => {
    setPinUser(null);
    if (['rekap', 'honor', 'pengaturan'].includes(activePage)) {
      setActivePage('dashboard');
    }
  };

  const handleSignOutCloud = async () => {
    setPinUser(null);
    await signOut(auth);
  };

  const activeInstitution = institutionDoc || DEFAULT_INSTITUTION;
  const staffUids = useMemo(() => {
    const base = institutionDoc?.staffUids || [];
    if (firebaseUser && !base.includes(firebaseUser.uid)) {
      return [...base, firebaseUser.uid];
    }
    return base;
  }, [institutionDoc, firebaseUser]);

  // Compute Dashboard Bootstrap dynamically from live Firestore streams
  const dashboardBootstrap: DashboardBootstrap = useMemo(() => {
    const todayDate = getTodayIsoDate();
    const currentMonth = todayDate.slice(0, 7);
    const activeStudents = students.filter((s) => s.active);
    const todayRecords = attendance.filter((a) => a.date === todayDate);
    const monthRecords = attendance.filter((a) =>
      a.date.startsWith(currentMonth)
    );

    const uniqueTodayStudents = new Set(todayRecords.map((a) => a.studentId));
    const uniqueMonthStudents = new Set(monthRecords.map((a) => a.studentId));
    const totalSessionsMonth = monthRecords.length;

    const programDistribution: ProgramChartItem[] = programs.map((prog) => {
      const progMonthRecords = monthRecords.filter(
        (r) => r.programId === prog.id
      );
      const uniqueProgStudents = new Set(
        progMonthRecords.map((r) => r.studentId)
      );
      const percentage =
        totalSessionsMonth > 0
          ? Math.round((progMonthRecords.length / totalSessionsMonth) * 100)
          : 0;
      return {
        programId: prog.id,
        programName: prog.name,
        color: prog.color,
        studentCount: uniqueProgStudents.size,
        sessionCount: progMonthRecords.length,
        percentage,
      };
    });

    // Build 30-day daily attendance session counts ending today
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
    for (const rec of attendance) {
      countsByDate.set(rec.date, (countsByDate.get(rec.date) || 0) + 1);
    }

    const [tYear, tMonth, tDay] = todayDate.split('-').map(Number);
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

    return {
      institution: {
        name: activeInstitution.name,
        unitNumber: activeInstitution.unitNumber,
        ownerName: activeInstitution.ownerName,
        whatsapp: activeInstitution.whatsapp,
        address: activeInstitution.address,
        logoUrl: activeInstitution.logoUrl,
      },
      programs,
      stats: {
        totalStudents: activeStudents.length,
        todayPresentCount: uniqueTodayStudents.size,
        activeStudentsThisMonth: uniqueMonthStudents.size,
        sessionsThisMonth: totalSessionsMonth,
        currentMonth,
        todayDate,
      },
      programDistribution,
      dailyTrend,
    };
  }, [activeInstitution, students, programs, attendance]);

  // Attendance Mutations -> Firestore
  const handleSubmitAttendance = async (payload: {
    date: string;
    studentId: string;
    programId: string;
    level: string;
    poinBacaan: string;
    teacherId: string;
  }): Promise<string | null> => {
    if (!firebaseUser || !pinUser) {
      return 'Silakan masuk dengan Google dan PIN terlebih dahulu.';
    }
    const student = students.find((s) => s.id === payload.studentId);
    const program = programs.find((p) => p.id === payload.programId);
    const effectiveTeacherId =
      pinUser.role === 'guru' ? pinUser.teacherId || '' : payload.teacherId;
    const teacher = teachers.find((t) => t.id === effectiveTeacherId);

    if (!student || !program || !teacher) {
      return 'Siswa, program, atau guru pendamping tidak valid.';
    }
    if (!payload.level.trim() || !payload.poinBacaan.trim()) {
      return 'Level dan Poin Bacaan wajib diisi.';
    }

    try {
      await createAttendanceCloud({
        date: payload.date,
        student,
        program,
        level: payload.level,
        poinBacaan: payload.poinBacaan,
        teacher,
        createdByUid: firebaseUser.uid,
        createdByRole: pinUser.role,
        staffUids,
      });
      showCenterNotice('Data Berhasil Diupdate');
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Gagal menyimpan presensi.';
    }
  };

  const handleUpdateRecord = async (
    id: string,
    payload: {
      date: string;
      studentId: string;
      programId: string;
      level: string;
      poinBacaan: string;
      teacherId: string;
    }
  ): Promise<string | null> => {
    const student = students.find((s) => s.id === payload.studentId);
    const program = programs.find((p) => p.id === payload.programId);
    const teacher = teachers.find((t) => t.id === payload.teacherId);
    if (!student || !program || !teacher) {
      return 'Siswa, program, atau guru pendamping tidak valid.';
    }
    try {
      await updateAttendanceCloud({
        id,
        date: payload.date,
        student,
        program,
        level: payload.level,
        poinBacaan: payload.poinBacaan,
        teacher,
        staffUids,
      });
      showCenterNotice('Data Berhasil Diupdate');
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Gagal memperbarui data.';
    }
  };

  const handleDeleteAttendance = async (id: string): Promise<void> => {
    await deleteAttendanceCloud(id);
    showCenterNotice('Data Berhasil Diupdate');
  };

  const handleDeleteMonth = async (yearMonth: string): Promise<void> => {
    const monthRecords = attendance.filter((a) => a.date.startsWith(yearMonth));
    if (monthRecords.length === 0) return;
    await deleteMonthAttendanceCloud(monthRecords);
    showCenterNotice('Data Berhasil Diupdate');
  };

  const isAdmin = pinUser?.role === 'admin';

  const navItems: Array<{
    id: PageId;
    label: string;
    icon: typeof Home;
    adminOnly?: boolean;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: Home },
    { id: 'absensi', label: 'Absensi', icon: ClipboardList },
    { id: 'progres', label: 'Progres Siswa', icon: TrendingUp },
    {
      id: 'rekap',
      label: 'Rekap Presensi',
      icon: CalendarCheck2,
      adminOnly: true,
    },
    { id: 'honor', label: 'Honor Guru', icon: Banknote, adminOnly: true },
    { id: 'pengaturan', label: 'Pengaturan', icon: Settings, adminOnly: true },
  ];

  // Hide Admin-only features on initial load & Guru view
  const visibleNavItems = navItems.filter((item) => !item.adminOnly || isAdmin);

  const pageTitleMap: Record<PageId, string> = {
    dashboard: 'Dashboard',
    absensi: 'Absensi Siswa',
    progres: 'Progres Belajar Siswa',
    rekap: 'Rekap Presensi',
    honor: 'Honor Guru',
    pengaturan: 'Pengaturan',
  };

  const handleHamburgerClick = () => {
    if (window.innerWidth >= 1024) {
      setDesktopSidebarOpen((prev) => !prev);
    } else {
      setMobileMenuOpen((prev) => !prev);
    }
  };

  const hasLogo = isSafeDisplayImage(activeInstitution.logoUrl);

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#6D1267] dark:bg-[#280927] text-white">
      {/* Brand Lockup */}
      <div className="px-5 py-5 border-b border-white/15 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-full bg-white overflow-hidden shrink-0 flex items-center justify-center border border-white/30">
            {hasLogo && activeInstitution.logoUrl ? (
              <img
                src={activeInstitution.logoUrl}
                alt={activeInstitution.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-sm font-bold text-[#6D1267]">Ahe</span>
            )}
          </div>
          <div className="min-w-0">
            <div className="font-display font-bold text-base leading-tight truncate">
              {activeInstitution.name}
            </div>
            <div className="text-xs text-white/75 font-mono tabular-nums mt-0.5">
              Unit {activeInstitution.unitNumber}
            </div>
          </div>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Tutup menu"
            className="p-2 rounded-lg text-white/80 hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav
        className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto"
        aria-label="Menu Utama"
      >
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActivePage(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-white text-[#6D1267] shadow-xs'
                  : 'text-white/90 hover:bg-white/12'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Sidebar Auth Footer */}
      <div className="px-4 py-4 border-t border-white/15 space-y-2.5">
        {!firebaseUser ? (
          <button
            type="button"
            disabled={cloudConnecting}
            onClick={() => {
              setMobileMenuOpen(false);
              void handleConnectGoogle(true);
            }}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#6D1267] hover:bg-[#FAF5FA] text-sm font-semibold transition-colors cursor-pointer"
          >
            <Cloud className="w-4 h-4" />
            {cloudConnecting ? 'Menghubungkan...' : 'Masuk Google & PIN'}
          </button>
        ) : pinUser ? (
          <div className="space-y-2">
            <div>
              <div className="text-[11px] text-white/70">Masuk sebagai</div>
              <div className="text-sm font-semibold truncate">
                {pinUser.name} ({pinUser.role === 'admin' ? 'Admin' : 'Guru'})
              </div>
              <div className="text-[11px] text-white/65 truncate">
                {firebaseUser.email}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleLogoutPin}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-white/90 hover:bg-white/15 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Ganti PIN
              </button>
              <button
                type="button"
                onClick={() => void handleSignOutCloud()}
                className="px-3 py-2 rounded-lg text-xs font-semibold text-white/75 hover:bg-white/15 transition-colors cursor-pointer"
                title="Keluar akun Google"
              >
                Keluar
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-[11px] text-white/75 truncate">
              Cloud: {firebaseUser.email}
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setLoginModalOpen(true);
              }}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#6D1267] hover:bg-[#FAF5FA] text-sm font-semibold transition-colors cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              Masuk (PIN)
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  void handleConnectGoogle(true);
                }}
                className="flex-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-white/85 hover:bg-white/15 transition-colors cursor-pointer"
              >
                Ganti Akun
              </button>
              <button
                type="button"
                onClick={() => void handleSignOutCloud()}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-white/70 hover:bg-white/15 transition-colors cursor-pointer"
              >
                Keluar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF7FA] dark:bg-[#120D14] text-[#1E1420] dark:text-[#F4EDF4]">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 overflow-hidden ${
          desktopSidebarOpen ? 'w-64' : 'w-0'
        }`}
        aria-hidden={!desktopSidebarOpen}
      >
        <div className="w-64 h-screen sticky top-0">
          {renderSidebarContent(false)}
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 border-b border-[#E9DCE8] dark:border-[#2F2135] bg-white/95 dark:bg-[#1B131E]/95 backdrop-blur-xs flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={handleHamburgerClick}
              aria-label="Buka atau tutup menu navigasi"
              className="p-2.5 rounded-xl border border-[#E9DCE8] dark:border-[#34233B] text-[#2A0E29] dark:text-[#F4EDF4] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] transition-colors shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-bold text-[#2A0E29] dark:text-[#F4EDF4] truncate">
              {pageTitleMap[activePage]}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={
                darkMode ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'
              }
              title={darkMode ? 'Mode Terang' : 'Mode Gelap'}
              className="p-2.5 rounded-xl border border-[#E9DCE8] dark:border-[#34233B] text-[#4A3B4B] dark:text-[#EAE0EA] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] transition-colors cursor-pointer"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-[#6D1267]" />
              )}
            </button>

            {!firebaseUser ? (
              <button
                type="button"
                disabled={cloudConnecting}
                onClick={() => void handleConnectGoogle(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#6D1267] hover:bg-[#570D52] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Cloud className="w-4 h-4" />
                <span>
                  {cloudConnecting ? 'Menghubungkan...' : 'Hubungkan Cloud'}
                </span>
              </button>
            ) : pinUser ? (
              <button
                type="button"
                onClick={handleLogoutPin}
                className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E9DCE8] dark:border-[#34233B] text-xs font-semibold text-[#2A0E29] dark:text-[#F4EDF4] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{pinUser.name}</span>
                <span aria-hidden="true">·</span>
                <span className="text-[#6D1267] dark:text-[#E58AC3]">
                  Ganti PIN
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setLoginModalOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#6D1267] hover:bg-[#570D52] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>Masuk PIN</span>
              </button>
            )}
          </div>
        </header>

        {/* Active Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-5">
          {cloudError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs sm:text-sm text-red-800 dark:text-red-200"
            >
              {cloudError}
            </div>
          )}

          {!firebaseUser && authReady && (
            <div className="rounded-xl border border-[#E9DCE8] dark:border-[#34233B] bg-white dark:bg-[#1B131E] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-sm font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
                  Hubungkan Firebase Cloud Firestore
                </div>
                <p className="text-xs text-[#5E4D5E] dark:text-[#B8A5B9] mt-0.5">
                  Masuk dengan akun Google untuk memuat dan menyinkronkan data presensi, siswa, guru, dan honor secara real-time.
                </p>
              </div>
              <button
                type="button"
                disabled={cloudConnecting}
                onClick={() => void handleConnectGoogle(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#6D1267] hover:bg-[#570D52] text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Cloud className="w-4 h-4" />
                {cloudConnecting ? 'Menghubungkan...' : 'Masuk dengan Google'}
              </button>
            </div>
          )}

          {firebaseUser && awaitingAdminApproval && (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-5 space-y-3">
              <div className="text-sm font-bold text-amber-900 dark:text-amber-200">
                Menunggu Izin Akses Unit dari Admin
              </div>
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Akun Google Anda ({firebaseUser.email}) belum ditambahkan ke daftar perangkat unit. Salin UID di bawah ini dan minta Admin menambahkannya di menu Pengaturan → Guru & PIN, atau ganti ke akun Google Admin.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <code className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#1B131E] border border-amber-200 dark:border-amber-800 text-xs font-mono">
                  {firebaseUser.uid}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(firebaseUser.uid);
                    showCenterNotice('UID berhasil disalin');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  Salin UID
                </button>
                <button
                  type="button"
                  onClick={() => void handleConnectGoogle(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/40 cursor-pointer"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  Ganti Akun Google
                </button>
              </div>
            </div>
          )}

          {activePage === 'dashboard' && (
            <DashboardView
              data={dashboardBootstrap}
              loading={dataLoading && Boolean(firebaseUser)}
              onNavigateAbsensi={() => setActivePage('absensi')}
            />
          )}

          {activePage === 'absensi' && (
            <AbsensiView
              authUser={pinUser}
              students={students}
              programs={programs}
              teachers={teachers}
              attendance={attendance}
              onOpenLogin={handleOpenPinOrGoogle}
              onSubmitAttendance={handleSubmitAttendance}
              onDeleteAttendance={handleDeleteAttendance}
            />
          )}

          {activePage === 'progres' && (
            <ProgresSiswaView
              authUser={pinUser}
              students={students}
              programs={programs}
              attendance={attendance}
              onOpenLogin={handleOpenPinOrGoogle}
            />
          )}

          {activePage === 'rekap' && isAdmin && (
            <RekapPresensiView
              attendance={attendance}
              students={students}
              programs={programs}
              teachers={teachers}
              institution={dashboardBootstrap.institution}
              onUpdateRecord={handleUpdateRecord}
              onDeleteRecord={handleDeleteAttendance}
              onDeleteMonth={handleDeleteMonth}
            />
          )}

          {activePage === 'honor' && isAdmin && (
            <HonorGuruView
              attendance={attendance}
              teachers={teachers}
              institution={activeInstitution}
            />
          )}

          {activePage === 'pengaturan' && isAdmin && firebaseUser && (
            <PengaturanView
              institution={activeInstitution}
              students={students}
              programs={programs}
              teachers={teachers}
              staffUids={staffUids}
              currentUid={firebaseUser.uid}
              onNotifyUpdate={() => showCenterNotice('Data Berhasil Diupdate')}
            />
          )}
        </main>
      </div>

      {/* Centered Green Notification Banner */}
      {centerNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none p-4"
        >
          <div className="pointer-events-auto max-w-md rounded-2xl bg-emerald-600 text-white px-6 py-4 shadow-2xl border border-emerald-400/50 flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 shrink-0 text-white" />
            <span className="text-sm sm:text-base font-bold tracking-tight">
              {centerNotice.message}
            </span>
            <button
              type="button"
              onClick={() => setCenterNotice(null)}
              aria-label="Tutup notifikasi"
              className="ml-2 p-1 rounded-lg text-white/80 hover:text-white hover:bg-emerald-700/60 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <PinLoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onSuccess={handlePinLogin}
        cloudEmail={firebaseUser?.email ?? null}
        isCloudAdmin={isCloudAdmin}
        cloudSyncing={Boolean(firebaseUser) && !cloudSynced}
        onSwitchGoogle={() => void handleConnectGoogle(true)}
        onResetAdminPin={handleResetAdminPin}
      />
    </div>
  );
}
