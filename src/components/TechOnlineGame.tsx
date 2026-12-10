import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Shield,
  Backpack,
  BatteryCharging,
  Building2,
  Check,
  ChevronRight,
  CircleUserRound,
  Coins,
  Compass,
  Gamepad2,
  Hammer,
  Home,
  LogOut,
  Map,
  Menu,
  MousePointer2,
  Rocket,
  ShoppingBag,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
  Trophy,
  Trees,
  X,
  Zap,
} from 'lucide-react';
import {
  ERA_LABELS,
  ARMORS,
  PROPERTIES,
  SHOP_ITEMS,
  TECHNOLOGIES,
  VEHICLES,
  WEAPONS,
  WORLD_JOBS,
  type PlayerProfile,
  type TechEra,
} from '../gameData';
import { WorldScene, type ResourceType } from './WorldScene';
import { useWorldSocial } from '../hooks/useWorldSocial';
import { useGameAudio } from '../hooks/useGameAudio';

const STORAGE_KEY = 'techonline_profiles_v1';
const ACTIVE_KEY = 'techonline_active_profile_v1';

type TabKey = 'dunia' | 'teknologi' | 'inventaris' | 'peralatan' | 'properti' | 'transportasi' | 'komunitas';

function createFarmPlots(): PlayerProfile['farmPlots'] {
  return [
    { id: 'plot-1', stage: 'empty' },
    { id: 'plot-2', stage: 'empty' },
    { id: 'plot-3', stage: 'empty' },
    { id: 'plot-4', stage: 'empty' },
  ];
}

function createProfile(id: string, name: string): PlayerProfile {
  const now = new Date().toISOString();
  return {
    id,
    name,
    level: 1,
    xp: 0,
    coins: 120,
    unlockedTechs: ['batu'],
    inventory: { 'tongkat-batu': 1, 'pakaian-rami': 1 },
    ownedProperties: [],
    rentedHotel: null,
    ownedVehicles: [],
    activeVehicle: null,
    completedJobs: 0,
    health: 100,
    maxHealth: 100,
    equippedWeapon: 'tongkat-batu',
    equippedArmor: 'pakaian-rami',
    farmPlots: createFarmPlots(),
    createdAt: now,
    lastSavedAt: now,
  };
}

function loadProfiles(): Record<string, PlayerProfile> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, PlayerProfile>;
    return Object.fromEntries(
      Object.entries(parsed).map(([id, savedProfile]) => [
        id,
        {
          ...savedProfile,
          farmPlots: savedProfile.farmPlots || createFarmPlots(),
          health: savedProfile.health ?? 100,
          maxHealth: savedProfile.maxHealth ?? 100,
          equippedWeapon: savedProfile.equippedWeapon || 'tongkat-batu',
          equippedArmor: savedProfile.equippedArmor || 'pakaian-rami',
        },
      ]),
    );
  } catch {
    return {};
  }
}

function levelFromXp(xp: number): number {
  return Math.floor(Math.sqrt(xp / 180)) + 1;
}

function xpForLevel(level: number): number {
  return (level - 1) ** 2 * 180;
}

function formatCoins(value: number): string {
  return new Intl.NumberFormat('id-ID').format(value);
}

function AppLogo() {
  return (
    <div className="app-logo" aria-label="TechOnline">
      <span className="logo-mark"><Zap size={19} fill="currentColor" /></span>
      <span>TECH<span>ONLINE</span></span>
    </div>
  );
}

function LoginScreen({
  onEnter,
}: {
  onEnter: (id: string, name: string, isNew: boolean) => void;
}) {
  const [accountId, setAccountId] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [mode, setMode] = useState<'login' | 'create'>('login');
  const [error, setError] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const id = accountId.trim().toUpperCase();
    const name = playerName.trim();
    if (id.length < 3) {
      setError('ID akun minimal 3 karakter.');
      return;
    }
    if (mode === 'create' && name.length < 2) {
      setError('Masukkan nama karakter.');
      return;
    }
    setError('');
    onEnter(id, name, mode === 'create');
  };

  return (
    <main className="login-page">
      <div className="login-grid">
        <section className="login-brand">
          <AppLogo />
          <div className="login-copy">
            <span className="eyebrow"><Sparkles size={15} /> MMORPG TECHNOLOGY JOURNEY</span>
            <h1>Bangun Dunia dari<br /><em>Teknologi Pertama.</em></h1>
            <p>
              Mulai tanpa apa pun. Temukan api, bangun peradaban, kuasai teknologi digital,
              dan raih masa depan yang kamu ciptakan sendiri.
            </p>
          </div>
          <div className="era-trail" aria-label="Perjalanan teknologi">
            <span>BATU</span><ChevronRight /><span>API</span><ChevronRight /><span>LISTRIK</span>
            <ChevronRight /><span>AI</span>
          </div>
        </section>

        <section className="login-card">
          <div className="login-card-head">
            <span className="mini-label">MASUK KE SERVER INDONESIA</span>
            <h2>{mode === 'login' ? 'Lanjutkan Perjalanan' : 'Ciptakan Karakter'}</h2>
            <p>
              {mode === 'login'
                ? 'Gunakan ID akun yang telah tersimpan di perangkat ini.'
                : 'Buat identitas baru dan mulailah dari era tradisional.'}
            </p>
          </div>

          <div className="mode-switch">
            <button className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>
              Masuk
            </button>
            <button className={mode === 'create' ? 'active' : ''} onClick={() => setMode('create')}>
              Buat Akun
            </button>
          </div>

          <form onSubmit={submit}>
            <label htmlFor="account-id">ID AKUN</label>
            <div className="input-wrap">
              <CircleUserRound size={18} />
              <input
                id="account-id"
                value={accountId}
                onChange={(event) => setAccountId(event.target.value)}
                placeholder="Contoh: TO-RENDI"
                maxLength={24}
                autoComplete="username"
              />
            </div>

            {mode === 'create' && (
              <>
                <label htmlFor="player-name">NAMA KARAKTER</label>
                <div className="input-wrap">
                  <Gamepad2 size={18} />
                  <input
                    id="player-name"
                    value={playerName}
                    onChange={(event) => setPlayerName(event.target.value)}
                    placeholder="Nama pemain"
                    maxLength={24}
                    autoComplete="nickname"
                  />
                </div>
              </>
            )}

            {error && <p className="form-error">{error}</p>}

            <button type="submit" className="primary-button">
              {mode === 'login' ? 'Masuk Dunia' : 'Mulai Petualangan'}
              <ArrowRight size={18} />
            </button>
          </form>

          <p className="storage-note">
            <BatteryCharging size={15} />
            Progres akun tersimpan aman di perangkat ini.
          </p>
        </section>
      </div>
      <div className="login-footer">TECHONLINE • BUILD YOUR FUTURE</div>
    </main>
  );
}

