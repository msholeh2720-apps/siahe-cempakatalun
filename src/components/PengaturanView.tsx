import {
  CheckCircle2,
  PenTool,
  Plus,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Stamp,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import {
  DEFAULT_LOGO_URL,
  addProgramCloud,
  addStudentCloud,
  addTeacherCloud,
  deleteProgramCloud,
  deleteStudentCloud,
  deleteTeacherCloud,
  saveInstitutionCloud,
  updateAdminPinCloud,
  updateProgramCloud,
  updateStaffUidsAcrossUnit,
  updateStudentCloud,
  updateTeacherCloud,
} from '../services/firestoreService';
import type {
  InstitutionSettings,
  Program,
  Student,
  Teacher,
} from '../types';
import { isSafeDisplayImage } from '../utils/format';
import { generateOfficialStampDataUrl } from '../utils/stampGenerator';
import { SignaturePadModal } from './SignaturePadModal';

type SettingsTab = 'lembaga' | 'logo' | 'siswa' | 'program' | 'guru';

interface PengaturanViewProps {
  institution: InstitutionSettings;
  students: Student[];
  programs: Program[];
  teachers: Teacher[];
  staffUids: string[];
  currentUid: string;
  onNotifyUpdate?: () => void;
}

async function compressImageFile(file: File, maxDim = 480): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Format gambar tidak valid.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/png');
        resolve(dataUrl);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export function PengaturanView({
  institution: liveInstitution,
  students,
  programs,
  teachers,
  staffUids,
  currentUid,
  onNotifyUpdate,
}: PengaturanViewProps) {
  const [tab, setTab] = useState<SettingsTab>('lembaga');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [institution, setInstitution] =
    useState<InstitutionSettings>(liveInstitution);

  useEffect(() => {
    setInstitution(liveInstitution);
  }, [liveInstitution]);

  // Add/Edit inputs
  const [newStudentName, setNewStudentName] = useState('');
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [editingStudentName, setEditingStudentName] = useState('');

  const [newProgramName, setNewProgramName] = useState('');
  const [editingProgramId, setEditingProgramId] = useState<string | null>(null);
  const [editingProgramName, setEditingProgramName] = useState('');

  const [newTeacherName, setNewTeacherName] = useState('');
  const [newTeacherPin, setNewTeacherPin] = useState('');
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [editingTeacherName, setEditingTeacherName] = useState('');
  const [editingTeacherPin, setEditingTeacherPin] = useState('');

  const [newAdminPin, setNewAdminPin] = useState('');
  const [newStaffUid, setNewStaffUid] = useState('');
  const [sigPadOpen, setSigPadOpen] = useState(false);

  const showSuccess = (message: string) => {
    setFeedback({ type: 'success', message });
    onNotifyUpdate?.();
  };
  const showError = (message: string) =>
    setFeedback({ type: 'error', message });

  const effectiveStaffUids =
    staffUids.length > 0 ? staffUids : [currentUid].filter(Boolean);

  const saveInstitution = async (customInst?: InstitutionSettings) => {
    const payload = customInst || institution;
    if (!payload.name.trim() || !payload.unitNumber.trim() || !payload.ownerName.trim()) {
      showError('Nama Lembaga, Nomor Unit, dan Nama Pemilik wajib diisi.');
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await saveInstitutionCloud(payload, effectiveStaffUids);
      showSuccess('Pengaturan lembaga berhasil disimpan ke cloud.');
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleImageFileChange = async (
    field: 'logoUrl' | 'signatureUrl' | 'stampUrl',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      showError('Ukuran file maksimal 3 MB.');
      return;
    }
    try {
      const compressed = await compressImageFile(file, 480);
      if (compressed.length > 380000) {
        showError('Gambar terlalu besar setelah dikompres. Gunakan gambar yang lebih kecil.');
        return;
      }
      setInstitution((prev) => ({ ...prev, [field]: compressed }));
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    }
  };

  const handleResetDefaultLogo = async () => {
    const next = { ...institution, logoUrl: DEFAULT_LOGO_URL };
    setInstitution(next);
    await saveInstitution(next);
  };

  // Students handlers
  const handleAddStudent = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newStudentName.trim();
    if (!clean) return;
    if (students.some((s) => s.name.toLowerCase() === clean.toLowerCase())) {
      showError('Siswa dengan nama tersebut sudah terdaftar.');
      return;
    }
    try {
      await addStudentCloud(clean, effectiveStaffUids);
      setNewStudentName('');
      showSuccess(`Siswa "${clean}" ditambahkan.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Gagal menambah siswa.');
    }
  };

  const handleSaveEditStudent = async (id: string) => {
    const clean = editingStudentName.trim();
    if (!clean) {
      showError('Nama siswa tidak boleh kosong.');
      return;
    }
    try {
      await updateStudentCloud(id, clean);
      setEditingStudentId(null);
      showSuccess('Nama siswa diperbarui.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Gagal mengubah siswa.');
    }
  };

  const handleDeleteStudent = async (id: string) => {
    try {
      await deleteStudentCloud(id);
      showSuccess('Siswa dihapus dari daftar.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Gagal menghapus siswa.');
    }
  };

  // Program handlers
  const handleAddProgram = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newProgramName.trim();
    if (!clean) return;
    if (programs.some((p) => p.name.toLowerCase() === clean.toLowerCase())) {
      showError('Program les sudah ada.');
      return;
    }
    try {
      await addProgramCloud(clean, programs.length, effectiveStaffUids);
      setNewProgramName('');
      showSuccess(`Program "${clean}" ditambahkan.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Gagal menambah program.');
    }
  };

  const handleSaveEditProgram = async (id: string) => {
    const clean = editingProgramName.trim();
    if (!clean) {
      showError('Nama program les tidak boleh kosong.');
      return;
    }
    try {
      await updateProgramCloud(id, clean);
      setEditingProgramId(null);
      showSuccess('Nama program diperbarui.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Gagal mengubah program.');
    }
  };

  const handleDeleteProgram = async (id: string) => {
    if (programs.length <= 1) {
      showError('Minimal harus ada 1 program les aktif.');
      return;
    }
    try {
      await deleteProgramCloud(id);
      showSuccess('Program dihapus.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Gagal menghapus program.');
    }
  };

  // Teacher handlers
  const handleAddTeacher = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = newTeacherName.trim();
    const cleanPin = newTeacherPin.trim();
    if (!cleanName || !/^\d{4,12}$/.test(cleanPin)) {
      showError('Nama guru wajib diisi dan PIN harus 4–12 digit angka.');
      return;
    }
    try {
      await addTeacherCloud(cleanName, cleanPin, effectiveStaffUids);
      setNewTeacherName('');
      setNewTeacherPin('');
      showSuccess(`Guru "${cleanName}" ditambahkan.`);
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Gagal menambah guru.');
    }
  };

  const handleSaveEditTeacher = async (id: string) => {
    const cleanName = editingTeacherName.trim();
    const cleanPin = editingTeacherPin.trim();
    if (!cleanName) {
      showError('Nama guru tidak boleh kosong.');
      return;
    }
    if (cleanPin && !/^\d{4,12}$/.test(cleanPin)) {
      showError('PIN baru harus berupa 4–12 digit angka.');
      return;
    }
    try {
      await updateTeacherCloud({
        id,
        name: cleanName,
        pin: cleanPin || undefined,
      });
      setEditingTeacherId(null);
      setEditingTeacherPin('');
      showSuccess('Data guru & PIN diperbarui.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Gagal memperbarui guru.');
    }
  };

  const handleDeleteTeacher = async (id: string) => {
    if (teachers.length <= 1) {
      showError('Minimal harus ada 1 guru pendamping aktif.');
      return;
    }
    try {
      await deleteTeacherCloud(id);
      showSuccess('Guru dihapus.');
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Gagal menghapus guru.');
    }
  };

  const handleUpdateAdminPin = async (e: FormEvent) => {
    e.preventDefault();
    const clean = newAdminPin.trim();
    if (!/^\d{4,12}$/.test(clean)) {
      showError('PIN Admin harus berupa 4–12 digit angka.');
      return;
    }
    try {
      await updateAdminPinCloud(clean);
      setNewAdminPin('');
      showSuccess('PIN Admin berhasil diperbarui.');
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'Gagal memperbarui PIN Admin.'
      );
    }
  };

  const handleAddStaffUid = async (e: FormEvent) => {
    e.preventDefault();
    const uid = newStaffUid.trim();
    if (!uid || !/^[a-zA-Z0-9_-]{6,128}$/.test(uid)) {
      showError('Format UID Google tidak valid.');
      return;
    }
    if (effectiveStaffUids.includes(uid)) {
      showError('UID ini sudah terdaftar.');
      return;
    }
    try {
      await updateStaffUidsAcrossUnit([...effectiveStaffUids, uid]);
      setNewStaffUid('');
      showSuccess('Akses perangkat guru berhasil ditambahkan.');
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'Gagal menambahkan akses UID.'
      );
    }
  };

  const handleRemoveStaffUid = async (uid: string) => {
    if (uid === currentUid) {
      showError('Tidak dapat menghapus UID akun Anda sendiri.');
      return;
    }
    try {
      await updateStaffUidsAcrossUnit(
        effectiveStaffUids.filter((u) => u !== uid)
      );
      showSuccess('Akses UID guru dihapus.');
    } catch (err) {
      showError(
        err instanceof Error ? err.message : 'Gagal menghapus akses UID.'
      );
    }
  };

  const tabs: Array<{ id: SettingsTab; label: string }> = [
    { id: 'lembaga', label: 'Lembaga & Honor' },
    { id: 'logo', label: 'Logo & Cap' },
    { id: 'siswa', label: 'Siswa' },
    { id: 'program', label: 'Program' },
    { id: 'guru', label: 'Guru & PIN' },
  ];

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-2.5">
          <Settings className="w-6 h-6 text-[#6D1267] dark:text-[#E58AC3]" />
          <h2 className="text-2xl font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
            Pengaturan
          </h2>
        </div>
        <p className="text-sm text-[#6B5A6B] dark:text-[#A996AA] mt-0.5">
          Kelola lembaga, siswa, program les, guru, tarif honor, logo, dan cap lembaga di Firestore.
        </p>
      </div>

      {/* Segmented Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F0E6EF] dark:bg-[#231828]">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setTab(t.id);
              setFeedback(null);
            }}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.id
                ? 'bg-white dark:bg-[#140E17] text-[#2A0E29] dark:text-[#F4EDF4] shadow-xs'
                : 'text-[#6B5A6B] dark:text-[#A996AA] hover:text-[#2A0E29] dark:hover:text-[#F4EDF4]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-sm font-medium flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900'
              : 'bg-red-50 text-red-800 border border-red-200 dark:bg-red-950/40 dark:text-red-200 dark:border-red-900'
          }`}
        >
          {feedback.type === 'success' && (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {/* TAB 1: Lembaga & Honor */}
      {tab === 'lembaga' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveInstitution();
          }}
          className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-6 max-w-4xl space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#4A3B4B] dark:text-[#D1C0D2]">
                Nama Lembaga
              </label>
              <input
                type="text"
                required
                value={institution.name}
                onChange={(e) =>
                  setInstitution({ ...institution, name: e.target.value })
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#4A3B4B] dark:text-[#D1C0D2]">
                Nomor Unit
              </label>
              <input
                type="text"
                required
                value={institution.unitNumber}
                onChange={(e) =>
                  setInstitution({
                    ...institution,
                    unitNumber: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#4A3B4B] dark:text-[#D1C0D2]">
                Nama Pemilik
              </label>
              <input
                type="text"
                required
                value={institution.ownerName}
                onChange={(e) =>
                  setInstitution({
                    ...institution,
                    ownerName: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#4A3B4B] dark:text-[#D1C0D2]">
                WhatsApp
              </label>
              <input
                type="text"
                value={institution.whatsapp}
                onChange={(e) =>
                  setInstitution({ ...institution, whatsapp: e.target.value })
                }
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5 text-[#4A3B4B] dark:text-[#D1C0D2]">
              Alamat
            </label>
            <input
              type="text"
              value={institution.address}
              onChange={(e) =>
                setInstitution({ ...institution, address: e.target.value })
              }
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#4A3B4B] dark:text-[#D1C0D2]">
                Honor per Anak (Rp)
              </label>
              <input
                type="number"
                min={0}
                required
                value={institution.honorPerChild}
                onChange={(e) =>
                  setInstitution({
                    ...institution,
                    honorPerChild: Number(e.target.value) || 0,
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5 text-[#4A3B4B] dark:text-[#D1C0D2]">
                Transport per Hari (Rp)
              </label>
              <input
                type="number"
                min={0}
                required
                value={institution.transportPerDay}
                onChange={(e) =>
                  setInstitution({
                    ...institution,
                    transportPerDay: Number(e.target.value) || 0,
                  })
                }
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
              />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6D1267] hover:bg-[#570D52] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: Logo & Cap */}
      {tab === 'logo' && (
        <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-6 max-w-4xl space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Logo Ahe */}
            <div className="rounded-xl border border-[#EFE5EE] dark:border-[#2F2135] p-5 flex flex-col items-center text-center">
              <h3 className="text-sm font-bold text-[#2A0E29] dark:text-[#F4EDF4] mb-3">
                Logo Ahe
              </h3>
              <div className="w-32 h-32 rounded-xl border border-[#EFE5EE] dark:border-[#34233B] bg-[#FAF7FA] dark:bg-[#140E17] flex items-center justify-center overflow-hidden mb-4">
                {isSafeDisplayImage(institution.logoUrl) ? (
                  <img
                    src={institution.logoUrl}
                    alt="Logo Ahe"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain p-1"
                  />
                ) : (
                  <span className="text-xs text-[#8A778A]">Tidak ada logo</span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#DFCEDE] dark:border-[#3A2840] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Unggah
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => void handleImageFileChange('logoUrl', e)}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void handleResetDefaultLogo()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg text-[#6D1267] dark:text-[#E58AC3] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Bawaan
                </button>
                {institution.logoUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setInstitution({ ...institution, logoUrl: '' })
                    }
                    className="px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>

            {/* Tanda Tangan / Paraf */}
            <div className="rounded-xl border border-[#EFE5EE] dark:border-[#2F2135] p-5 flex flex-col items-center text-center">
              <h3 className="text-sm font-bold text-[#2A0E29] dark:text-[#F4EDF4] mb-3">
                Tanda Tangan / Paraf
              </h3>
              <div className="w-32 h-32 rounded-xl border border-[#EFE5EE] dark:border-[#34233B] bg-white flex items-center justify-center overflow-hidden mb-4">
                {isSafeDisplayImage(institution.signatureUrl) ? (
                  <img
                    src={institution.signatureUrl}
                    alt="Tanda Tangan"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain p-2"
                  />
                ) : (
                  <span className="text-xs text-[#8A778A] px-2">
                    Belum diatur
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#DFCEDE] dark:border-[#3A2840] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Unggah
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) =>
                      void handleImageFileChange('signatureUrl', e)
                    }
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setSigPadOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg text-[#6D1267] dark:text-[#E58AC3] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] cursor-pointer"
                >
                  <PenTool className="w-3.5 h-3.5" />
                  Gambar
                </button>
                {institution.signatureUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setInstitution({ ...institution, signatureUrl: '' })
                    }
                    className="px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>

            {/* Cap / Stempel */}
            <div className="rounded-xl border border-[#EFE5EE] dark:border-[#2F2135] p-5 flex flex-col items-center text-center">
              <h3 className="text-sm font-bold text-[#2A0E29] dark:text-[#F4EDF4] mb-3">
                Cap / Stempel Lembaga
              </h3>
              <div className="w-32 h-32 rounded-xl border border-[#EFE5EE] dark:border-[#34233B] bg-white flex items-center justify-center overflow-hidden mb-4">
                {isSafeDisplayImage(institution.stampUrl) ? (
                  <img
                    src={institution.stampUrl}
                    alt="Cap Stempel"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain p-2"
                  />
                ) : (
                  <span className="text-xs text-[#8A778A] px-2">
                    Belum diatur
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#DFCEDE] dark:border-[#3A2840] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Unggah
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => void handleImageFileChange('stampUrl', e)}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const generated = generateOfficialStampDataUrl(
                      institution.unitNumber
                    );
                    setInstitution({ ...institution, stampUrl: generated });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg text-[#6D1267] dark:text-[#E58AC3] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] cursor-pointer"
                >
                  <Stamp className="w-3.5 h-3.5" />
                  Buat Cap
                </button>
                {institution.stampUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setInstitution({ ...institution, stampUrl: '' })
                    }
                    className="px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveInstitution()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#6D1267] hover:bg-[#570D52] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Logo & Cap'}
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: Siswa */}
      {tab === 'siswa' && (
        <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-6 max-w-3xl space-y-5">
          <form onSubmit={handleAddStudent} className="flex gap-2.5">
            <input
              type="text"
              required
              value={newStudentName}
              onChange={(e) => setNewStudentName(e.target.value)}
              placeholder="Tambah nama siswa baru..."
              className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6D1267] hover:bg-[#570D52] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah
            </button>
          </form>

          <div className="divide-y divide-[#F5EEF4] dark:divide-[#281C2D] border border-[#EFE5EE] dark:border-[#2F2135] rounded-xl overflow-hidden">
            {students.map((s, idx) => (
              <div
                key={s.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF6FA] dark:hover:bg-[#231828]"
              >
                {editingStudentId === s.id ? (
                  <div className="flex-1 flex items-center gap-2">
                    <input
                      type="text"
                      value={editingStudentName}
                      onChange={(e) => setEditingStudentName(e.target.value)}
                      className="flex-1 px-3 py-1.5 text-sm rounded-lg border border-[#DFCEDE] dark:border-[#3A2840] bg-white dark:bg-[#140E17]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveEditStudent(s.id)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#6D1267] text-white cursor-pointer"
                    >
                      Simpan
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingStudentId(null)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-[#6B5A6B] cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs font-mono tabular-nums text-[#8A778A] w-6">
                        {idx + 1}.
                      </span>
                      <span className="text-sm font-semibold text-[#2A0E29] dark:text-[#F4EDF4] truncate">
                        {s.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStudentId(s.id);
                          setEditingStudentName(s.name);
                        }}
                        className="text-xs font-semibold text-[#6D1267] dark:text-[#E58AC3] hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteStudent(s.id)}
                        aria-label={`Hapus ${s.name}`}
                        className="p-1.5 rounded-lg text-[#8A778A] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Program */}
      {tab === 'program' && (
        <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-6 max-w-3xl space-y-5">
          <form onSubmit={handleAddProgram} className="flex gap-2.5">
            <input
              type="text"
              required
              value={newProgramName}
              onChange={(e) => setNewProgramName(e.target.value)}
              placeholder="Tambah program les baru..."
              className="flex-1 px-3.5 py-2.5 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6D1267] hover:bg-[#570D52] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tambah
            </button>
          </form>

          <div className="divide-y divide-[#F5EEF4] dark:divide-[#281C2D] border border-[#EFE5EE] dark:border-[#2F2135] rounded-xl overflow-hidden">
            {programs.map((p) => (
              <div
                key={p.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#FAF6FA] dark:hover:bg-[#231828]"
              >
                {editingProgramId === p.id ? (
                  <div className="flex-1 flex items-center gap-2">
                    <input
                      type="text"
                      value={editingProgramName}
                      onChange={(e) => setEditingProgramName(e.target.value)}
                      className="flex-1 px-3 py-1.5 text-sm rounded-lg border border-[#DFCEDE] dark:border-[#3A2840] bg-white dark:bg-[#140E17]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleSaveEditProgram(p.id)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#6D1267] text-white cursor-pointer"
                    >
                      Simpan
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingProgramId(null)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-[#6B5A6B] cursor-pointer"
                    >
                      Batal
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-3 h-3 rounded-sm shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="text-sm font-semibold text-[#2A0E29] dark:text-[#F4EDF4] truncate">
                        {p.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProgramId(p.id);
                          setEditingProgramName(p.name);
                        }}
                        className="text-xs font-semibold text-[#6D1267] dark:text-[#E58AC3] hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteProgram(p.id)}
                        aria-label={`Hapus ${p.name}`}
                        className="p-1.5 rounded-lg text-[#8A778A] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: Guru & PIN */}
      {tab === 'guru' && (
        <div className="space-y-6 max-w-3xl">
          <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-6 space-y-5">
            <h3 className="text-base font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
              Daftar Guru Pendamping & PIN
            </h3>

            <form
              onSubmit={handleAddTeacher}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5"
            >
              <input
                type="text"
                required
                value={newTeacherName}
                onChange={(e) => setNewTeacherName(e.target.value)}
                placeholder="Nama guru (misal: Bu Sari)"
                className="sm:col-span-6 px-3.5 py-2.5 text-sm rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
              />
              <input
                type="password"
                inputMode="numeric"
                required
                minLength={4}
                maxLength={12}
                value={newTeacherPin}
                onChange={(e) =>
                  setNewTeacherPin(e.target.value.replace(/\D/g, ''))
                }
                placeholder="PIN (4-12 angka)"
                className="sm:col-span-4 px-3.5 py-2.5 text-sm font-mono rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
              />
              <button
                type="submit"
                className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#6D1267] hover:bg-[#570D52] text-white text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Tambah
              </button>
            </form>

            <div className="divide-y divide-[#F5EEF4] dark:divide-[#281C2D] border border-[#EFE5EE] dark:border-[#2F2135] rounded-xl overflow-hidden">
              {teachers.map((t) => (
                <div
                  key={t.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF6FA] dark:hover:bg-[#231828]"
                >
                  {editingTeacherId === t.id ? (
                    <div className="flex-1 flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={editingTeacherName}
                        onChange={(e) => setEditingTeacherName(e.target.value)}
                        placeholder="Nama guru"
                        className="flex-1 min-w-[140px] px-3 py-1.5 text-sm rounded-lg border border-[#DFCEDE] dark:border-[#3A2840] bg-white dark:bg-[#140E17]"
                      />
                      <input
                        type="password"
                        inputMode="numeric"
                        value={editingTeacherPin}
                        onChange={(e) =>
                          setEditingTeacherPin(e.target.value.replace(/\D/g, ''))
                        }
                        placeholder="PIN baru (opsional)"
                        className="w-40 px-3 py-1.5 text-sm font-mono rounded-lg border border-[#DFCEDE] dark:border-[#3A2840] bg-white dark:bg-[#140E17]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveEditTeacher(t.id)}
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#6D1267] text-white cursor-pointer"
                      >
                        Simpan
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTeacherId(null);
                          setEditingTeacherPin('');
                        }}
                        className="px-2.5 py-1.5 text-xs font-semibold text-[#6B5A6B] cursor-pointer"
                      >
                        Batal
                      </button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <div className="text-sm font-semibold text-[#2A0E29] dark:text-[#F4EDF4]">
                          {t.name}
                        </div>
                        <div className="text-xs text-[#6B5A6B] dark:text-[#A996AA] font-mono">
                          PIN aktif tersimpan terenkripsi di Firestore
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTeacherId(t.id);
                            setEditingTeacherName(t.name);
                            setEditingTeacherPin('');
                          }}
                          className="text-xs font-semibold text-[#6D1267] dark:text-[#E58AC3] hover:underline cursor-pointer"
                        >
                          Ubah Nama / PIN
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteTeacher(t.id)}
                          aria-label={`Hapus ${t.name}`}
                          className="p-1.5 rounded-lg text-[#8A778A] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Multi-device Google Account UID Access */}
          <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-[#6D1267] dark:text-[#E58AC3]" />
              <h3 className="text-base font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
                Akses Akun Google Guru (Sinkron Antar Perangkat)
              </h3>
            </div>
            <p className="text-xs text-[#5E4D5E] dark:text-[#B8A5B9]">
              Jika guru pendamping masuk menggunakan akun Google pribadinya sendiri, tempelkan UID Google miliknya di sini agar dapat mengakses presensi unit secara real-time.
            </p>
            <form onSubmit={handleAddStaffUid} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                required
                value={newStaffUid}
                onChange={(e) => setNewStaffUid(e.target.value)}
                placeholder="Tempel UID Akun Google guru..."
                className="flex-1 px-3.5 py-2.5 text-sm font-mono rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-[#6D1267] hover:bg-[#570D52] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Berikan Akses
              </button>
            </form>

            <div className="divide-y divide-[#F5EEF4] dark:divide-[#281C2D] border border-[#EFE5EE] dark:border-[#2F2135] rounded-xl overflow-hidden">
              {effectiveStaffUids.map((uid) => (
                <div
                  key={uid}
                  className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-mono"
                >
                  <span className="truncate text-[#2A0E29] dark:text-[#F4EDF4]">
                    {uid} {uid === currentUid ? '(Akun Anda)' : ''}
                  </span>
                  {uid !== currentUid && (
                    <button
                      type="button"
                      onClick={() => void handleRemoveStaffUid(uid)}
                      className="text-red-600 hover:underline font-sans font-semibold shrink-0 cursor-pointer"
                    >
                      Cabut
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Admin PIN Management */}
          <div className="rounded-xl border border-[#E9DCE8] dark:border-[#2F2135] bg-white dark:bg-[#1B131E] p-6">
            <div className="flex items-center gap-2 mb-2">
              <ShieldCheck className="w-5 h-5 text-[#6D1267] dark:text-[#E58AC3]" />
              <h3 className="text-base font-bold text-[#2A0E29] dark:text-[#F4EDF4]">
                Keamanan PIN Admin
              </h3>
            </div>
            <form
              onSubmit={handleUpdateAdminPin}
              className="flex flex-col sm:flex-row gap-2.5 mt-3"
            >
              <input
                type="password"
                inputMode="numeric"
                required
                minLength={4}
                maxLength={12}
                value={newAdminPin}
                onChange={(e) =>
                  setNewAdminPin(e.target.value.replace(/\D/g, ''))
                }
                placeholder="Masukkan PIN Admin baru (4-12 angka)"
                className="flex-1 px-3.5 py-2.5 text-sm font-mono rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17]"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-[#6D1267] hover:bg-[#570D52] text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Perbarui PIN Admin
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await updateAdminPinCloud('1234');
                    setNewAdminPin('');
                    showSuccess('PIN Admin disetel ulang ke default (1234).');
                  } catch (err) {
                    showError(
                      err instanceof Error
                        ? err.message
                        : 'Gagal menyetel ulang PIN Admin.'
                    );
                  }
                }}
                className="px-4 py-2.5 rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] text-[#6D1267] dark:text-[#E58AC3] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Reset ke 1234
              </button>
            </form>
          </div>
        </div>
      )}

      <SignaturePadModal
        isOpen={sigPadOpen}
        onClose={() => setSigPadOpen(false)}
        onSave={(dataUrl) => {
          setInstitution({ ...institution, signatureUrl: dataUrl });
        }}
      />
    </div>
  );
}
