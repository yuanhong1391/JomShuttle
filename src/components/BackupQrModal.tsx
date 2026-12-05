import { X } from 'lucide-react';

interface BackupQrModalProps {
  studentName: string;
  studentId: string;
  assignedSlot: string;
  onClose: () => void;
}

const QR_MATRIX: number[][] = [
  [1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1],
  [1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1],
  [1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1],
  [1, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1],
  [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1],
  [1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0],
  [1, 1, 0, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0],
  [1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 0, 1],
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0],
  [1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1],
  [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0, 1, 0, 0, 1, 0, 1],
  [1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 0, 1, 1, 0, 1, 1, 1, 0, 0],
  [1, 0, 1, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1],
  [1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1],
  [1, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1, 0],
  [1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 0, 1, 1],
];

export function BackupQrModal({
  studentName,
  studentId,
  assignedSlot,
  onClose,
}: BackupQrModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-qr-title"
      className="absolute inset-0 z-40 bg-slate-900/35 backdrop-blur-[2px] flex items-center justify-center p-5"
      onClick={onClose}
    >
      <div
        className="w-full bg-white rounded-2xl border border-slate-200/80 p-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <h2
            id="backup-qr-title"
            className="text-base font-semibold text-slate-900"
          >
            Backup Boarding QR
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Crisp SVG QR Code */}
        <div className="flex flex-col items-center">
          <div className="p-3.5 rounded-2xl bg-white border border-slate-200/90">
            <svg
              viewBox="0 0 21 21"
              className="w-44 h-44 text-slate-900"
              shapeRendering="crispEdges"
              role="img"
              aria-label={`Backup boarding QR for ${studentId}`}
            >
              <rect width="21" height="21" fill="#ffffff" />
              {QR_MATRIX.map((row, y) =>
                row.map((cell, x) =>
                  cell === 1 ? (
                    <rect
                      key={`${x}-${y}`}
                      x={x}
                      y={y}
                      width="1"
                      height="1"
                      fill="#0f172a"
                    />
                  ) : null
                )
              )}
            </svg>
          </div>

          {/* Passenger Summary */}
          <div className="w-full mt-4 rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3 flex items-center justify-between">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {studentName}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">{studentId}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Assigned Slot
              </p>
              <p className="text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                {assignedSlot}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-slate-400 text-center mt-3">
            Use only if you forgot your Student Card (NFC).
          </p>

          <button
            type="button"
            onClick={onClose}
            className="mt-4 w-full h-11 rounded-xl bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white text-sm font-medium transition cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
