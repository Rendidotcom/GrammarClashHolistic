import { useState } from 'react';
import { ArrowLeftRight, Backpack, Coins, Package, RefreshCw, Send } from 'lucide-react';
import type { WorldPlayer } from './WorldScene';
import type { Parcel, TradeOffer, TransactionRecord } from '../hooks/useWorldSocial';

interface DualTradeDeskProps {
  playerId: string;
  playerName: string;
  playerLevel: number;
  playerCoins: number;
  playerInventory: Record<string, number>;
  onlineOtherPlayers: WorldPlayer[];
  tradeOffers: TradeOffer[];
  outgoingTradeOffers: TradeOffer[];
  parcels: Parcel[];
  transactions: TransactionRecord[];
  mode: 'trade' | 'parcel';
  onModeChange: (mode: 'trade' | 'parcel') => void;
  tradeTarget: string;
  onTradeTargetChange: (id: string) => void;
  tradeItem: string;
  onTradeItemChange: (item: string) => void;
  tradeQuantity: number;
  onTradeQuantityChange: (qty: number) => void;
  tradePrice: number;
  onTradePriceChange: (price: number) => void;
  postTarget: string;
  onPostTargetChange: (id: string) => void;
  postItem: string;
  onPostItemChange: (item: string) => void;
  postQuantity: number;
  onPostQuantityChange: (qty: number) => void;
  postMessage: string;
  onPostMessageChange: (msg: string) => void;
  onSendTrade: (targetId: string, item: string, qty: number, price: number) => Promise<{ ok: boolean; error?: string }>;
  onAcceptTrade: (offerId: string) => Promise<{ ok: boolean; error?: string }>;
  onDeclineTrade: (offerId: string) => Promise<{ ok: boolean; error?: string }>;
  onCancelTrade: (offerId: string) => Promise<{ ok: boolean; error?: string }>;
  onSendParcel: (targetId: string, item: string, qty: number, message: string) => Promise<{ ok: boolean; error?: string }>;
  onClaimParcel: (parcelId: string) => Promise<{ ok: boolean; error?: string }>;
  onRefresh: () => void;
  onOpenCoinHub?: () => void;
  onToast: (msg: string) => void;
  itemLabel: (id: string) => string;
  formatCoins: (n: number) => string;
  compact?: boolean;
}

