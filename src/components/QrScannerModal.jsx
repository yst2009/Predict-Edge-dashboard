import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Camera, ImagePlus, QrCode, Sparkles, X } from 'lucide-react';

export default function QrScannerModal({ t, mode = 'factory', onDetected, onClose }) {
  const videoRef = useRef(null);
  const fileInputRef = useRef(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let stream = null;
    let rafId = null;
    let cancelled = false;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(true);
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraActive(true);
        }

        if ('BarcodeDetector' in window) {
          const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
          const scanLoop = async () => {
            if (cancelled || !videoRef.current) return;
            try {
              if (videoRef.current.readyState >= 2) {
                const codes = await detector.detect(videoRef.current);
                if (codes.length > 0 && codes[0].rawValue) {
                  onDetected(codes[0].rawValue);
                  onClose();
                  return;
                }
              }
            } catch {
              // ignore single frame error
            }
            rafId = requestAnimationFrame(scanLoop);
          };
          rafId = requestAnimationFrame(scanLoop);
        }
      } catch {
        if (!cancelled) setCameraError(true);
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) {
        stream.getTracks().forEach((tr) => tr.stop());
      }
    };
  }, [onDetected, onClose]);

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setNotice('');

    if ('BarcodeDetector' in window) {
      try {
        const bitmap = await createImageBitmap(file);
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        const codes = await detector.detect(bitmap);
        bitmap.close?.();
        if (codes.length > 0 && codes[0].rawValue) {
          onDetected(codes[0].rawValue);
          onClose();
          return;
        }
      } catch {
        // fall through to notice
      }
    }
    setNotice(t.qrNoCodeFound);
  };

  const handleSimulateScan = () => {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const code =
      mode === 'factory'
        ? `https://edge.predictedge.io/unit/PE-FAC-${rand}`
        : `PE-SENS-${rand}`;
    onDetected(code);
    onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#111827]"
      >
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
              <QrCode className="h-4 w-4" />
            </span>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t.qrScannerTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mb-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {t.qrScannerSubtitle}
        </p>

        {/* Camera Viewport */}
        <div className="relative mb-4 flex aspect-video w-full items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 dark:border-slate-800">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
          />

          {cameraActive && (
            <>
              <div className="pointer-events-none absolute inset-6 rounded-xl border-2 border-cyan-400/80 shadow-[0_0_25px_rgba(6,182,212,0.35)]" />
              <span className="pointer-events-none absolute bottom-2 rounded-full bg-slate-950/75 px-3 py-1 text-[11px] font-medium text-cyan-300">
                {t.qrScanningLive}
              </span>
            </>
          )}

          {!cameraActive && (
            <div className="flex flex-col items-center gap-2 px-4 text-center text-slate-300">
              <Camera className="h-8 w-8 text-cyan-400" />
              <p className="text-xs leading-relaxed text-slate-400">
                {cameraError ? t.qrCameraUnavailable : t.qrScanningLive}
              </p>
            </div>
          )}
        </div>

        {notice && (
          <div className="mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-600 dark:text-amber-300">
            {notice}
          </div>
        )}

        <div className="flex flex-col gap-2.5 sm:flex-row">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:border-cyan-500/50 hover:text-cyan-600 dark:border-slate-700 dark:bg-[#0B1120] dark:text-slate-200 dark:hover:text-cyan-400"
          >
            <ImagePlus className="h-4 w-4" />
            <span>{t.qrUploadImage}</span>
          </button>

          <button
            type="button"
            onClick={handleSimulateScan}
            className="inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-md shadow-cyan-500/20 transition-all hover:from-cyan-400 hover:to-sky-500"
          >
            <Sparkles className="h-4 w-4" />
            <span>{t.qrInstantDetect}</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
