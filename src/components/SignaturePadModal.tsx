import { RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

interface SignaturePadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (dataUrl: string) => void;
}

export function SignaturePadModal({
  isOpen,
  onClose,
  onSave,
}: SignaturePadModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setHasStroke(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1E1420';
  }, [isOpen]);

  if (!isOpen) return null;

  const getCoords = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasStroke(true);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;
    onSave(canvas.toDataURL('image/png'));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sig-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E9DCE8] dark:border-[#34233B] bg-white dark:bg-[#1B131E] p-6 shadow-xl">
        <div className="flex items-center justify-between gap-4 mb-3">
          <div>
            <h2
              id="sig-modal-title"
              className="text-lg font-bold text-[#2A0E29] dark:text-[#F4EDF4]"
            >
              Gambar Tanda Tangan / Paraf
            </h2>
            <p className="text-xs text-[#6B5A6B] dark:text-[#A996AA]">
              Gunakan mouse atau jari untuk membuat tanda tangan pengelola
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel tanda tangan"
            className="p-2 rounded-lg text-[#6B5A6B] hover:bg-[#F5ECF4] dark:text-[#A996AA] dark:hover:bg-[#2A1D2E] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl border border-dashed border-[#D3BCD2] bg-white overflow-hidden mb-4">
          <canvas
            ref={canvasRef}
            width={440}
            height={220}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-48 touch-none cursor-crosshair"
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={clearCanvas}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#E2D3E1] dark:border-[#3A2840] text-[#5E4D5E] dark:text-[#C4B2C5] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Ulangi
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-lg text-[#6B5A6B] dark:text-[#A996AA] hover:bg-[#FAF5FA] dark:hover:bg-[#251A29] cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!hasStroke}
              onClick={handleSave}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#6D1267] text-white hover:bg-[#570D52] disabled:opacity-45 cursor-pointer"
            >
              Gunakan Tanda Tangan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
