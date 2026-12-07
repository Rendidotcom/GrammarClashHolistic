import { useState, FormEvent } from 'react';
import { User } from 'firebase/auth';
import { DriveSpreadsheetInfo } from '../types/game';
import { GoogleSignInButton } from './GoogleSignInButton';
import { RyuAvatar, KenAvatar } from './FighterAvatars';

interface LoginGateProps {
  googleUser: User | null;
  hasToken: boolean;
  spreadsheetInfo: DriveSpreadsheetInfo | null;
  driveError: string | null;
  isBusy: boolean;
  initialPersonalId: string;
  initialPlayerName: string;
  onGoogleSignIn: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  onEnterWithDrive: (personalId: string, playerName: string) => void;
  onEnterLocal: (personalId: string, playerName: string) => void;
  onOpenAdminPanel: () => void;
}

export function LoginGate({
  googleUser,
  hasToken,
  spreadsheetInfo,
  driveError,
  isBusy,
  initialPersonalId,
  initialPlayerName,
  onGoogleSignIn,
  onGoogleLogout,
  onEnterWithDrive,
  onEnterLocal,
  onOpenAdminPanel,
}: LoginGateProps) {
  const [personalId, setPersonalId] = useState(initialPersonalId);
  const [playerName, setPlayerName] = useState(initialPlayerName);
  const [formError, setFormError] = useState<string | null>(null);

  const validateId = (): string | null => {
    const clean = personalId.trim();
    if (clean.length < 2) {
      setFormError('Masukkan Personal ID minimal 2 karakter (contoh: NIS atau Kode Siswa).');
      return null;
    }
    setFormError(null);
    return clean;
  };

  const handleDriveSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = validateId();
    if (!clean) return;
    onEnterWithDrive(clean, playerName.trim() || clean);
  };

  const handleLocalEntry = () => {
    const clean = validateId();
    if (!clean) return;
    onEnterLocal(clean, playerName.trim() || clean);
  };

  return (
    <section className="login-gate-card" aria-label="Login Personal ID Pemain">
      <div className="login-hero-row">
        <div className="avatar-frame p1-frame" aria-hidden="true">
          <RyuAvatar />
        </div>
        <div className="login-hero-text">
          <span className="kicker">GERBANG MASUK ARENA • ENGLISH GRADE SEVEN</span>
          <h2 className="login-heading">Masuk dengan Personal ID Anda</h2>
          <p className="login-sub">
            Setiap sesi login dan pencapaian Anda otomatis dicatat pada Dashboard Personal serta
            disinkronkan dengan sistem penyimpanan cloud.
          </p>
        </div>
        <div className="avatar-frame p2-frame" aria-hidden="true">
          <KenAvatar />
        </div>
      </div>

      <form className="login-form-grid" onSubmit={handleDriveSubmit}>
        <div className="field-group">
          <label htmlFor="login-personal-id" className="field-label">
            Personal ID (Wajib)
          </label>
          <input
            id="login-personal-id"
            type="text"
            className="arcade-input"
            placeholder="Contoh: 7A-014 atau RENDI-01"
            value={personalId}
            onChange={(e) => setPersonalId(e.target.value)}
            maxLength={40}
            required
          />
        </div>

        <div className="field-group">
          <label htmlFor="login-player-name" className="field-label">
            Nama Pemain / Kelas (Opsional)
          </label>
          <input
            id="login-player-name"
            type="text"
            className="arcade-input"
            placeholder="Contoh: Nadia (VII-A)"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            maxLength={50}
          />
        </div>

        <div className="drive-connect-box">
          <div className="drive-connect-info">
            <span className="field-label">Sinkronisasi Akun Google</span>
            {googleUser && hasToken ? (
              <div className="drive-account-badge">
                <span className="status-pill is-ok">TERHUBUNG</span>
                <span>{googleUser.email || googleUser.displayName}</span>
                <span className="muted-note">
                  {spreadsheetInfo
                    ? 'Pencatatan cloud siap digunakan.'
                    : 'Pencatatan cloud akan disiapkan saat Anda masuk.'}
                </span>
              </div>
            ) : (
              <span className="muted-note">
                Hubungkan akun Google Anda untuk mencatat riwayat Personal ID ke cloud dan memuat soal terbaru dari Admin.
              </span>
            )}
          </div>

          <div className="drive-auth-actions">
            {!googleUser || !hasToken ? (
              <GoogleSignInButton onClick={onGoogleSignIn} disabled={isBusy} />
            ) : (
              <button
                type="button"
                className="btn-arcade"
                onClick={onGoogleLogout}
                disabled={isBusy}
              >
                Ganti Akun Google
              </button>
            )}
          </div>
        </div>

        {(formError || driveError) && (
          <div className="fetch-feedback is-warn" role="alert">
            {formError || driveError}
          </div>
        )}

        <div className="login-submit-row">
          {googleUser && hasToken && (
            <button type="submit" className="btn-arcade is-primary" disabled={isBusy}>
              {isBusy ? 'Memproses…' : 'Masuk Arena & Catat Sesi'}
            </button>
          )}
          <button
            type="button"
            className="btn-arcade"
            onClick={handleLocalEntry}
            disabled={isBusy}
          >
            {googleUser && hasToken ? 'Masuk Tanpa Sinkron Cloud' : 'Masuk Mode Lokal (Offline)'}
          </button>
          <button
            type="button"
            className="btn-arcade is-active"
            onClick={onOpenAdminPanel}
            disabled={isBusy}
          >
            Panel Admin
          </button>
        </div>
      </form>
    </section>
  );
}
