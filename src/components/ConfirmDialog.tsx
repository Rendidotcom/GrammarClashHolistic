import { useState } from 'react';
import { ConfirmDialogRequest } from '../types/game';

interface ConfirmDialogProps {
  request: ConfirmDialogRequest | null;
  onClose: () => void;
}

export function ConfirmDialog({ request, onClose }: ConfirmDialogProps) {
  const [busy, setBusy] = useState(false);

  if (!request) return null;

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await request.onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="modal-card confirm-card">
        <div className="modal-header">
          <span className="kicker">KONFIRMASI SINKRONISASI CLOUD</span>
          <h2 id="confirm-dialog-title" className="modal-title">
            {request.title}
          </h2>
        </div>

        <p className="modal-desc">{request.description}</p>

        <div className="modal-actions">
          <button
            type="button"
            className="btn-arcade"
            onClick={onClose}
            disabled={busy}
          >
            Batal
          </button>
          <button
            type="button"
            className={`btn-arcade ${request.tone === 'danger' ? 'is-primary' : 'is-active'}`}
            onClick={handleConfirm}
            disabled={busy}
          >
            {busy ? 'Memproses…' : request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
