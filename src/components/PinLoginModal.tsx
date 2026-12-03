import { Cloud, Delete, KeyRound, Lock, RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';

interface PinLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (pin: string) => Promise<string | null>;
  cloudEmail?: string | null;
  isCloudAdmin?: boolean;
  cloudSyncing?: boolean;
  onSwitchGoogle?: () => void;
  onResetAdminPin?: () => Promise<string | null>;
}

export function PinLoginModal({
  isOpen,
  onClose,
  onSuccess,
  cloudEmail,
  isCloudAdmin,
  cloudSyncing,
  onSwitchGoogle,
  onResetAdminPin,
}: PinLoginModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resettingPin, setResettingPin] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPin('');
      setError(null);
      setInfo(null);
      setSubmitting(false);
      setResettingPin(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const submitPin = async (value: string) => {
    if (value.length < 4 || submitting || cloudSyncing) return;
    setSubmitting(true);
    setError(null);
    setInfo(null);
    const errMsg = await onSuccess(value);
    if (errMsg) {
      setError(errMsg);
      setSubmitting(false);
    }
  };

  const appendDigit = (digit: string) => {
    if (pin.length >= 8 || submitting) return;
    const next = pin + digit;
    setPin(next);
    setError(null);
    setInfo(null);
  };

  const handleBackspace = () => {
    if (submitting) return;
    setPin((prev) => prev.slice(0, -1));
    setError(null);
  };

  const handleResetPin = async () => {
    if (!onResetAdminPin || resettingPin) return;
    setResettingPin(true);
    setError(null);
    setInfo(null);
    const errMsg = await onResetAdminPin();
    setResettingPin(false);
    if (errMsg) {
      setError(errMsg);
    } else {
      setPin('1234');
      setInfo('PIN Admin berhasil disetel ulang ke 1234. Klik Masuk.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-modal-title"
    >
      <div className="w-full max-w-sm rounded-2xl border border-[#E9DCE8] dark:border-[#34233B] bg-white dark:bg-[#1B131E] p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#6D1267]/10 dark:bg-[#C42E8A]/20 flex items-center justify-center text-[#6D1267] dark:text-[#E891C8]">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h2
                id="pin-modal-title"
                className="text-lg font-bold text-[#2A0E29] dark:text-[#F4EDF4]"
              >
                Masuk dengan PIN
              </h2>
              <p className="text-xs text-[#6B5A6B] dark:text-[#A996AA]">
                Masukkan PIN Guru Pendamping atau Admin
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog PIN"
            className="p-2 rounded-lg text-[#6B5A6B] hover:bg-[#F5ECF4] dark:text-[#A996AA] dark:hover:bg-[#2A1D2E] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cloud connection status */}
        <div className="mb-4 rounded-xl border border-[#EFE5EE] dark:border-[#2F2135] bg-[#FAF7FA] dark:bg-[#140E17] px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 font-semibold text-[#2A0E29] dark:text-[#F4EDF4] truncate">
              <Cloud className="w-3.5 h-3.5 text-[#6D1267] dark:text-[#E58AC3] shrink-0" />
              <span className="truncate">
                {cloudEmail ? cloudEmail : 'Cloud belum terhubung'}
              </span>
            </div>
            <div className="text-[11px] text-[#6B5A6B] dark:text-[#A996AA] mt-0.5">
              {cloudSyncing
                ? 'Menyinkronkan data cloud...'
                : isCloudAdmin
                  ? 'Terverifikasi sebagai Admin Cloud (PIN default: 1234)'
                  : cloudEmail
                    ? 'Akun Guru Pendamping'
                    : 'Hubungkan akun Google terlebih dahulu'}
            </div>
          </div>
          {onSwitchGoogle && (
            <button
              type="button"
              onClick={onSwitchGoogle}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold text-[#6D1267] dark:text-[#E58AC3] hover:bg-[#EFE5EE] dark:hover:bg-[#2A1D2E] shrink-0 cursor-pointer"
            >
              {cloudEmail ? 'Ganti Akun' : 'Hubungkan'}
            </button>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitPin(pin);
          }}
        >
          <div className="mb-4">
            <label htmlFor="pin-input" className="sr-only">
              PIN Akses
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A778A]" />
              <input
                id="pin-input"
                type="password"
                inputMode="numeric"
                autoFocus
                maxLength={12}
                value={pin}
                onChange={(e) => {
                  setPin(e.target.value.replace(/\D/g, ''));
                  setError(null);
                  setInfo(null);
                }}
                placeholder="Masukkan 4 digit PIN"
                className="w-full pl-10 pr-4 py-3 text-center text-lg tracking-[0.35em] font-mono rounded-xl border border-[#DFCEDE] dark:border-[#3A2840] bg-[#FAF7FA] dark:bg-[#140E17] text-[#2A0E29] dark:text-[#F4EDF4] focus:outline-none focus:ring-2 focus:ring-[#6D1267] dark:focus:ring-[#C42E8A]"
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="mb-4 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2 text-center"
            >
              {error}
            </p>
          )}

          {info && (
            <p
              role="status"
              className="mb-4 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 rounded-lg px-3 py-2 text-center"
            >
              {info}
            </p>
          )}

          {/* Touch-friendly keypad */}
          <div className="grid grid-cols-3 gap-2 mb-4">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => appendDigit(d)}
                className="h-12 rounded-xl border border-[#EDE2EC] dark:border-[#322238] bg-[#FAF7FA] dark:bg-[#231828] text-base font-semibold font-mono text-[#2A0E29] dark:text-[#F4EDF4] hover:bg-[#F2E6F1] dark:hover:bg-[#312138] active:scale-95 transition-all cursor-pointer"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setPin('');
                setError(null);
                setInfo(null);
              }}
              className="h-12 rounded-xl border border-[#EDE2EC] dark:border-[#322238] text-xs font-semibold text-[#6B5A6B] dark:text-[#A996AA] hover:bg-[#F5ECF4] dark:hover:bg-[#2A1D2E] cursor-pointer"
            >
              Hapus
            </button>
            <button
              type="button"
              onClick={() => appendDigit('0')}
              className="h-12 rounded-xl border border-[#EDE2EC] dark:border-[#322238] bg-[#FAF7FA] dark:bg-[#231828] text-base font-semibold font-mono text-[#2A0E29] dark:text-[#F4EDF4] hover:bg-[#F2E6F1] dark:hover:bg-[#312138] active:scale-95 transition-all cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="Hapus satu digit"
              className="h-12 rounded-xl border border-[#EDE2EC] dark:border-[#322238] flex items-center justify-center text-[#6B5A6B] dark:text-[#A996AA] hover:bg-[#F5ECF4] dark:hover:bg-[#2A1D2E] cursor-pointer"
            >
              <Delete className="w-4 h-4" />
            </button>
          </div>

          <button
            type="submit"
            disabled={pin.length < 4 || submitting || Boolean(cloudSyncing)}
            className="w-full py-3 px-4 rounded-xl bg-[#6D1267] hover:bg-[#570D52] disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {cloudSyncing
              ? 'Menyinkronkan Cloud...'
              : submitting
                ? 'Memverifikasi...'
                : 'Masuk'}
          </button>

          {isCloudAdmin && onResetAdminPin && (
            <button
              type="button"
              disabled={resettingPin}
              onClick={() => void handleResetPin()}
              className="mt-3 w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-semibold text-[#6D1267] dark:text-[#E58AC3] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {resettingPin
                ? 'Menyetel ulang PIN...'
                : 'Setel Ulang PIN Admin ke Default (1234)'}
            </button>
          )}
        </form>
      </div>
    </div>
  );
}