export function TechOnlineGame() {
  const [profiles, setProfiles] = useState<Record<string, PlayerProfile>>(loadProfiles);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('dunia');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [tradeTarget, setTradeTarget] = useState('');
  const [tradeItem, setTradeItem] = useState('kayu');
  const [tradeQuantity, setTradeQuantity] = useState(1);
  const [tradePrice, setTradePrice] = useState(10);
  const [postTarget, setPostTarget] = useState('');
  const [postItem, setPostItem] = useState('kayu');
  const [postQuantity, setPostQuantity] = useState(1);
  const [postMessage, setPostMessage] = useState('');

  const social = useWorldSocial(
    profile?.id || '',
    profile?.name || '',
    { coins: profile?.coins || 0, inventory: profile?.inventory || {} },
  );
  const audio = useGameAudio();

  useEffect(() => {
    const activeId = window.localStorage.getItem(ACTIVE_KEY);
    if (activeId && profiles[activeId]) setProfile(profiles[activeId]);
  }, []);

  useEffect(() => {
    if (!profile) return;
    const updated = { ...profile, lastSavedAt: new Date().toISOString() };
    setProfiles((current) => {
      const next = { ...current, [profile.id]: updated };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }, [profile]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (social.notice) setToast(social.notice);
  }, [social.notice]);

  useEffect(() => {
    if (!profile || !social.economyUpdate) return;
    setProfile((current) => current ? {
      ...current,
      coins: social.economyUpdate?.coins ?? current.coins,
      inventory: social.economyUpdate?.inventory ?? current.inventory,
    } : current);
  }, [social.economyUpdate]);

  useEffect(() => {
    if (!profile) return;
    const nextReady = profile.farmPlots
      .filter((plot) => plot.stage === 'watered' && plot.readyAt)
      .map((plot) => Math.max(0, new Date(plot.readyAt || 0).getTime() - Date.now()))
      .sort((a, b) => a - b)[0];
    if (nextReady === undefined) return;
    const timeout = window.setTimeout(() => {
      setProfile((current) => {
        if (!current) return current;
        return {
          ...current,
          farmPlots: current.farmPlots.map((plot) =>
            plot.stage === 'watered' && plot.readyAt && new Date(plot.readyAt).getTime() <= Date.now()
              ? { ...plot, stage: 'ready' as const }
              : plot,
          ),
        };
      });
    }, Math.min(nextReady + 100, 12000));
    return () => window.clearTimeout(timeout);
  }, [profile?.farmPlots]);

  const updateProfile = (update: (current: PlayerProfile) => PlayerProfile) => {
    setProfile((current) => (current ? update(current) : current));
  };

  const enterAccount = (id: string, name: string, isNew: boolean) => {
    const existing = profiles[id];
    if (!isNew && !existing) {
      setToast('Akun tidak ditemukan. Buat akun baru terlebih dahulu.');
      return;
    }
    if (isNew && existing) {
      setToast('ID akun sudah digunakan.');
      return;
    }
    const next = existing || createProfile(id, name);
    setProfile(next);
    setProfiles((current) => ({ ...current, [id]: next }));
    window.localStorage.setItem(ACTIVE_KEY, id);
  };

  const logout = () => {
    window.localStorage.removeItem(ACTIVE_KEY);
    setProfile(null);
  };

  const currentEra = useMemo<TechEra>(() => {
    if (!profile) return 'tradisional';
    const ids = profile.unlockedTechs;
    if (ids.includes('ai')) return 'modern';
    if (ids.includes('internet')) return 'digital';
    if (ids.includes('listrik')) return 'listrik';
    if (ids.includes('mesin-uap')) return 'industri';
    if (ids.includes('pertanian')) return 'pertanian';
    return 'tradisional';
  }, [profile]);

  const levelProgress = useMemo(() => {
    if (!profile) return 0;
    const nextLevelXp = xpForLevel(profile.level + 1);
    const currentLevelXp = xpForLevel(profile.level);
    return Math.min(100, Math.round(((profile.xp - currentLevelXp) / (nextLevelXp - currentLevelXp)) * 100));
  }, [profile]);

  const addReward = (coins: number, xp: number, message: string) => {
    updateProfile((current) => {
      const nextXp = current.xp + xp;
      return {
        ...current,
        coins: current.coins + coins,
        xp: nextXp,
        level: levelFromXp(nextXp),
        completedJobs: current.completedJobs + 1,
      };
    });
    setToast(message);
  };

  const collectResource = (type: ResourceType) => {
    const resourceXp = type === 'kristal' ? 28 : type === 'bijih_besi' || type === 'batu_bara' ? 18 : type === 'batu' ? 12 : 10;
    updateProfile((current) => {
      const nextXp = current.xp + resourceXp;
      return {
        ...current,
        inventory: { ...current.inventory, [type]: (current.inventory[type] || 0) + 1 },
        xp: nextXp,
        level: levelFromXp(nextXp),
      };
    });
    setToast(`${type.replace('_', ' ')} dikumpulkan +${resourceXp} XP.`);
  };

  const interactWithFarmPlot = (plotId: string) => {
    if (!profile) return;
    const plot = profile.farmPlots.find((item) => item.id === plotId);
    if (!plot) return;

    if (plot.stage === 'empty') {
      if ((profile.inventory.cangkul || 0) < 1 || (profile.inventory.bibit || 0) < 1) {
        setToast('Butuh cangkul dan 1 bibit padi.');
        return;
      }
      updateProfile((current) => ({
        ...current,
        inventory: {
          ...current.inventory,
          bibit: (current.inventory.bibit || 0) - 1,
        },
        farmPlots: current.farmPlots.map((item) =>
          item.id === plotId ? { ...item, stage: 'planted' as const } : item,
        ),
      }));
      setToast('Bibit ditanam. Kunjungi plot lagi untuk menyiram.');
      return;
    }

    if (plot.stage === 'planted') {
      updateProfile((current) => ({
        ...current,
        farmPlots: current.farmPlots.map((item) =>
          item.id === plotId
            ? { ...item, stage: 'watered' as const, readyAt: new Date(Date.now() + 12000).toISOString() }
            : item,
        ),
      }));
      setToast('Tanaman disiram. Tunggu 12 detik hingga siap panen.');
      return;
    }

    if (plot.stage === 'watered') {
      if (!plot.readyAt || new Date(plot.readyAt).getTime() > Date.now()) {
        setToast('Tanaman masih tumbuh. Kembali lagi sebentar.');
        return;
      }
      updateProfile((current) => ({
        ...current,
        farmPlots: current.farmPlots.map((item) =>
          item.id === plotId ? { id: plotId, stage: 'ready' as const } : item,
        ),
      }));
      return;
    }

    updateProfile((current) => {
      const nextXp = current.xp + 45;
      return {
        ...current,
        xp: nextXp,
        level: levelFromXp(nextXp),
        inventory: { ...current.inventory, padi: (current.inventory.padi || 0) + 3 },
        farmPlots: current.farmPlots.map((item) =>
          item.id === plotId ? { id: plotId, stage: 'empty' as const } : item,
        ),
      };
    });
    setToast('Panen berhasil: +3 padi dan 45 XP.');
  };

  const craftFarmingTool = () => {
    if (!profile) return;
    const requirements = { kayu: 3, batu: 2, serat: 1 };
    const hasMaterials = Object.entries(requirements).every(
      ([item, amount]) => (profile.inventory[item] || 0) >= amount,
    );
    if (!hasMaterials) {
      setToast('Bahan belum cukup: 3 kayu, 2 batu, dan 1 serat.');
      return;
    }
    if ((profile.inventory['cangkul'] || 0) > 0) {
      setToast('Cangkul pertanian sudah dimiliki.');
      return;
    }
    updateProfile((current) => {
      const inventory = { ...current.inventory };
      Object.entries(requirements).forEach(([item, amount]) => {
        inventory[item] = (inventory[item] || 0) - amount;
      });
      inventory.cangkul = 1;
      const nextXp = current.xp + 90;
      return {
        ...current,
        inventory,
        xp: nextXp,
        level: levelFromXp(nextXp),
      };
    });
    setToast('Cangkul pertanian berhasil ditempa!');
  };

  const craftEquipment = (item: (typeof WEAPONS)[number] | (typeof ARMORS)[number]) => {
    if (!profile) return;
    if ((profile.inventory[item.id] || 0) > 0) {
      setToast(`${item.name} sudah dimiliki.`);
      return;
    }
    const missing = Object.entries(item.requirements).find(
      ([material, amount]) => (profile.inventory[material] || 0) < amount,
    );
    if (missing) {
      setToast(`Bahan belum cukup: ${missing[0].replace('_', ' ')} ${missing[1]}.`);
      return;
    }
    updateProfile((current) => {
      const inventory = { ...current.inventory };
      Object.entries(item.requirements).forEach(([material, amount]) => {
        inventory[material] = (inventory[material] || 0) - amount;
      });
      inventory[item.id] = 1;
      return { ...current, inventory };
    });
    setToast(`${item.name} berhasil dibuat.`);
  };

  const equipItem = (item: (typeof WEAPONS)[number] | (typeof ARMORS)[number]) => {
    if (!profile || (profile.inventory[item.id] || 0) < 1) {
      setToast('Buat atau temukan perlengkapan ini terlebih dahulu.');
      return;
    }
    const isWeapon = WEAPONS.some((weapon) => weapon.id === item.id);
    updateProfile((current) => ({
      ...current,
      equippedWeapon: isWeapon ? item.id : current.equippedWeapon,
      equippedArmor: isWeapon ? current.equippedArmor : item.id,
    }));
    setToast(`${item.name} dipasang.`);
  };

  const takeDamage = (damage: number) => {
    audio.playCombatSound();
    updateProfile((current) => {
      const nextHealth = Math.max(0, current.health - damage);
      if (nextHealth === 0) {
        window.setTimeout(() => {
          setProfile((latest) => latest ? { ...latest, health: latest.maxHealth } : latest);
          setToast('Kamu pingsan dan kembali ke titik aman.');
        }, 800);
      }
      return { ...current, health: nextHealth };
    });
    setToast(`Serangan hewan liar: -${damage} HP.`);
  };

  const defeatWildAnimal = (type: 'serigala' | 'babi_hutan') => {
    audio.playCombatSound();
    const loot = type === 'serigala'
      ? { kulit: 2, daging: 1 }
      : { kulit: 3, daging: 2, taring: 1 };
    updateProfile((current) => {
      const nextXp = current.xp + (type === 'serigala' ? 35 : 52);
      return {
        ...current,
        xp: nextXp,
        level: levelFromXp(nextXp),
        inventory: {
          ...current.inventory,
          kulit: (current.inventory.kulit || 0) + loot.kulit,
          daging: (current.inventory.daging || 0) + loot.daging,
          ...(loot.taring ? { taring: (current.inventory.taring || 0) + loot.taring } : {}),
        },
      };
    });
    setToast(`${type === 'serigala' ? 'Serigala' : 'Babi hutan'} dikalahkan. Bahan diperoleh.`);
  };

  const buyTechnology = (technology: (typeof TECHNOLOGIES)[number]) => {
    if (!profile) return;
    if (profile.unlockedTechs.includes(technology.id)) {
      setToast('Teknologi ini sudah dimiliki.');
      return;
    }
    if (technology.required && !profile.unlockedTechs.includes(technology.required)) {
      setToast('Temukan teknologi sebelumnya terlebih dahulu.');
      return;
    }
    if (profile.coins < technology.cost) {
      setToast('Koin tidak cukup untuk meneliti teknologi ini.');
      return;
    }
    updateProfile((current) => ({
      ...current,
      coins: current.coins - technology.cost,
      xp: current.xp + technology.xp,
      level: levelFromXp(current.xp + technology.xp),
      unlockedTechs: [...current.unlockedTechs, technology.id],
    }));
    setToast(`${technology.name} berhasil ditemukan!`);
  };

  const buyItem = (item: (typeof SHOP_ITEMS)[number]) => {
    if (!profile) return;
    if (profile.coins < item.cost) {
      setToast('Koin tidak cukup.');
      return;
    }
    updateProfile((current) => ({
      ...current,
      coins: current.coins - item.cost,
      inventory: { ...current.inventory, [item.id]: (current.inventory[item.id] || 0) + 1 },
    }));
    setToast(`${item.name} masuk ke inventaris.`);
  };

  const buyProperty = (property: (typeof PROPERTIES)[number]) => {
    if (!profile) return;
    if (property.type === 'hotel') {
      if (profile.coins < (property.rentCost || 0)) {
        setToast('Koin tidak cukup untuk menginap.');
        return;
      }
      updateProfile((current) => ({
        ...current,
        coins: current.coins - (property.rentCost || 0),
        rentedHotel: property.id,
      }));
      setToast(`Menginap di ${property.name} berhasil.`);
      return;
    }
    if (profile.ownedProperties.includes(property.id)) {
      setToast('Properti ini sudah dimiliki.');
      return;
    }
    if (profile.coins < property.cost) {
      setToast('Koin tidak cukup untuk membeli properti.');
      return;
    }
    updateProfile((current) => ({
      ...current,
      coins: current.coins - property.cost,
      ownedProperties: [...current.ownedProperties, property.id],
    }));
    setToast(`${property.name} kini menjadi milikmu.`);
  };

  const buyVehicle = (vehicle: (typeof VEHICLES)[number]) => {
    if (!profile) return;
    if (profile.ownedVehicles.includes(vehicle.id)) {
      updateProfile((current) => ({ ...current, activeVehicle: vehicle.id }));
      setToast(`${vehicle.name} dipilih sebagai kendaraan aktif.`);
      return;
    }
    if (profile.coins < vehicle.cost) {
      setToast('Koin tidak cukup untuk membeli kendaraan.');
      return;
    }
    updateProfile((current) => ({
      ...current,
      coins: current.coins - vehicle.cost,
      ownedVehicles: [...current.ownedVehicles, vehicle.id],
      activeVehicle: vehicle.id,
    }));
    setToast(`${vehicle.name} berhasil dibeli.`);
  };

  if (!profile) return <LoginScreen onEnter={enterAccount} />;

  const activeVehicle = VEHICLES.find((vehicle) => vehicle.id === profile.activeVehicle);
  const activeWeapon = WEAPONS.find((weapon) => weapon.id === profile.equippedWeapon) || WEAPONS[0];
  const activeArmor = ARMORS.find((armor) => armor.id === profile.equippedArmor) || ARMORS[0];
  const tabs: { id: TabKey; label: string; icon: typeof Map }[] = [
    { id: 'dunia', label: 'Dunia', icon: Map },
    { id: 'teknologi', label: 'Teknologi', icon: Zap },
    { id: 'inventaris', label: 'Inventaris', icon: Backpack },
    { id: 'peralatan', label: 'Peralatan', icon: Hammer },
    { id: 'properti', label: 'Properti', icon: Building2 },
    { id: 'transportasi', label: 'Transportasi', icon: Rocket },
    { id: 'komunitas', label: 'Komunitas', icon: CircleUserRound },
  ];

  return (
    <div className="game-shell">
      <header className="game-header">
        <AppLogo />
        <nav className={mobileNavOpen ? 'main-nav open' : 'main-nav'}>
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                className={activeTab === tab.id ? 'active' : ''}
                onClick={() => {
                  setActiveTab(tab.id);
                  setMobileNavOpen(false);
                }}
              >
                <Icon size={17} /> {tab.label}
              </button>
            );
          })}
        </nav>
        <div className="header-actions">
          <div className="coin-pill"><Coins size={16} /> {formatCoins(profile.coins)}</div>
          <button
            className="icon-button audio-toggle"
            onClick={() => audio.setMusicEnabled((enabled) => !enabled)}
            aria-label={audio.musicEnabled ? 'Matikan musik' : 'Nyalakan musik'}
            title={audio.musicEnabled ? 'Musik aktif' : 'Musik nonaktif'}
          >
            {audio.musicEnabled ? <Volume2 /> : <VolumeX />}
          </button>
          <button
            className="icon-button audio-toggle"
            onClick={() => audio.setCombatSoundEnabled((enabled) => !enabled)}
            aria-label={audio.combatSoundEnabled ? 'Matikan suara pertarungan' : 'Nyalakan suara pertarungan'}
            title={audio.combatSoundEnabled ? 'Suara pertarungan aktif' : 'Suara pertarungan nonaktif'}
          >
            {audio.combatSoundEnabled ? <Zap /> : <X />}
          </button>
          <button className="icon-button" onClick={() => setMobileNavOpen((open) => !open)} aria-label="Menu">
            {mobileNavOpen ? <X /> : <Menu />}
          </button>
          <button className="avatar-button" onClick={logout} title="Keluar akun">
            <span>{profile.name.slice(0, 1).toUpperCase()}</span>
            <div><strong>{profile.name}</strong><small>LV. {profile.level}</small></div>
            <LogOut size={16} />
          </button>
        </div>
      </header>

      <main className="game-main">
        <section className="status-strip">
          <div>
            <span className="status-dot" />
            SERVER <strong>INDONESIA</strong>
          </div>
          <div>ERA SAAT INI <strong>{ERA_LABELS[currentEra].toUpperCase()}</strong></div>
          <div>AKUN <strong>{profile.id}</strong></div>
        </section>

        {activeTab === 'dunia' && (
          <div className="page-content">
            <section className="world-hero world-hero-3d">
              <WorldScene
                collectedResources={
                  (profile.inventory.kayu || 0)
                  + (profile.inventory.batu || 0)
                  + (profile.inventory.serat || 0)
                  + (profile.inventory.bijih_besi || 0)
                  + (profile.inventory.batu_bara || 0)
                  + (profile.inventory.kristal || 0)
                }
                remotePlayers={social.players}
                currentPlayerId={profile.id}
                farmPlots={profile.farmPlots}
                weaponDamage={activeWeapon.damage}
                armorDefense={activeArmor.defense}
                onCollect={collectResource}
                onMove={social.sendMove}
                onFarmPlot={interactWithFarmPlot}
                onDamage={takeDamage}
                onDefeat={defeatWildAnimal}
              />
              <div className="world-hud">
                <div className="region-banner">
                  <span>ZONE 01 • WILAYAH TERLUPAKAN</span>
                  <strong><Compass size={15} /> Hutan Fajar</strong>
                  <small>Bahaya: Sedang • 3 hewan liar • Pemain: {social.players.length + 1}/10</small>
                </div>

                <div className="world-objective">
                  <div className="objective-head"><span>JEJAK MISTERIUS</span><em>01 / 03</em></div>
                  <h2>Suara di bawah tanah</h2>
                  <p>Temukan jejak teknologi pertama sebelum malam menyelimuti hutan.</p>
                  <div className="objective-step complete"><Check size={13} /> Masuki Hutan Fajar</div>
                  <div className="objective-step"><span /> Kumpulkan bahan misterius</div>
                  <div className="objective-step"><span /> Tempa alat pertama</div>
                </div>

                <div className="world-minimap">
                  <div className="minimap-grid" />
                  <span className="minimap-player" />
                  <span className="minimap-node node-a" />
                  <span className="minimap-node node-b" />
                  <span className="minimap-node node-c" />
                  <div><strong>Hutan Fajar</strong><small>N 18° • 04:42</small></div>
                </div>

                <div className="world-vitals">
                  <div className="vital-avatar">{profile.name.slice(0, 1).toUpperCase()}</div>
                  <div className="vital-info">
                    <div><strong>{profile.name}</strong><span>LV. {profile.level}</span></div>
                    <div className="vital-bar hp"><span style={{ width: `${Math.max(0, (profile.health / profile.maxHealth) * 100)}%` }} /></div>
                    <div className="vital-bar xp"><span style={{ width: `${levelProgress}%` }} /></div>
                    <small>{profile.health}/{profile.maxHealth} HP • DEF {activeArmor.defense} • ATK {activeWeapon.damage}</small>
                  </div>
                </div>

                <div className="world-event-log">
                  <span><Trees size={13} /> Jejak hewan liar ditemukan di dekat batu.</span>
                  <span><Sparkles size={13} /> Tap hewan untuk menyerang dengan {activeWeapon.name}.</span>
                </div>

                <div className="world-actionbar">
                  <button title="Gerak"><MousePointer2 size={18} /><span>1</span></button>
                  <button title="Kumpulkan"><Hammer size={18} /><span>2</span></button>
                  <button title="Tempa"><Sparkles size={18} /><span>3</span></button>
                  <button title="Peta"><Map size={18} /><span>4</span></button>
                  <button title="Inventaris" onClick={() => setActiveTab('inventaris')}><Backpack size={18} /><span>5</span></button>
                </div>
              </div>
            </section>

            <section className="craft-panel">
              <div>
                <span className="mini-label">PENGOLAHAN ALAT</span>
                <h2>Tempa Cangkul Pertanian</h2>
                <p>Butuh 3 kayu, 2 batu, dan 1 serat. Cangkul membuka langkah pertama menuju pertanian.</p>
              </div>
              <div className="craft-materials">
                <span>Kayu <strong>{profile.inventory.kayu || 0}/3</strong></span>
                <span>Batu <strong>{profile.inventory.batu || 0}/2</strong></span>
                <span>Serat <strong>{profile.inventory.serat || 0}/1</strong></span>
              </div>
              <button onClick={craftFarmingTool}>
                {profile.inventory.cangkul ? 'Cangkul Dimiliki' : 'Tempa Cangkul'} <ArrowRight size={16} />
              </button>
            </section>

            <section className="section-heading">
              <div><span className="mini-label">AKTIVITAS DUNIA</span><h2>Pilih pekerjaan hari ini</h2></div>
              <span>{profile.completedJobs} aktivitas selesai</span>
            </section>
            <div className="job-grid">
              {WORLD_JOBS.map((job, index) => {
                const Icon = job.icon;
                const unlocked =
                  index === 0 ||
                  (index === 1 && profile.unlockedTechs.includes('pertanian')) ||
                  (index === 2 && profile.unlockedTechs.includes('mesin-uap')) ||
                  (index === 3 && profile.unlockedTechs.includes('komputer')) ||
                  (index === 4 && profile.unlockedTechs.includes('ai'));
                return (
                  <article className={unlocked ? 'job-card' : 'job-card locked'} key={job.id}>
                    <div className="job-icon"><Icon /></div>
                    <span className="job-number">0{index + 1}</span>
                    <h3>{job.title}</h3>
                    <p>{unlocked ? job.description : 'Temukan teknologi yang diperlukan.'}</p>
                    <div className="reward-row">
                      <span><Coins size={14} /> +{job.reward}</span>
                      <span><Zap size={14} /> +{job.xp} XP</span>
                    </div>
                    <button
                      disabled={!unlocked}
                      onClick={() => addReward(job.reward, job.xp, `${job.title} selesai. Reward diterima!`)}
                    >
                      {unlocked ? 'Mulai Pekerjaan' : 'Terkunci'} <ArrowRight size={16} />
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'teknologi' && (
          <div className="page-content">
            <section className="page-title">
              <span className="eyebrow"><Zap size={15} /> TREE TEKNOLOGI</span>
              <h1>Jejak Peradaban</h1>
              <p>Setiap penemuan membuka era baru dan peluang yang lebih besar.</p>
            </section>
            <div className="tech-timeline">
              {TECHNOLOGIES.map((technology, index) => {
                const Icon = technology.icon;
                const owned = profile.unlockedTechs.includes(technology.id);
                const available = !technology.required || profile.unlockedTechs.includes(technology.required);
                return (
                  <article className={`tech-card ${owned ? 'owned' : ''} ${!available ? 'locked' : ''}`} key={technology.id}>
                    <div className="tech-index">{String(index + 1).padStart(2, '0')}</div>
                    <div className="tech-icon"><Icon /></div>
                    <span className="era-label">{ERA_LABELS[technology.era]}</span>
                    <h3>{technology.name}</h3>
                    <p>{technology.description}</p>
                    <div className="tech-benefit"><Check size={14} /> {technology.benefit}</div>
                    <button disabled={owned || !available} onClick={() => buyTechnology(technology)}>
                      {owned ? 'Sudah Ditemukan' : !available ? 'Terkunci' : <>Teliti • {formatCoins(technology.cost)} <Coins size={14} /></>}
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'inventaris' && (
          <div className="page-content">
            <section className="page-title">
              <span className="eyebrow"><ShoppingBag size={15} /> PASAR TEKNOLOGI</span>
              <h1>Inventaris & Peralatan</h1>
              <p>Kumpulkan barang untuk mendukung perjalanan dan pekerjaanmu.</p>
            </section>
            <div className="inventory-summary">
              <Backpack />
              <div><strong>{Object.values(profile.inventory).reduce((sum, count) => sum + count, 0)}</strong><span>Barang dimiliki</span></div>
              <div><strong>{Object.keys(profile.inventory).length}</strong><span>Jenis barang</span></div>
            </div>
            <div className="shop-grid">
              {SHOP_ITEMS.map((item) => {
                const Icon = item.icon;
                const count = profile.inventory[item.id] || 0;
                return (
                  <article className="shop-card" key={item.id}>
                    <div className="shop-icon"><Icon /></div>
                    <span className="category-label">{item.category}</span>
                    <h3>{item.name}</h3>
                    <p>{item.description}</p>
                    <div className="shop-footer">
                      <span>{count > 0 ? `${count} dimiliki` : 'Belum dimiliki'}</span>
                      <button onClick={() => buyItem(item)}><Coins size={14} /> {formatCoins(item.cost)}</button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'peralatan' && (
          <div className="page-content">
            <section className="page-title">
              <span className="eyebrow"><Shield size={15} /> PERLENGKAPAN PETUALANG</span>
              <h1>Senjata & Pertahanan</h1>
              <p>Bergerak dari alat sederhana menuju teknologi pertahanan yang semakin kuat.</p>
            </section>

            <div className="equipment-summary">
              <article>
                <span>Senjata Aktif</span>
                <strong>{activeWeapon.name}</strong>
                <small>ATK {activeWeapon.damage}</small>
              </article>
              <article>
                <span>Pakaian Aktif</span>
                <strong>{activeArmor.name}</strong>
                <small>DEF {activeArmor.defense}</small>
              </article>
              <article>
                <span>Kondisi Tubuh</span>
                <strong>{profile.health}/{profile.maxHealth} HP</strong>
                <button onClick={() => updateProfile((current) => ({ ...current, health: current.maxHealth }))}>Istirahat</button>
              </article>
            </div>

            <div className="equipment-section">
              <div className="section-heading">
                <div><span className="mini-label">PROGRES SENJATA</span><h2>Dari batu hingga laser</h2></div>
                <span>Serang hewan buas untuk mendapatkan bahan</span>
              </div>
              <div className="equipment-grid">
                {WEAPONS.map((weapon, index) => {
                  const owned = (profile.inventory[weapon.id] || 0) > 0;
                  const equipped = profile.equippedWeapon === weapon.id;
                  return (
                    <article className={`equipment-card ${equipped ? 'equipped' : ''}`} key={weapon.id}>
                      <span className="equipment-tier">TINGKAT {index + 1}</span>
                      <div className="equipment-icon"><Hammer /></div>
                      <h3>{weapon.name}</h3>
                      <p>{weapon.description}</p>
                      <strong className="equipment-stat">ATK +{weapon.damage}</strong>
                      <div className="recipe-list">
                        {Object.entries(weapon.requirements).map(([item, amount]) => (
                          <span key={item}>{item.replace('_', ' ')} <b>{profile.inventory[item] || 0}/{amount}</b></span>
                        ))}
                      </div>
                      <button onClick={() => owned ? equipItem(weapon) : craftEquipment(weapon)}>
                        {equipped ? 'Terpasang' : owned ? 'Pasang Senjata' : 'Buat Senjata'}
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>

            <div className="equipment-section">
              <div className="section-heading">
                <div><span className="mini-label">PROGRES PAKAIAN</span><h2>Pelindung yang layak pakai</h2></div>
                <span>Defense mengurangi kerusakan serangan liar</span>
              </div>
              <div className="equipment-grid">
                {ARMORS.map((armor, index) => {
                  const owned = (profile.inventory[armor.id] || 0) > 0;
                  const equipped = profile.equippedArmor === armor.id;
                  return (
                    <article className={`equipment-card ${equipped ? 'equipped' : ''}`} key={armor.id}>
                      <span className="equipment-tier">TINGKAT {index + 1}</span>
                      <div className="equipment-icon"><Shield /></div>
                      <h3>{armor.name}</h3>
                      <p>{armor.description}</p>
                      <strong className="equipment-stat">DEF +{armor.defense}</strong>
                      <div className="recipe-list">
                        {Object.entries(armor.requirements).map(([item, amount]) => (
                          <span key={item}>{item.replace('_', ' ')} <b>{profile.inventory[item] || 0}/{amount}</b></span>
                        ))}
                      </div>
                      <button onClick={() => owned ? equipItem(armor) : craftEquipment(armor)}>
                        {equipped ? 'Terpasang' : owned ? 'Kenakan' : 'Buat Pakaian'}
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'properti' && (
          <div className="page-content">
            <section className="page-title">
              <span className="eyebrow"><Home size={15} /> TEMPAT TINGGAL</span>
              <h1>Rumah & Penginapan</h1>
              <p>Beli rumah permanen atau sewa hotel untuk perjalananmu.</p>
            </section>
            <div className="property-grid">
              {PROPERTIES.map((property) => {
                const Icon = property.icon;
                const owned = profile.ownedProperties.includes(property.id);
                const rented = profile.rentedHotel === property.id;
                return (
                  <article className="property-card" key={property.id}>
                    <div className="property-art"><Icon /><span>{property.type}</span></div>
                    <div className="property-body">
                      <h3>{property.name}</h3>
                      <p>{property.description}</p>
                      <button onClick={() => buyProperty(property)} disabled={owned || rented}>
                        {owned ? 'Sudah Dimiliki' : rented ? 'Sedang Menginap' : property.type === 'hotel'
                          ? <>Sewa • {formatCoins(property.rentCost || 0)} <Coins size={14} /></>
                          : <>Beli • {formatCoins(property.cost)} <Coins size={14} /></>}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'transportasi' && (
          <div className="page-content">
            <section className="page-title">
              <span className="eyebrow"><Rocket size={15} /> MOBILITAS</span>
              <h1>Transportasi</h1>
              <p>Jelajahi dunia dengan kendaraan yang semakin cepat dan modern.</p>
            </section>
            <div className="vehicle-grid">
              {VEHICLES.map((vehicle) => {
                const Icon = vehicle.icon;
                const owned = profile.ownedVehicles.includes(vehicle.id);
                const active = profile.activeVehicle === vehicle.id;
                return (
                  <article className={active ? 'vehicle-card active' : 'vehicle-card'} key={vehicle.id}>
                    {active && <span className="active-badge">AKTIF</span>}
                    <div className="vehicle-icon"><Icon /></div>
                    <h3>{vehicle.name}</h3>
                    <p>{vehicle.description}</p>
                    <div className="speed-meter"><span>KECEPATAN</span><strong>{vehicle.speed} KM/J</strong></div>
                    <button onClick={() => buyVehicle(vehicle)}>
                      {owned ? 'Gunakan Kendaraan' : <>Beli • {formatCoins(vehicle.cost)} <Coins size={14} /></>}
                    </button>
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'komunitas' && (
          <div className="page-content">
            <section className="page-title">
              <span className="eyebrow"><CircleUserRound size={15} /> KOMUNITAS ONLINE</span>
              <h1>Pemain, Perdagangan & Pos</h1>
              <p>
                {social.connected
                  ? `${social.players.length} pemain terhubung. Berkomunikasi, berdagang, dan kirim paket.`
                  : 'Server multiplayer sedang tidak terhubung.'}
              </p>
            </section>

            <div className="social-grid">
              <section className="social-panel chat-panel">
                <div className="social-panel-head"><h2>Obrolan Dunia</h2><span>{social.connected ? 'ONLINE' : 'OFFLINE'}</span></div>
                <div className="chat-log" aria-live="polite">
                  {social.messages.map((message) => (
                    <div key={message.id} className={message.senderId === profile.id ? 'chat-message own' : 'chat-message'}>
                      <strong>{message.senderName}</strong>
                      <p>{message.text}</p>
                      <small>{new Date(message.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</small>
                    </div>
                  ))}
                  {social.messages.length === 0 && <p className="empty-state">Belum ada pesan.</p>}
                </div>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!chatInput.trim()) return;
                    social.sendChat(chatInput);
                    setChatInput('');
                  }}
                  className="social-form"
                >
                  <input value={chatInput} onChange={(event) => setChatInput(event.target.value)} maxLength={140} placeholder="Kirim pesan dunia..." />
                  <button type="submit">Kirim</button>
                </form>
              </section>

              <section className="social-panel">
                <div className="social-panel-head"><h2>Pemain Aktif</h2><span>{social.players.length}</span></div>
                <div className="player-list">
                  {social.players.map((player) => (
                    <button
                      key={player.socketId}
                      className={player.personalId === profile.id ? 'current' : ''}
                      onClick={() => setTradeTarget(player.personalId)}
                    >
                      <span>{player.playerName.slice(0, 1).toUpperCase()}</span>
                      <div><strong>{player.playerName}</strong><small>{player.personalId}</small></div>
                      <em>{player.status === 'idle' ? 'Jelajah' : 'Bertarung'}</em>
                    </button>
                  ))}
                </div>
              </section>

              <section className="social-panel">
                <div className="social-panel-head"><h2>Pasar Antar-Pemain</h2><span>{social.tradeOffers.length} tawaran</span></div>
                <div className="social-form trade-form">
                  <input value={tradeTarget} onChange={(event) => setTradeTarget(event.target.value)} placeholder="ID pemain" />
                  <select value={tradeItem} onChange={(event) => setTradeItem(event.target.value)}>
                    {Object.keys(profile.inventory).map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                  <input type="number" min={1} max={99} value={tradeQuantity} onChange={(event) => setTradeQuantity(Number(event.target.value))} aria-label="Jumlah" />
                  <input type="number" min={0} value={tradePrice} onChange={(event) => setTradePrice(Number(event.target.value))} aria-label="Harga" />
                  <button
                    type="button"
                    onClick={() => {
                      if (!tradeTarget.trim()) return;
                      social.sendTrade(tradeTarget.trim(), tradeItem, tradeQuantity, tradePrice);
                    }}
                  >
                    Tawar
                  </button>
                </div>
                <div className="offer-list">
                  {social.tradeOffers.map((offer) => (
                    <article key={offer.id}>
                      <div><strong>{offer.fromName}</strong><span>{offer.quantity} {offer.item} • {formatCoins(offer.price)} koin</span></div>
                      <button onClick={() => social.acceptTrade(offer.id)}>Terima</button>
                    </article>
                  ))}
                  {social.tradeOffers.length === 0 && <p className="empty-state">Tidak ada tawaran masuk.</p>}
                </div>
              </section>

              <section className="social-panel">
                <div className="social-panel-head"><h2>Kantor Pos</h2><span>{social.parcels.length} paket</span></div>
                <div className="social-form post-form">
                  <input value={postTarget} onChange={(event) => setPostTarget(event.target.value)} placeholder="ID penerima" />
                  <select value={postItem} onChange={(event) => setPostItem(event.target.value)}>
                    {Object.keys(profile.inventory).map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                  <input type="number" min={1} max={99} value={postQuantity} onChange={(event) => setPostQuantity(Number(event.target.value))} aria-label="Jumlah paket" />
                  <input value={postMessage} onChange={(event) => setPostMessage(event.target.value)} maxLength={140} placeholder="Pesan..." />
                  <button
                    type="button"
                    onClick={() => {
                      if (!postTarget.trim()) return;
                      social.sendParcel(postTarget.trim(), postItem, postQuantity, postMessage);
                    }}
                  >
                    Kirim Paket
                  </button>
                </div>
                <div className="parcel-list">
                  {social.parcels.map((parcel) => (
                    <article key={parcel.id}>
                      <div><strong>Dari {parcel.fromName}</strong><span>{parcel.quantity} {parcel.item}</span><p>{parcel.message || 'Tanpa pesan.'}</p></div>
                      <button onClick={() => social.claimParcel(parcel.id)}>Ambil</button>
                    </article>
                  ))}
                  {social.parcels.length === 0 && <p className="empty-state">Kotak pos kosong.</p>}
                </div>
              </section>
            </div>
          </div>
        )}
      </main>

      <footer className="game-footer">
        <AppLogo />
        <span>TECHONLINE • BUILD YOUR FUTURE</span>
        <span>PROGRES TERSIMPAN OTOMATIS</span>
      </footer>

      {toast && <div className="toast" role="status"><Check size={18} /> {toast}</div>}
    </div>
  );
}
