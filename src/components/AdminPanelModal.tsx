import { ChangeEvent, useEffect, useRef, useState, FormEvent } from 'react';
import { User } from 'firebase/auth';
import {
  ConfirmDialogRequest,
  DriveSpreadsheetInfo,
  LoginLogRecord,
  QuestionItem,
} from '../types/game';
import { FALLBACK_QUESTIONS } from '../data/questions';
import {
  appendQuestionsBatchToSheet,
  appendQuestionToSheet,
  DEFAULT_DRIVE_FOLDER_URL,
  deleteQuestionRowFromSheet,
  fetchLoginLogsFromSheet,
} from '../services/driveSheets';
import {
  downloadExcelTemplate,
  ExcelParseResult,
  parseQuestionsFromExcel,
} from '../services/excelQuestions';
import { getAccessToken } from '../services/googleAuth';
import { serverApiUrl } from '../services/serverApi';
import { GoogleSignInButton } from './GoogleSignInButton';

export type AdminTab = 'add' | 'excel' | 'questions' | 'logs';

interface AdminPanelModalProps {
  isOpen: boolean;
  initialTab?: AdminTab;
  onClose: () => void;
  googleUser: User | null;
  hasToken: boolean;
  spreadsheetInfo: DriveSpreadsheetInfo | null;
  driveQuestions: QuestionItem[];
  onGoogleSignIn: () => Promise<void>;
  onEnsureSpreadsheet: () => Promise<DriveSpreadsheetInfo | null>;
  onRefreshDriveQuestions: (info?: DriveSpreadsheetInfo) => Promise<void>;
  onRequestConfirm: (req: ConfirmDialogRequest) => void;
}

interface AdminStatusResponse {
  configured: boolean;
  needsClaim: boolean;
  usingEnvSecret: boolean;
  authenticated: boolean;
}

