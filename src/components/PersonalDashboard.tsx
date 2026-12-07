import { LoginLogRecord, PersonalDashboardRecord } from '../types/game';

interface PersonalDashboardProps {
  record: PersonalDashboardRecord;
  driveLogs: LoginLogRecord[];
  isLoadingDriveLogs: boolean;
  hasDriveConnection: boolean;
  onRefreshDriveLogs?: () => void;
  onClose?: () => void;
}

export function PersonalDashboard({
  record,
  driveLogs,
  isLoadingDriveLogs,
  hasDriveConnection,
  onRefreshDriveLogs,
  onClose,
}: PersonalDashboardProps) {
  const avgAccuracy =
    record.matchesPlayed > 0
      ? Math.round(record.totalAccuracySum / record.matchesPlayed)
      : 0;

  return (
    <section className="personal-dashboard-card" aria-label="Dashboard Personal Pemain">
      <div className="personal-dash-header">
        <div>
          <span className="kicker">DASHBOARD PERSONAL • REKAM JEJAK PEMAIN</span>
          <h2 className="modal-title">
            {record.playerName} <span className="fighter-tag">ID: {record.personalId}</span>
          </h2>
          <p className="muted-note">
            Login tercatat: {record.totalLogins}x • Masuk terakhir:{' '}
            {new Date(record.lastLoginAt).toLocaleString('id-ID')}
          </p>
        </div>
        <div className="ko-header-actions">
          {hasDriveConnection && onRefreshDriveLogs && (
            <button
              type="button"
              className="btn-arcade"
              onClick={onRefreshDriveLogs}
              disabled={isLoadingDriveLogs}
            >
              {isLoadingDriveLogs ? 'Menyinkronkan…' : 'Sinkronkan Riwayat'}
            </button>
          )}
          {onClose && (
            <button type="button" className="btn-arcade is-primary" onClick={onClose}>
              Kembali ke Arena
            </button>
          )}
        </div>
      </div>

      <div className="stats-summary-grid">
        <div className="stat-tile">
          <span className="stat-tile-label">Total Pertandingan</span>
          <span className="stat-tile-val">{record.matchesPlayed}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile-label">Menang / Kalah / Seri</span>
          <span className="stat-tile-val">
            {record.wins} / {record.losses} / {record.draws}
          </span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile-label">Skor Tertinggi (P1)</span>
          <span className="stat-tile-val">{record.bestScore}</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile-label">Rata-rata Akurasi</span>
          <span className="stat-tile-val">{avgAccuracy}%</span>
        </div>
        <div className="stat-tile">
          <span className="stat-tile-label">Combo Terbaik</span>
          <span className="stat-tile-val">{record.bestCombo}x</span>
        </div>
      </div>

      <div className="personal-history-section">
        <h3 className="field-label">Riwayat Pertandingan Personal ({record.history.length})</h3>
        {record.history.length === 0 ? (
          <p className="muted-note">
            Belum ada pertandingan yang diselesaikan pada sesi Personal ID ini. Selesaikan 1 ronde untuk mencatat skor!
          </p>
        ) : (
          <div className="logs-table-wrap">
            <table className="logs-table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Mode</th>
                  <th>Materi</th>
                  <th>Skor</th>
                  <th>Akurasi</th>
                  <th>Hasil</th>
                  <th>Status Catat</th>
                </tr>
              </thead>
              <tbody>
                {record.history.map((item) => (
                  <tr key={item.id}>
                    <td>{new Date(item.timestamp).toLocaleString('id-ID')}</td>
                    <td>{item.mode}</td>
                    <td>{item.deck.toUpperCase()}</td>
                    <td>
                      {item.p1Score} vs {item.p2Score}
                    </td>
                    <td>{item.accuracy}%</td>
                    <td>
                      <strong>{item.result}</strong>
                    </td>
                    <td>{item.syncedToDrive ? 'Tercatat di Drive' : 'Tersimpan Lokal'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {hasDriveConnection && driveLogs.length > 0 && (
        <div className="personal-history-section">
          <h3 className="field-label">Catatan Aktivitas Cloud untuk ID {record.personalId}</h3>
          <div className="logs-table-wrap">
            <table className="logs-table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Aktivitas</th>
                  <th>Mode</th>
                  <th>Skor</th>
                  <th>Akurasi</th>
                  <th>Hasil</th>
                </tr>
              </thead>
              <tbody>
                {driveLogs.map((row) => (
                  <tr key={row.rowNumber}>
                    <td>{new Date(row.timestamp).toLocaleString('id-ID')}</td>
                    <td>{row.eventType}</td>
                    <td>{row.mode}</td>
                    <td>
                      {row.p1Score} vs {row.p2Score}
                    </td>
                    <td>{row.accuracy}</td>
                    <td>{row.result}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