export function DualTradeDesk({
  playerId,
  playerName,
  playerLevel,
  playerCoins,
  playerInventory,
  onlineOtherPlayers,
  tradeOffers,
  outgoingTradeOffers,
  parcels,
  transactions,
  mode,
  onModeChange,
  tradeTarget,
  onTradeTargetChange,
  tradeItem,
  onTradeItemChange,
  tradeQuantity,
  onTradeQuantityChange,
  tradePrice,
  onTradePriceChange,
  postTarget,
  onPostTargetChange,
  postItem,
  onPostItemChange,
  postQuantity,
  onPostQuantityChange,
  postMessage,
  onPostMessageChange,
  onSendTrade,
  onAcceptTrade,
  onDeclineTrade,
  onCancelTrade,
  onSendParcel,
  onClaimParcel,
  onRefresh,
  onOpenCoinHub,
  onToast,
  itemLabel,
  formatCoins,
  compact = false,
}: DualTradeDeskProps) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const rawTargetInput = mode === 'parcel' ? postTarget : tradeTarget;
  const trimmedInput = rawTargetInput.trim().toUpperCase();
  const suggestedPartnerId =
    tradeOffers[0]?.fromPersonalId ||
    outgoingTradeOffers[0]?.toPersonalId ||
    onlineOtherPlayers[0]?.personalId ||
    '';
  const activePartnerId = trimmedInput || suggestedPartnerId;
  const activePartner = onlineOtherPlayers.find((p) => p.personalId === activePartnerId) || null;

  const myInventoryEntries = Object.entries(playerInventory).filter(([, qty]) => qty > 0);
  const partnerInventoryEntries = Object.entries(activePartner?.inventory || {}).filter(([, qty]) => qty > 0);

  const selectedItem = mode === 'parcel' ? postItem : tradeItem;
  const activeItem =
    selectedItem && (playerInventory[selectedItem] || 0) > 0
      ? selectedItem
      : myInventoryEntries[0]?.[0] || '';
  const activeStock = activeItem ? playerInventory[activeItem] || 0 : 0;
  const activeQty = Math.min(Math.max(1, mode === 'parcel' ? postQuantity : tradeQuantity), Math.max(1, activeStock));

  const setUnifiedPartner = (id: string) => {
    const clean = id.toUpperCase();
    onTradeTargetChange(clean);
    onPostTargetChange(clean);
  };

  const selectMyItem = (id: string) => {
    const stock = Math.max(1, playerInventory[id] || 1);
    if (mode === 'parcel') {
      onPostItemChange(id);
      if (postQuantity > stock) onPostQuantityChange(stock);
    } else {
      onTradeItemChange(id);
      if (tradeQuantity > stock) onTradeQuantityChange(stock);
    }
  };

  const setActiveQty = (nextQty: number) => {
    const safeNext = Number.isFinite(nextQty) ? Math.floor(nextQty) : 1;
    const clamped = Math.min(Math.max(1, safeNext), Math.max(1, activeStock));
    if (mode === 'parcel') {
      onPostQuantityChange(clamped);
    } else {
      onTradeQuantityChange(clamped);
    }
  };

  const runBusy = async (key: string, task: () => Promise<{ ok: boolean; error?: string }>) => {
    if (busyKey) return;
    setBusyKey(key);
    try {
      const res = await task();
      if (!res.ok && res.error) onToast(res.error);
    } finally {
      setBusyKey((curr) => (curr === key ? null : curr));
    }
  };

  const handleSubmit = async () => {
    if (busyKey) return;
    const targetId = activePartnerId.trim().toUpperCase();
    if (!targetId) {
      onToast('Masukkan atau pilih ID Pemain tujuan terlebih dahulu.');
      return;
    }
    if (targetId === playerId) {
      onToast('Tidak bisa bertransaksi dengan akun sendiri.');
      return;
    }
    if (!activeItem || activeStock <= 0) {
      onToast('Tas kosong atau barang belum dipilih. Kumpulkan barang terlebih dahulu.');
      return;
    }
    if (activeQty > activeStock) {
      onToast(`Stok ${itemLabel(activeItem)} tidak cukup (tersedia ${activeStock}).`);
      return;
    }
    if (!trimmedInput && suggestedPartnerId) {
      setUnifiedPartner(targetId);
    }
    await runBusy('send', () =>
      mode === 'parcel'
        ? onSendParcel(targetId, activeItem, activeQty, postMessage)
        : onSendTrade(targetId, activeItem, activeQty, tradePrice),
    );
  };

  return (
    <div className={compact ? 'dual-trade-wrap compact' : 'dual-trade-wrap'}>
      {/* Toolbar Mode & Pemilihan Rekan */}
      <div className="dual-trade-toolbar">
        <div className="dual-mode-switch" role="tablist" aria-label="Mode Transaksi">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'trade'}
            className={mode === 'trade' ? 'active' : ''}
            onClick={() => onModeChange('trade')}
          >
            <ArrowLeftRight size={14} /> Berdagang Langsung
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'parcel'}
            className={mode === 'parcel' ? 'active' : ''}
            onClick={() => onModeChange('parcel')}
          >
            <Package size={14} /> Kirim Paket Pos
          </button>
        </div>

        <div className="dual-partner-picker">
          <select
            aria-label="Pilih pemain online rekan transaksi"
            value={onlineOtherPlayers.some((p) => p.personalId === activePartnerId) ? activePartnerId : ''}
            onChange={(e) => {
              if (e.target.value) setUnifiedPartner(e.target.value);
            }}
          >
            <option value="">
              {onlineOtherPlayers.length > 0
                ? `Pemain aktif (${onlineOtherPlayers.length})...`
                : 'Belum ada pemain lain terlihat...'}
            </option>
            {onlineOtherPlayers.map((p) => (
              <option key={p.personalId} value={p.personalId}>
                {p.playerName} · Lv.{p.level || 1} · {formatCoins(p.coins ?? 0)} Koin ({p.personalId})
              </option>
            ))}
          </select>
          <input
            value={rawTargetInput}
            onChange={(e) => {
              const next = e.target.value.toUpperCase();
              onTradeTargetChange(next);
              onPostTargetChange(next);
            }}
            placeholder={suggestedPartnerId ? `ID Rekan (${suggestedPartnerId})` : 'ID Rekan (misal TO-ADI)'}
            aria-label="ID Pemain Rekan Transaksi"
          />
          <button
            type="button"
            className="dual-refresh-btn"
            onClick={onRefresh}
            title="Sinkronkan ulang daftar pemain & inventori"
          >
            <RefreshCw size={14} />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* Meja 2 Layar Inventori: Sisi Kamu <-> Alur Transaksi <-> Sisi Rekan */}
      <div className="dual-trade-grid">
        {/* SISI KAMU */}
        <div className="dual-side-panel self">
          <div className="dual-side-head">
            <div>
              <span className="dual-side-role">Sisi Kamu (Pengirim)</span>
              <strong>{playerName}</strong>
            </div>
            <div className="dual-side-stats">
              <span>Lv.{playerLevel}</span>
              <span>·</span>
              <strong className="dual-coin-text">
                <Coins size={12} /> {formatCoins(playerCoins)}
              </strong>
            </div>
          </div>

          <div className="dual-inv-section">
            <div className="dual-inv-head">
              <span><Backpack size={13} /> Inventori Kamu ({myInventoryEntries.length} jenis)</span>
              <small>Klik barang untuk ditaruh ke meja</small>
            </div>
            {myInventoryEntries.length > 0 ? (
              <div className="dual-inv-grid">
                {myInventoryEntries.map(([id, qty]) => {
                  const selected = id === activeItem;
                  return (
                    <button
                      type="button"
                      key={id}
                      className={selected ? 'dual-inv-tile selected' : 'dual-inv-tile'}
                      onClick={() => selectMyItem(id)}
                    >
                      <span className="dual-inv-name">{itemLabel(id)}</span>
                      <strong className="dual-inv-qty tabular-nums">x{qty}</strong>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="empty-note">Tas kosong. Tebang pohon, tambang batu, atau panen di dunia terlebih dahulu.</p>
            )}
          </div>

          <div className="dual-offer-composer">
            <div className="dual-composer-row">
              <div>
                <label>Barang Dipilih</label>
                <div className="dual-selected-item">
                  {activeItem ? `${itemLabel(activeItem)} (Stok: ${activeStock})` : 'Belum ada barang'}
                </div>
              </div>
              <div>
                <label>Jumlah</label>
                <div className="dual-qty-stepper">
                  <button
                    type="button"
                    onClick={() => setActiveQty(activeQty - 1)}
                    disabled={activeQty <= 1}
                    aria-label="Kurangi jumlah"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, activeStock)}
                    value={activeQty}
                    onChange={(e) => setActiveQty(Number(e.target.value) || 1)}
                  />
                  <button
                    type="button"
                    onClick={() => setActiveQty(activeQty + 1)}
                    disabled={activeQty >= activeStock}
                    aria-label="Tambah jumlah"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveQty(activeStock)}
                    disabled={activeStock <= 0 || activeQty >= activeStock}
                    aria-label="Pilih semua stok"
                    title="Pakai seluruh stok"
                  >
                    Semua
                  </button>
                </div>
              </div>
            </div>

            {mode === 'trade' ? (
              <div className="dual-composer-row">
                <div className="dual-price-col">
                  <label>Harga Total (Koin) · 0 = Barter/Gratis</label>
                  <div className="dual-price-bar">
                    <input
                      type="number"
                      min={0}
                      value={tradePrice}
                      onChange={(e) => onTradePriceChange(Math.max(0, Number(e.target.value) || 0))}
                    />
                    <div className="dual-price-presets">
                      {[0, 5, 15, 50].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          className={tradePrice === preset ? 'active' : ''}
                          onClick={() => onTradePriceChange(preset)}
                        >
                          {preset === 0 ? 'Gratis' : preset}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="dual-composer-row">
                <div className="dual-price-col">
                  <label>Catatan Paket untuk Penerima</label>
                  <input
                    value={postMessage}
                    onChange={(e) => onPostMessageChange(e.target.value)}
                    placeholder="Contoh: Bantuan kayu untuk bangun rumah"
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn-primary dual-send-btn"
              disabled={Boolean(busyKey)}
              onClick={() => void handleSubmit()}
            >
              <Send size={14} />
              {busyKey === 'send'
                ? mode === 'parcel'
                  ? 'Mengirim paket...'
                  : 'Mengirim tawaran...'
                : mode === 'parcel'
                  ? `Kirim Paket ke ${activePartner?.playerName || activePartnerId || 'Rekan'}`
                  : `Kirim Tawaran ke ${activePartner?.playerName || activePartnerId || 'Rekan'}`}
            </button>
          </div>

          {outgoingTradeOffers.length > 0 && (
            <div className="dual-sub-queue">
              <h5>Menunggu Balasan Rekan ({outgoingTradeOffers.length})</h5>
              {outgoingTradeOffers.map((offer) => (
                <div className="incoming-row outgoing" key={offer.id}>
                  <span>
                    Ke <strong>{offer.toName || offer.toPersonalId}</strong>: {offer.quantity}x {itemLabel(offer.item)} (
                    {offer.price === 0 ? 'Gratis' : `${formatCoins(offer.price)} koin`})
                  </span>
                  <button
                    type="button"
                    className="btn-decline"
                    disabled={Boolean(busyKey)}
                    onClick={() => void runBusy(`cancel:${offer.id}`, () => onCancelTrade(offer.id))}
                  >
                    {busyKey === `cancel:${offer.id}` ? 'Membatalkan...' : 'Batalkan'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* PANEL TENGAH: ALUR TRANSAKSI LIVE */}
        <div className="dual-trade-bridge">
          <div className="dual-bridge-icon">
            <ArrowLeftRight size={20} />
          </div>
          <div className="dual-bridge-status">
            <strong>{mode === 'parcel' ? 'Pos Perintis' : 'Meja Dagang'}</strong>
            <span>
              {activePartner
                ? `${playerName} ⇄ ${activePartner.playerName}`
                : activePartnerId
                  ? `${playerName} ⇄ ${activePartnerId}`
                  : 'Pilih rekan dagang'}
            </span>
          </div>
          {activeItem && activeStock > 0 && (
            <div className="dual-bridge-preview">
              <small>Siap Dikirim</small>
              <strong>{activeQty}x {itemLabel(activeItem)}</strong>
              <span>
                {mode === 'parcel'
                  ? postMessage.trim() || 'Tanpa catatan'
                  : tradePrice === 0
                    ? 'Gratis / Barter (0 koin)'
                    : `${formatCoins(tradePrice)} koin`}
              </span>
            </div>
          )}
          <div className="dual-bridge-counts">
            <span>Masuk: {tradeOffers.length + parcels.length}</span>
            <span>Terkirim: {outgoingTradeOffers.length}</span>
          </div>
        </div>

        {/* SISI REKAN */}
        <div className="dual-side-panel partner">
          <div className="dual-side-head">
            <div>
              <span className="dual-side-role">Sisi Rekan (Lawan Transaksi)</span>
              <strong>{activePartner?.playerName || activePartnerId || 'Belum Dipilih'}</strong>
            </div>
            <div className="dual-side-stats">
              {activePartner ? (
                <>
                  <span>Lv.{activePartner.level || 1}</span>
                  <span>·</span>
                  <strong className="dual-coin-text">
                    <Coins size={12} /> {formatCoins(activePartner.coins ?? 0)}
                  </strong>
                </>
              ) : (
                <span>{activePartnerId ? 'Standby' : '-'}</span>
              )}
            </div>
          </div>

          <div className="dual-inv-section">
            <div className="dual-inv-head">
              <span>
                <Backpack size={13} /> Inventori Rekan ({partnerInventoryEntries.length} jenis)
              </span>
              <small>
                {activePartner ? 'Tersinkron langsung' : 'Pilih pemain aktif di atas'}
              </small>
            </div>
            {activePartner ? (
              partnerInventoryEntries.length > 0 ? (
                <div className="dual-inv-grid">
                  {partnerInventoryEntries.map(([id, qty]) => (
                    <div className="dual-inv-tile partner-tile" key={id}>
                      <span className="dual-inv-name">{itemLabel(id)}</span>
                      <strong className="dual-inv-qty tabular-nums">x{qty}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="empty-note">Tas {activePartner.playerName} saat ini masih kosong.</p>
              )
            ) : (
              <p className="empty-note">
                Pilih pemain di daftar atas atau tunggu rekan masuk ke dunia untuk melihat isi tasnya secara langsung.
              </p>
            )}
          </div>

          <div className="dual-sub-queue">
            <div className="trade-sub-row">
              <h5>Tawaran & Paket Masuk ({tradeOffers.length + parcels.length})</h5>
              {onOpenCoinHub && tradeOffers.some((o) => o.price > playerCoins) && (
                <button type="button" className="coin-jump-btn" onClick={onOpenCoinHub}>
                  Cari Koin
                </button>
              )}
            </div>
            {tradeOffers.length === 0 && parcels.length === 0 && (
              <p className="empty-note">Belum ada tawaran dagang atau paket masuk dari pemain lain.</p>
            )}
            {tradeOffers.map((offer) => (
              <div className="incoming-row highlight" key={offer.id}>
                <span>
                  <strong>{offer.fromName}</strong> menawarkan{' '}
                  <strong>{offer.quantity}x {itemLabel(offer.item)}</strong> (
                  {offer.price === 0 ? 'Gratis / 0 koin' : `${formatCoins(offer.price)} koin`})
                </span>
                <div>
                  <button
                    type="button"
                    className="btn-accept"
                    disabled={Boolean(busyKey)}
                    onClick={() => void runBusy(`accept:${offer.id}`, () => onAcceptTrade(offer.id))}
                  >
                    {busyKey === `accept:${offer.id}` ? 'Memproses...' : 'Terima'}
                  </button>
                  <button
                    type="button"
                    className="btn-decline"
                    disabled={Boolean(busyKey)}
                    onClick={() => void runBusy(`decline:${offer.id}`, () => onDeclineTrade(offer.id))}
                  >
                    {busyKey === `decline:${offer.id}` ? 'Menolak...' : 'Tolak'}
                  </button>
                </div>
              </div>
            ))}
            {parcels.map((parcel) => (
              <div className="incoming-row highlight" key={parcel.id}>
                <span>
                  Paket dari <strong>{parcel.fromName}</strong>: <strong>{parcel.quantity}x {itemLabel(parcel.item)}</strong>
                  {parcel.message ? ` · "${parcel.message}"` : ''}
                </span>
                <button
                  type="button"
                  className="btn-accept"
                  disabled={Boolean(busyKey)}
                  onClick={() => void runBusy(`claim:${parcel.id}`, () => onClaimParcel(parcel.id))}
                >
                  {busyKey === `claim:${parcel.id}` ? 'Mengambil...' : 'Ambil Paket'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Riwayat Transaksi */}
      <div className="sub-form">
        <h4>Riwayat Transaksi Sesi Ini</h4>
        {transactions.length > 0 ? (
          <div className="incoming-list">
            {(compact ? transactions.slice(0, 4) : transactions.slice(0, 10)).map((tx) => (
              <div className={`incoming-row tx-row ${tx.status}`} key={tx.id}>
                <span>{tx.text}</span>
                <small className={`tx-badge ${tx.status}`}>
                  {tx.status === 'accepted'
                    ? 'DITERIMA'
                    : tx.status === 'declined'
                      ? 'DITOLAK'
                      : tx.status === 'cancelled'
                        ? 'DIBATALKAN'
                        : tx.status === 'parcel'
                          ? 'PAKET'
                          : 'MENUNGGU'}
                </small>
              </div>
            ))}
          </div>
        ) : (
          <p className="empty-note">Belum ada transaksi selesai pada sesi ini.</p>
        )}
      </div>
    </div>
  );
}