export function AdminPanelModal({
  isOpen,
  initialTab = 'add',
  onClose,
  googleUser,
  hasToken,
  spreadsheetInfo,
  driveQuestions,
  onGoogleSignIn,
  onEnsureSpreadsheet,
  onRefreshDriveQuestions,
  onRequestConfirm,
}: AdminPanelModalProps) {
  // In-memory session token ONLY (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [confirmCodeInput, setConfirmCodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [bankFilter, setBankFilter] = useState<'all' | 'drive' | 'local'>('all');
  const [excelResult, setExcelResult] = useState<ExcelParseResult | null>(null);
  const [excelFileName, setExcelFileName] = useState<string>('');
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const [deck, setDeck] = useState('custom');
  const [topic, setTopic] = useState('');
  const [prompt, setPrompt] = useState('');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctIndex, setCorrectIndex] = useState(0);
  const [rationale, setRationale] = useState('');
  const [panelMsg, setPanelMsg] = useState<{ text: string; warn?: boolean } | null>(null);
  const [logs, setLogs] = useState<LoginLogRecord[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const loadStatus = async () => {
      try {
        const res = await fetch(serverApiUrl('/api/admin/status'), {
          headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : {},
        });
        if (!res.ok) return;
        const data = (await res.json()) as AdminStatusResponse;
        if (active) setStatus(data);
      } catch {
        // ignore
      }
    };
    void loadStatus();
    return () => {
      active = false;
    };
  }, [isOpen, adminToken]);

  const handleExcelFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPanelMsg(null);
    setExcelFileName(file.name);
    try {
      const parsed = await parseQuestionsFromExcel(file);
      setExcelResult(parsed);
      if (parsed.valid.length === 0) {
        setPanelMsg({
          text: `Tidak ada soal valid di "${file.name}". Periksa format kolom atau unduh template Excel.`,
          warn: true,
        });
      }
    } catch (err) {
      setPanelMsg({
        text: `Gagal membaca file Excel: ${err instanceof Error ? err.message : 'format tidak didukung'}`,
        warn: true,
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveExcelBatch = () => {
    if (!excelResult || excelResult.valid.length === 0) return;
    const token = getAccessToken();
    if (!token) {
      setPanelMsg({ text: 'Hubungkan akun Google Drive terlebih dahulu untuk menyimpan soal.', warn: true });
      return;
    }

    onRequestConfirm({
      title: `Upload ${excelResult.valid.length} Soal dari Excel ke Drive?`,
      description: `Sebanyak ${excelResult.valid.length} soal dari file "${excelFileName}" akan ditambahkan ke Bank Soal di Google Drive dan langsung tersedia di Arena.`,
      confirmLabel: `Simpan ${excelResult.valid.length} Soal`,
      tone: 'primary',
      onConfirm: async () => {
        const verifyRes = await fetch(serverApiUrl('/api/admin/verify'), {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (!verifyRes.ok) {
          setAdminToken(null);
          setStatus((prev) => (prev ? { ...prev, authenticated: false } : null));
          throw new Error('Sesi admin berakhir. Silakan masukkan kode masuk lagi.');
        }

        const info = spreadsheetInfo || (await onEnsureSpreadsheet());
        if (!info) return;
        const freshToken = getAccessToken();
        if (!freshToken) throw new Error('Token Google Drive tidak tersedia.');

        const count = await appendQuestionsBatchToSheet(
          freshToken,
          info,
          excelResult.valid,
          googleUser?.email || 'Admin'
        );

        await onRefreshDriveQuestions(info);
        setExcelResult(null);
        setExcelFileName('');
        setActiveTab('questions');
        setPanelMsg({ text: `${count} soal dari Excel berhasil disimpan ke Google Drive & dimuat ke arena!` });
      },
    });
  };

  const isAdminVerified = Boolean(status?.authenticated && adminToken);

  useEffect(() => {
    if (!isAdminVerified || !adminToken) return;
    let active = true;
    const syncPool = async () => {
      try {
        await fetch(serverApiUrl('/api/arena/questions'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({ questions: driveQuestions }),
        });
      } catch {
        // non-blocking sync
      }
    };
    if (active) {
      void syncPool();
    }
    return () => {
      active = false;
    };
  }, [isAdminVerified, adminToken, driveQuestions]);

  const handleClaimSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (codeInput.trim().length < 4) {
      setAuthError('Kode masuk guru minimal 4 karakter.');
      return;
    }
    if (codeInput.trim() !== confirmCodeInput.trim()) {
      setAuthError('Konfirmasi kode tidak cocok.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch(serverApiUrl('/api/admin/claim'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codeInput.trim() }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Gagal menyimpan kode masuk guru.');
        return;
      }
      setAdminToken(data.token);
      setStatus({ configured: true, needsClaim: false, usingEnvSecret: false, authenticated: true });
      setCodeInput('');
      setConfirmCodeInput('');
    } catch {
      setAuthError('Tidak dapat terhubung ke server verifikasi.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await fetch(serverApiUrl('/api/admin/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codeInput.trim() }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setAuthError(data.error || 'Kode masuk guru salah.');
        return;
      }
      setAdminToken(data.token);
      setStatus((prev) =>
        prev ? { ...prev, authenticated: true } : { configured: true, needsClaim: false, usingEnvSecret: false, authenticated: true }
      );
      setCodeInput('');
    } catch {
      setAuthError('Tidak dapat terhubung ke server verifikasi.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoadLogs = async () => {
    const token = getAccessToken();
    if (!token) {
      setPanelMsg({ text: 'Hubungkan akun Google terlebih dahulu.', warn: true });
      return;
    }
    setLogsLoading(true);
    setPanelMsg(null);
    try {
      const info = spreadsheetInfo || (await onEnsureSpreadsheet());
      if (!info) return;
      const fetched = await fetchLoginLogsFromSheet(token, info);
      setLogs(fetched);
    } catch (err) {
      setPanelMsg({
        text: `Gagal memuat log login: ${err instanceof Error ? err.message : 'kesalahan jaringan'}`,
        warn: true,
      });
    } finally {
      setLogsLoading(false);
    }
  };

  const handleAddQuestion = (e: FormEvent) => {
    e.preventDefault();
    setPanelMsg(null);
    const token = getAccessToken();
    if (!token) {
      setPanelMsg({ text: 'Silakan masuk dengan Google terlebih dahulu.', warn: true });
      return;
    }
    if (!prompt.trim() || !optA.trim() || !optB.trim() || !optC.trim() || !optD.trim()) {
      setPanelMsg({ text: 'Pertanyaan dan keempat opsi jawaban wajib diisi.', warn: true });
      return;
    }

    onRequestConfirm({
      title: 'Simpan Soal Baru ke Google Sheets?',
      description: `Soal "${prompt.trim().slice(0, 80)}${prompt.trim().length > 80 ? '…' : ''}" akan ditambahkan ke tab Bank_Soal pada spreadsheet di folder Google Drive Anda.`,
      confirmLabel: 'Simpan ke Drive',
      tone: 'primary',
      onConfirm: async () => {
        const verifyRes = await fetch(serverApiUrl('/api/admin/verify'), {
          headers: { Authorization: `Bearer ${adminToken}` },
        });
        if (!verifyRes.ok) {
          setAdminToken(null);
          setStatus((prev) => (prev ? { ...prev, authenticated: false } : null));
          throw new Error('Sesi guru berakhir. Silakan masukkan kode masuk lagi.');
        }

        const info = spreadsheetInfo || (await onEnsureSpreadsheet());
        if (!info) return;
        const freshToken = getAccessToken();
        if (!freshToken) throw new Error('Token Google Drive tidak tersedia.');

        await appendQuestionToSheet(
          freshToken,
          info,
          {
            deck,
            topic: topic.trim() || 'Materi Guru',
            prompt: prompt.trim(),
            options: [optA.trim(), optB.trim(), optC.trim(), optD.trim()],
            correct: correctIndex,
            rationale: rationale.trim() || 'Jawaban sesuai kaidah tata bahasa yang benar.',
          },
          googleUser?.email || 'Guru'
        );

        await onRefreshDriveQuestions(info);
        setPrompt('');
        setTopic('');
        setOptA('');
        setOptB('');
        setOptC('');
        setOptD('');
        setCorrectIndex(0);
        setRationale('');
        setPanelMsg({ text: 'Soal berhasil disimpan ke Google Drive & dimuat ke arena!' });
      },
    });
  };

  const handleDeleteQuestion = (q: QuestionItem) => {
    if (!spreadsheetInfo || !q.rowNumber) return;
    onRequestConfirm({
      title: 'Hapus Soal dari Google Sheets?',
      description: `Soal baris #${q.rowNumber} ("${q.prompt.slice(0, 70)}…") akan dihapus permanen dari tab Bank_Soal di spreadsheet Google Drive Anda.`,
      confirmLabel: 'Hapus Soal',
      tone: 'danger',
      onConfirm: async () => {
        const freshToken = getAccessToken();
        if (!freshToken) throw new Error('Token Google tidak tersedia.');
        await deleteQuestionRowFromSheet(freshToken, spreadsheetInfo, q.rowNumber!);
        await onRefreshDriveQuestions(spreadsheetInfo);
        setPanelMsg({ text: 'Soal berhasil dihapus dari Google Drive.' });
      },
    });
  };

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-panel-title"
    >
      <div className="modal-card admin-modal-card">
        <div className="modal-header-bar">
          <div>
            <span className="kicker">AREA KHUSUS GURU / ADMIN</span>
            <h2 id="admin-panel-title" className="modal-title">
              Panel Input Soal &amp; Rekap Drive
            </h2>
          </div>
          <button type="button" className="btn-arcade" onClick={onClose}>
            Tutup
          </button>
        </div>

        {!isAdminVerified ? (
          <div className="admin-auth-box">
            {status?.needsClaim ? (
              <form className="admin-auth-form" onSubmit={handleClaimSubmit}>
                <p className="modal-desc">
                  Belum ada kode masuk guru yang diatur. Buat <strong>Kode Masuk/Input Guru</strong>{' '}
                  pertama kali agar hanya guru yang dapat menambah atau menghapus soal.
                </p>
                <div className="field-group">
                  <label htmlFor="claim-code" className="field-label">
                    Buat Kode Masuk Baru (min. 4 karakter)
                  </label>
                  <input
                    id="claim-code"
                    type="password"
                    className="arcade-input"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value)}
                    placeholder="Contoh: GURU2026"
                    required
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="claim-code-confirm" className="field-label">
                    Ulangi Kode Masuk
                  </label>
                  <input
                    id="claim-code-confirm"
                    type="password"
                    className="arcade-input"
                    value={confirmCodeInput}
                    onChange={(e) => setConfirmCodeInput(e.target.value)}
                    placeholder="Ketik ulang kode masuk"
                    required
                  />
                </div>
                {authError && <div className="fetch-feedback is-warn">{authError}</div>}
                <button type="submit" className="btn-arcade is-primary" disabled={authBusy}>
                  {authBusy ? 'Menyimpan…' : 'Simpan Kode & Masuk Panel Guru'}
                </button>
              </form>
            ) : (
              <form className="admin-auth-form" onSubmit={handleLoginSubmit}>
                <p className="modal-desc">
                  Masukkan <strong>Kode Masuk/Input Guru</strong> untuk membuka form input soal dan
                  log kehadiran siswa.
                </p>
                <div className="field-group">
                  <label htmlFor="admin-login-code" className="field-label">
                    Kode Masuk / Input Guru
                  </label>
                  <input
                    id="admin-login-code"
                    type="password"
                    className="arcade-input"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value)}
                    placeholder="Masukkan kode masuk guru…"
                    required
                  />
                </div>
                {authError && <div className="fetch-feedback is-warn">{authError}</div>}
                <button type="submit" className="btn-arcade is-primary" disabled={authBusy}>
                  {authBusy ? 'Memverifikasi…' : 'Buka Panel Guru'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="admin-workspace">
            <div className="drive-status-strip">
              <div>
                <span className="field-label">Folder Target Google Drive (Khusus Admin)</span>
                <div className="drive-links-inline">
                  <a
                    href={DEFAULT_DRIVE_FOLDER_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="arcade-link"
                  >
                    Buka Folder Drive
                  </a>
                  {spreadsheetInfo && (
                    <span className="status-pill is-ok">Database Cloud Aktif</span>
                  )}
                </div>
              </div>
              {!googleUser || !hasToken ? (
                <GoogleSignInButton onClick={onGoogleSignIn} label="Hubungkan Google Drive" />
              ) : !spreadsheetInfo ? (
                <button
                  type="button"
                  className="btn-arcade is-active"
                  onClick={() => void onEnsureSpreadsheet()}
                >
                  Siapkan Spreadsheet di Drive
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-arcade"
                  onClick={() => void onRefreshDriveQuestions(spreadsheetInfo)}
                >
                  Sinkronkan Soal ({driveQuestions.length})
                </button>
              )}
            </div>

            <div className="admin-tabs">
              <button
                type="button"
                className={`btn-arcade ${activeTab === 'questions' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('questions')}
              >
                Bank Soal ({driveQuestions.length + FALLBACK_QUESTIONS.length})
              </button>
              <button
                type="button"
                className={`btn-arcade ${activeTab === 'excel' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('excel')}
              >
                Upload Excel (.xlsx)
              </button>
              <button
                type="button"
                className={`btn-arcade ${activeTab === 'add' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('add')}
              >
                + Input Soal Manual
              </button>
              <button
                type="button"
                className={`btn-arcade ${activeTab === 'logs' ? 'is-active' : ''}`}
                onClick={() => {
                  setActiveTab('logs');
                  void handleLoadLogs();
                }}
              >
                Catatan Login Siswa
              </button>
            </div>

            {panelMsg && (
              <div className={`fetch-feedback ${panelMsg.warn ? 'is-warn' : ''}`}>
                {panelMsg.text}
              </div>
            )}

            {activeTab === 'add' && (
              <form className="question-input-form" onSubmit={handleAddQuestion}>
                <div className="form-two-col">
                  <div className="field-group">
                    <label htmlFor="q-deck" className="field-label">
                      Kategori Materi (Deck)
                    </label>
                    <select
                      id="q-deck"
                      className="arcade-select"
                      value={deck}
                      onChange={(e) => setDeck(e.target.value)}
                    >
                      <option value="custom">Soal Tambahan Guru (Custom)</option>
                      <option value="food">Food &amp; Quantifiers (Unit 2)</option>
                      <option value="tech">Tech &amp; Present Continuous (Unit 3)</option>
                      <option value="world">Big World &amp; Comparatives (Unit 4)</option>
                      <option value="reading">Reading &amp; Evaluasi HOTS</option>
                    </select>
                  </div>
                  <div className="field-group">
                    <label htmlFor="q-topic" className="field-label">
                      Label Topik Singkat
                    </label>
                    <input
                      id="q-topic"
                      type="text"
                      className="arcade-input"
                      placeholder="Contoh: Simple Past • Irregular Verbs"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field-group">
                  <label htmlFor="q-prompt" className="field-label">
                    Teks Pertanyaan
                  </label>
                  <textarea
                    id="q-prompt"
                    className="arcade-textarea"
                    rows={3}
                    placeholder="Tulis pertanyaan grammar atau reading di sini…"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    required
                  />
                </div>

                <div className="form-two-col">
                  <div className="field-group">
                    <label htmlFor="q-opt-a" className="field-label">
                      Pilihan A
                    </label>
                    <input
                      id="q-opt-a"
                      type="text"
                      className="arcade-input"
                      value={optA}
                      onChange={(e) => setOptA(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="q-opt-b" className="field-label">
                      Pilihan B
                    </label>
                    <input
                      id="q-opt-b"
                      type="text"
                      className="arcade-input"
                      value={optB}
                      onChange={(e) => setOptB(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="q-opt-c" className="field-label">
                      Pilihan C
                    </label>
                    <input
                      id="q-opt-c"
                      type="text"
                      className="arcade-input"
                      value={optC}
                      onChange={(e) => setOptC(e.target.value)}
                      required
                    />
                  </div>
                  <div className="field-group">
                    <label htmlFor="q-opt-d" className="field-label">
                      Pilihan D
                    </label>
                    <input
                      id="q-opt-d"
                      type="text"
                      className="arcade-input"
                      value={optD}
                      onChange={(e) => setOptD(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="form-two-col">
                  <div className="field-group">
                    <label htmlFor="q-correct" className="field-label">
                      Kunci Jawaban Benar
                    </label>
                    <select
                      id="q-correct"
                      className="arcade-select"
                      value={correctIndex}
                      onChange={(e) => setCorrectIndex(Number(e.target.value))}
                    >
                      <option value={0}>Pilihan A</option>
                      <option value={1}>Pilihan B</option>
                      <option value={2}>Pilihan C</option>
                      <option value={3}>Pilihan D</option>
                    </select>
                  </div>
                  <div className="field-group">
                    <label htmlFor="q-rationale" className="field-label">
                      Pembahasan Singkat
                    </label>
                    <input
                      id="q-rationale"
                      type="text"
                      className="arcade-input"
                      placeholder="Jelaskan alasan jawaban benar…"
                      value={rationale}
                      onChange={(e) => setRationale(e.target.value)}
                    />
                  </div>
                </div>

                <div className="login-submit-row">
                  <button type="submit" className="btn-arcade is-primary">
                    Simpan Soal ke Google Drive
                  </button>
                </div>
              </form>
            )}

            {activeTab === 'excel' && (
              <div className="drive-list-panel">
                <div className="excel-upload-box">
                  <div>
                    <span className="field-label">Upload Soal Massal via File Excel (.xlsx / .xls / .csv)</span>
                    <p className="muted-note">
                      Format kolom: <code>Deck</code>, <code>Topic</code>, <code>Prompt</code>,{' '}
                      <code>Option_A</code>, <code>Option_B</code>, <code>Option_C</code>,{' '}
                      <code>Option_D</code>, <code>Correct</code> (A/B/C/D atau 0-3),{' '}
                      <code>Rationale</code>.
                    </p>
                  </div>
                  <div className="ko-header-actions">
                    <button
                      type="button"
                      className="btn-arcade"
                      onClick={() => downloadExcelTemplate()}
                    >
                      Unduh Template Excel
                    </button>
                    <input
                      ref={excelInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      style={{ display: 'none' }}
                      onChange={(e) => void handleExcelFileSelect(e)}
                    />
                    <button
                      type="button"
                      className="btn-arcade is-primary"
                      onClick={() => excelInputRef.current?.click()}
                    >
                      Pilih File Excel
                    </button>
                  </div>
                </div>

                {excelResult && (
                  <div className="excel-preview-panel">
                    <div className="drive-log-toolbar">
                      <span>
                        File: <strong>{excelFileName}</strong> —{' '}
                        <strong>{excelResult.valid.length} soal valid</strong>
                        {excelResult.skipped.length > 0 &&
                          ` • ${excelResult.skipped.length} baris dilewati`}
                      </span>
                      {excelResult.valid.length > 0 && (
                        <button
                          type="button"
                          className="btn-arcade is-primary"
                          onClick={handleSaveExcelBatch}
                        >
                          Simpan {excelResult.valid.length} Soal ke Drive
                        </button>
                      )}
                    </div>

                    {excelResult.skipped.length > 0 && (
                      <div className="fetch-feedback is-warn">
                        Baris dilewati:{' '}
                        {excelResult.skipped
                          .slice(0, 4)
                          .map((s) => `Baris ${s.row} (${s.reason})`)
                          .join('; ')}
                      </div>
                    )}

                    {excelResult.valid.length > 0 && (
                      <div className="review-list">
                        {excelResult.valid.map((item, idx) => (
                          <div key={idx} className="review-item">
                            <strong>
                              #{idx + 1} [{item.deck.toUpperCase()}] {item.topic}
                            </strong>
                            <div>{item.prompt}</div>
                            <div className="muted-note">
                              Kunci: <strong>{item.options[item.correct]}</strong>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'questions' && (
              <div className="drive-list-panel">
                <div className="drive-log-toolbar">
                  <div className="admin-tabs">
                    <button
                      type="button"
                      className={`btn-arcade btn-mini ${bankFilter === 'all' ? 'is-active' : ''}`}
                      onClick={() => setBankFilter('all')}
                    >
                      Semua ({driveQuestions.length + FALLBACK_QUESTIONS.length})
                    </button>
                    <button
                      type="button"
                      className={`btn-arcade btn-mini ${bankFilter === 'drive' ? 'is-active' : ''}`}
                      onClick={() => setBankFilter('drive')}
                    >
                      Soal Admin Drive ({driveQuestions.length})
                    </button>
                    <button
                      type="button"
                      className={`btn-arcade btn-mini ${bankFilter === 'local' ? 'is-active' : ''}`}
                      onClick={() => setBankFilter('local')}
                    >
                      ENGLISH GRADE SEVEN ({FALLBACK_QUESTIONS.length})
                    </button>
                  </div>
                  <div className="ko-header-actions">
                    <button
                      type="button"
                      className="btn-arcade btn-mini is-primary"
                      onClick={() => setActiveTab('excel')}
                    >
                      + Upload Excel
                    </button>
                  </div>
                </div>

                {(() => {
                  const list =
                    bankFilter === 'drive'
                      ? driveQuestions
                      : bankFilter === 'local'
                        ? FALLBACK_QUESTIONS
                        : [...driveQuestions, ...FALLBACK_QUESTIONS];

                  if (list.length === 0) {
                    return (
                      <p className="muted-note">
                        Belum ada soal di kategori ini. Gunakan tombol "+ Upload Excel" atau "+ Input Soal Manual".
                      </p>
                    );
                  }

                  return (
                    <div className="review-list">
                      {list.map((q) => (
                        <div key={`${q.source || 'local'}_${q.id}`} className="review-item drive-q-row">
                          <div className="drive-q-header">
                            <strong>
                              [{q.deck.toUpperCase()}] {q.topic}{' '}
                              {q.source === 'drive' ? '• CLOUD' : '• BAWAAN'}
                            </strong>
                            {q.source === 'drive' && q.rowNumber && (
                              <button
                                type="button"
                                className="btn-arcade btn-mini is-primary"
                                onClick={() => handleDeleteQuestion(q)}
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                          <div>{q.prompt}</div>
                          <div className="muted-note">
                            Kunci: <strong>{q.options[q.correct]}</strong>
                            {q.createdBy ? ` • Oleh: ${q.createdBy}` : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}

            {activeTab === 'logs' && (
              <div className="drive-list-panel">
                <div className="drive-log-toolbar">
                  <span className="muted-note">Menampilkan maksimal 200 entri terbaru dari Login_Logs.</span>
                  <button
                    type="button"
                    className="btn-arcade"
                    onClick={() => void handleLoadLogs()}
                    disabled={logsLoading}
                  >
                    {logsLoading ? 'Memuat…' : 'Muat Ulang Log'}
                  </button>
                </div>
                {logs.length === 0 ? (
                  <p className="muted-note">
                    Belum ada catatan login tersimpan di spreadsheet.
                  </p>
                ) : (
                  <div className="logs-table-wrap">
                    <table className="logs-table">
                      <thead>
                        <tr>
                          <th>Waktu</th>
                          <th>Personal ID</th>
                          <th>Nama</th>
                          <th>Aktivitas</th>
                          <th>Skor</th>
                          <th>Hasil</th>
                        </tr>
                      </thead>
                      <tbody>
                        {logs.map((row) => (
                          <tr key={row.rowNumber}>
                            <td>{new Date(row.timestamp).toLocaleString('id-ID')}</td>
                            <td>
                              <strong>{row.personalId}</strong>
                            </td>
                            <td>{row.playerName}</td>
                            <td>{row.eventType}</td>
                            <td>
                              {row.p1Score} vs {row.p2Score}
                            </td>
                            <td>{row.result}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
