import type { LucideIcon } from 'lucide-react';
import {
  Atom,
  Axe,
  BatteryCharging,
  Bike,
  Bot,
  BrainCircuit,
  Car,
  Compass,
  Cpu,
  Fish,
  Flame,
  Hammer,
  Home,
  Laptop,
  Lightbulb,
  Pickaxe,
  Plane,
  Rocket,
  Shield,
  Sprout,
  Sun,
  Swords,
  TrainFront,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react';
import type { CaveId } from './utils/worldMath';

export type TechEra =
  | 'kegelapan'
  | 'batu'
  | 'pertanian'
  | 'logam'
  | 'industri'
  | 'listrik'
  | 'digital'
  | 'mutakhir';

export const ERA_ORDER: TechEra[] = [
  'kegelapan',
  'batu',
  'pertanian',
  'logam',
  'industri',
  'listrik',
  'digital',
  'mutakhir',
];

export const ERA_LABELS: Record<TechEra, string> = {
  kegelapan: 'Era Kegelapan',
  batu: 'Zaman Batu & Api',
  pertanian: 'Era Agraria',
  logam: 'Era Metalurgi',
  industri: 'Revolusi Industri',
  listrik: 'Era Listrik',
  digital: 'Era Digital',
  mutakhir: 'Era Kecerdasan & Ekologi',
};

export const ERA_TITLES: Record<TechEra, string> = {
  kegelapan: 'Pengembara Tanpa Api',
  batu: 'Perintis Api & Batu',
  pertanian: 'Petani Peradaban',
  logam: 'Pandai Besi',
  industri: 'Insinyur Uap',
  listrik: 'Arsitek Energi',
  digital: 'Perekayasa Silikon',
  mutakhir: 'Pelopor Peradaban Hijau',
};

export const ERA_COLORS: Record<TechEra, string> = {
  kegelapan: '#7a827d',
  batu: '#d99a4e',
  pertanian: '#68b663',
  logam: '#c88855',
  industri: '#b67d5b',
  listrik: '#4eb8e5',
  digital: '#5390f5',
  mutakhir: '#25d09b',
};

export type ItemCategory = 'alam' | 'olahan' | 'alat' | 'senjata' | 'pakaian' | 'komponen' | 'konsumsi';

export interface ItemMeta {
  id: string;
  name: string;
  category: ItemCategory;
  era: TechEra;
  scienceNote: string;
  baseValue: number;
}

export type StrangeFishId =
  | 'ikan_lentera'
  | 'lele_kaca'
  | 'ikan_gergaji'
  | 'nautilus_pelangi'
  | 'belut_listrik'
  | 'koi_kristal';

export type WildBeastId =
  | 'serigala_gunung'
  | 'beruang_cadas'
  | 'macan_kabut'
  | 'babi_hutan';

export interface FishSpeciesMeta {
  id: StrangeFishId;
  name: string;
  scientificName: string;
  rarity: 'Umum' | 'Unik' | 'Langka' | 'Legendaris';
  habitat: string;
  lengthCm: string;
  colorHex: number;
  accentHex: number;
  xp: number;
  scienceNote: string;
  ecologicalRole: string;
}

export interface WildBeastSpeciesMeta {
  id: WildBeastId;
  name: string;
  scientificName: string;
  dangerLevel: 'Waspada' | 'Tinggi' | 'Sangat Berbahaya';
  habitat: string;
  maxHealth: number;
  attackDamage: number;
  moveSpeed: number;
  xp: number;
  drops: Record<string, number>;
  scienceNote: string;
  safetyTip: string;
}

export const FISH_SPECIES: FishSpeciesMeta[] = [
  {
    id: 'ikan_lentera',
    name: 'Ikan Lentera Kolam',
    scientificName: 'Photoblepharon lacustris',
    rarity: 'Umum',
    habitat: 'Telaga Teratai Desa & Kolam Tenang',
    lengthCm: '18–26 cm',
    colorHex: 0x1d4ed8,
    accentHex: 0x38bdf8,
    xp: 26,
    scienceNote: 'Menghasilkan cahaya biru kehijauan melalui bioluminesensi: reaksi enzim luciferin dengan oksigen.',
    ecologicalRole: 'Menarik plankton malam dan mengendalikan populasi jentik serangga air.',
  },
  {
    id: 'lele_kaca',
    name: 'Lele Kaca Transparan',
    scientificName: 'Kryptopterus vitreus',
    rarity: 'Umum',
    habitat: 'Telaga Jernih & Sungai Bening',
    lengthCm: '14–22 cm',
    colorHex: 0x99f6e4,
    accentHex: 0x2dd4bf,
    xp: 30,
    scienceNote: 'Otot dan jaringan tubuhnya hampir tanpa pigmen sehingga tulang punggungnya terlihat nyata untuk kamuflase.',
    ecologicalRole: 'Bioindikator kejernihan air kolam karena sensitif terhadap polusi endapan.',
  },
  {
    id: 'ikan_gergaji',
    name: 'Ikan Moncong Gergaji Mini',
    scientificName: 'Pristis pumilus',
    rarity: 'Unik',
    habitat: 'Kolam Kristal Hutan & Danau Purba',
    lengthCm: '42–65 cm',
    colorHex: 0xb45309,
    accentHex: 0xfbbf24,
    xp: 44,
    scienceNote: 'Rostrum bergeriginya dipenuhi elektroreseptor (ampula Lorenzini) untuk mendeteksi denyut listrik mangsa di lumpur.',
    ecologicalRole: 'Mengaduk sedimen dasar kolam sehingga oksigen tersirkulasi ke tumbuhan air.',
  },
  {
    id: 'nautilus_pelangi',
    name: 'Nautilus Pelangi Air Tawar',
    scientificName: 'Nautiloides iridis',
    rarity: 'Langka',
    habitat: 'Kolam Kristal Hutan & Sendang Dalam',
    lengthCm: '24–34 cm',
    colorHex: 0xc026d3,
    accentHex: 0xf472b6,
    xp: 62,
    scienceNote: 'Cangkang berbilik berisi gas nitrogen mengatur daya apung alami—inspirasi teknologi kapal selam modern.',
    ecologicalRole: 'Fosil hidup pemangsa krustasea kecil yang menjaga keseimbangan dasar perairan.',
  },
  {
    id: 'belut_listrik',
    name: 'Belut Voltase Nusantara',
    scientificName: 'Electrophorus orientalis',
    rarity: 'Langka',
    habitat: 'Danau Lumut Purba & Muara Gelap',
    lengthCm: '75–110 cm',
    colorHex: 0x0f766e,
    accentHex: 0xfacc15,
    xp: 74,
    scienceNote: 'Ribuan sel elektrosit tersusun seri seperti baterai biologis, memicu pulsa listrik hingga 400 Volt.',
    ecologicalRole: 'Inspirasi langsung penemuan baterai volta oleh Alessandro Volta tahun 1800.',
  },
  {
    id: 'koi_kristal',
    name: 'Koi Sisik Kristal',
    scientificName: 'Cyprinus prismatica',
    rarity: 'Legendaris',
    habitat: 'Semua Kolam Bumi (Lebih Sering dengan Joran Logam)',
    lengthCm: '35–52 cm',
    colorHex: 0xf97316,
    accentHex: 0xe0f2fe,
    xp: 110,
    scienceNote: 'Sisiknya mengandung kristal guanin heksagonal yang memantulkan spektrum cahaya seperti prisma optik alami.',
    ecologicalRole: 'Menyebarkan spora teratai & menjaga keseimbangan ganggang kolam.',
  },
];

export const WILD_BEAST_SPECIES: WildBeastSpeciesMeta[] = [
  {
    id: 'serigala_gunung',
    name: 'Serigala Puncak Kabut',
    scientificName: 'Canis lupus montanus',
    dangerLevel: 'Waspada',
    habitat: 'Lereng & Lembah Pegunungan Berbahaya',
    maxHealth: 68,
    attackDamage: 14,
    moveSpeed: 2.0,
    xp: 48,
    drops: { kulit: 2, daging: 1, taring_buas: 1 },
    scienceNote: 'Memiliki bulu ganda (undercoat tebal) yang menahan panas tubuh di ketinggian pegunungan dingin.',
    safetyTip: 'Tidak pernah masuk ke Desa Damai. Kenakan pakaian samak atau bawa Tombak sebelum mendaki gunung.',
  },
  {
    id: 'babi_hutan',
    name: 'Celeng Tanduk Batu',
    scientificName: 'Sus scrofa alpina',
    dangerLevel: 'Waspada',
    habitat: 'Hutan Lereng & Jurang Pegunungan',
    maxHealth: 84,
    attackDamage: 18,
    moveSpeed: 1.55,
    xp: 56,
    drops: { kulit: 3, daging: 2, taring_buas: 1 },
    scienceNote: 'Taring bawahnya terus tumbuh dan terasah oleh taring atas menjadi senjata pertahanan penggalian akar.',
    safetyTip: 'Gerakannya berat saat menyeruduk; jaga jarak atau serang dengan senjata logam.',
  },
  {
    id: 'macan_kabut',
    name: 'Macan Dahan Tebing',
    scientificName: 'Neofelis nebulosa',
    dangerLevel: 'Tinggi',
    habitat: 'Punggung Tebing Pegunungan Berbahaya',
    maxHealth: 105,
    attackDamage: 24,
    moveSpeed: 2.3,
    xp: 85,
    drops: { kulit: 3, daging: 2, taring_buas: 2 },
    scienceNote: 'Pergelangan kaki belakangnya dapat berputar fleksibel untuk menuruni lereng batu curam menghadap ke bawah.',
    safetyTip: 'Agresif terhadap pendaki. Siapkan Zirah Baja atau senjata jarak menengah sebelum mendekat.',
  },
  {
    id: 'beruang_cadas',
    name: 'Beruang Cadas Raya',
    scientificName: 'Ursus arctos saxum',
    dangerLevel: 'Sangat Berbahaya',
    habitat: 'Puncak Mineral & Goa Pegunungan Berbahaya',
    maxHealth: 145,
    attackDamage: 30,
    moveSpeed: 1.45,
    xp: 120,
    drops: { kulit: 4, daging: 3, cakar_gunung: 1 },
    scienceNote: 'Punuk bahu berotot besar memberinya tenaga gali luar biasa untuk membongkar sarang & batu mineral.',
    safetyTip: 'Predator terkuat Pegunungan Berbahaya. Kumpulkan Cakar Gunungnya untuk kerajinan nilai tinggi.',
  },
];

export const ITEMS: Record<string, ItemMeta> = {
  // Raw Earth Resources (gathered directly from biomes)
  kayu: {
    id: 'kayu',
    name: 'Kayu Gelondong',
    category: 'alam',
    era: 'kegelapan',
    scienceNote: 'Selulosa & lignin alami: bahan dasar gagang alat, joran pancing, konstruksi, dan bahan bakar.',
    baseValue: 6,
  },
  batu: {
    id: 'batu',
    name: 'Batu Rijang & Kali',
    category: 'alam',
    era: 'kegelapan',
    scienceNote: 'Silika padat yang dapat dibelah tajam (knapping) dan menghasilkan percikan api.',
    baseValue: 7,
  },
  serat: {
    id: 'serat',
    name: 'Serat Tumbuhan',
    category: 'alam',
    era: 'kegelapan',
    scienceNote: 'Serat rami dan kulit pohon lentur untuk tali pancing, ikatan kapak, dan tenun kain.',
    baseValue: 5,
  },
  tanah_liat: {
    id: 'tanah_liat',
    name: 'Tanah Liat',
    category: 'alam',
    era: 'kegelapan',
    scienceNote: 'Mineral silikat plastis dari tepian sungai untuk membuat batu bata dan tungku peleburan.',
    baseValue: 8,
  },
  bibit: {
    id: 'bibit',
    name: 'Bibit Padi Liar',
    category: 'alam',
    era: 'batu',
    scienceNote: 'Benih serealia unggul yang membutuhkan air, tanah gembur, dan cahaya matahari.',
    baseValue: 10,
  },
  bijih_besi: {
    id: 'bijih_besi',
    name: 'Bijih Besi (Hematit)',
    category: 'alam',
    era: 'pertanian',
    scienceNote: 'Oksida besi Fe2O3; dilebur bersama karbon (batu bara/arang) untuk menghasilkan besi tempa.',
    baseValue: 18,
  },
  bijih_tembaga: {
    id: 'bijih_tembaga',
    name: 'Bijih Tembaga',
    category: 'alam',
    era: 'pertanian',
    scienceNote: 'Logam konduktor panas dan listrik terbaik yang mudah ditempa sejak awal sejarah.',
    baseValue: 20,
  },
  batu_bara: {
    id: 'batu_bara',
    name: 'Batu Bara',
    category: 'alam',
    era: 'pertanian',
    scienceNote: 'Karbon fosil berenergi tinggi untuk memanaskan tungku metalurgi dan ketel uap.',
    baseValue: 16,
  },
  pasir_silika: {
    id: 'pasir_silika',
    name: 'Pasir Silika',
    category: 'alam',
    era: 'logam',
    scienceNote: 'Dioksida silikon (SiO2) dari tepi sungai yang dilebur menjadi kaca dan wafer silikon.',
    baseValue: 14,
  },
  kuarsa: {
    id: 'kuarsa',
    name: 'Kristal Kuarsa',
    category: 'alam',
    era: 'industri',
    scienceNote: 'Kristal piezoelektrik presisi tinggi untuk osilator komputer, optik laser, dan sensor.',
    baseValue: 42,
  },
  bijih_emas: {
    id: 'bijih_emas',
    name: 'Bijih Emas Aluvial',
    category: 'alam',
    era: 'logam',
    scienceNote: 'Logam mulia tahan korosi untuk konduktor mikrochip dan pencetakan koin perdagangan.',
    baseValue: 60,
  },
  perak: {
    id: 'perak',
    name: 'Bijih Perak Murni',
    category: 'alam',
    era: 'logam',
    scienceNote: 'Logam berkilau (Ag) dengan konduktivitas listrik dan termal tertinggi di antara semua unsur.',
    baseValue: 48,
  },
  berlian: {
    id: 'berlian',
    name: 'Berlian Kristal',
    category: 'alam',
    era: 'industri',
    scienceNote: 'Alotrop karbon berstruktur kristal kubik (Mohs 10); terkeras di alam untuk mata bor presisi & optik.',
    baseValue: 165,
  },
  kulit: {
    id: 'kulit',
    name: 'Kulit Hewan',
    category: 'alam',
    era: 'batu',
    scienceNote: 'Kulit alami hasil buruan yang disamak dengan tanin kulit kayu menjadi pelindung lentur.',
    baseValue: 14,
  },
  taring_buas: {
    id: 'taring_buas',
    name: 'Taring Predator Gunung',
    category: 'alam',
    era: 'pertanian',
    scienceNote: 'Enamel kalsium fosfat padat dari predator pegunungan; bukti ekosistem puncak.',
    baseValue: 38,
  },
  cakar_gunung: {
    id: 'cakar_gunung',
    name: 'Cakar Mineral Pegunungan',
    category: 'alam',
    era: 'logam',
    scienceNote: 'Keratin keras berujung mineral dari Beruang Cadas Raya yang jarang ditemui.',
    baseValue: 68,
  },
  daging: {
    id: 'daging',
    name: 'Daging Segar',
    category: 'konsumsi',
    era: 'kegelapan',
    scienceNote: 'Sumber protein; memasaknya di atas api membunuh bakteri dan meningkatkan energi.',
    baseValue: 12,
  },
  padi: {
    id: 'padi',
    name: 'Gabah Padi',
    category: 'konsumsi',
    era: 'pertanian',
    scienceNote: 'Karbohidrat utama hasil budidaya lahan basah yang menjadi fondasi pemukiman.',
    baseValue: 15,
  },

  // Varied Strange Fish (caught from ponds)
  ikan_lentera: {
    id: 'ikan_lentera',
    name: 'Ikan Lentera Kolam',
    category: 'konsumsi',
    era: 'kegelapan',
    scienceNote: 'Ikan bioluminesen penghasil cahaya biru alami dari reaksi enzim luciferin.',
    baseValue: 22,
  },
  lele_kaca: {
    id: 'lele_kaca',
    name: 'Lele Kaca Transparan',
    category: 'konsumsi',
    era: 'kegelapan',
    scienceNote: 'Tubuh bening nyaris tanpa pigmen; bioindikator air kolam jernih.',
    baseValue: 26,
  },
  ikan_gergaji: {
    id: 'ikan_gergaji',
    name: 'Ikan Moncong Gergaji',
    category: 'konsumsi',
    era: 'batu',
    scienceNote: 'Moncong bergerigi berkemampuan elektroresepsi untuk mencari mangsa di dasar kolam.',
    baseValue: 40,
  },
  nautilus_pelangi: {
    id: 'nautilus_pelangi',
    name: 'Nautilus Pelangi',
    category: 'alam',
    era: 'batu',
    scienceNote: 'Moluska berbilik gas pengatur daya apung alami yang menginspirasi kapal selam.',
    baseValue: 58,
  },
  belut_listrik: {
    id: 'belut_listrik',
    name: 'Belut Voltase',
    category: 'alam',
    era: 'pertanian',
    scienceNote: 'Sel elektrosit tersusun seri layaknya baterai hidup yang menghasilkan kejutan listrik.',
    baseValue: 74,
  },
  koi_kristal: {
    id: 'koi_kristal',
    name: 'Koi Sisik Kristal',
    category: 'alam',
    era: 'logam',
    scienceNote: 'Sisik berstruktur kristal guanin yang membiaskan spektrum pelangi di bawah air.',
    baseValue: 110,
  },

  // Refined & Smelted Materials
  arang: {
    id: 'arang',
    name: 'Arang Kayu',
    category: 'olahan',
    era: 'batu',
    scienceNote: 'Pirolisis kayu minim oksigen menghasilkan karbon murni yang membakar lebih panas.',
    baseValue: 14,
  },
  bata: {
    id: 'bata',
    name: 'Bata Bakar',
    category: 'olahan',
    era: 'pertanian',
    scienceNote: 'Tanah liat yang dibakar pada 900°C menjadi material bangunan dan dinding tungku tahan panas.',
    baseValue: 18,
  },
  besi_tempa: {
    id: 'besi_tempa',
    name: 'Batangan Besi',
    category: 'olahan',
    era: 'logam',
    scienceNote: 'Hasil reduksi bijih besi dalam tungku panas; jauh lebih kuat dan ulet daripada batu.',
    baseValue: 40,
  },
  tembaga_murni: {
    id: 'tembaga_murni',
    name: 'Kawat Tembaga',
    category: 'olahan',
    era: 'logam',
    scienceNote: 'Tembaga murni yang ditarik menjadi gulungan konduktor untuk dinamo dan kelistrikan.',
    baseValue: 44,
  },
  baja: {
    id: 'baja',
    name: 'Pelat Baja',
    category: 'olahan',
    era: 'industri',
    scienceNote: 'Paduan besi dengan kadar karbon terkontrol (~0,8%) yang sangat keras untuk mesin & zirah.',
    baseValue: 75,
  },
  kaca_silikon: {
    id: 'kaca_silikon',
    name: 'Kaca & Wafer Silikon',
    category: 'olahan',
    era: 'listrik',
    scienceNote: 'Silika murni untuk panel surya, lensa, dan substrat semikonduktor komputer.',
    baseValue: 82,
  },
  mesin_kecil: {
    id: 'mesin_kecil',
    name: 'Roda Gigi & Piston',
    category: 'komponen',
    era: 'industri',
    scienceNote: 'Mekanisme konversi gerak bolak-balik uap menjadi rotasi mekanis yang presisi.',
    baseValue: 115,
  },
  baterai: {
    id: 'baterai',
    name: 'Sel Baterai',
    category: 'komponen',
    era: 'listrik',
    scienceNote: 'Sel elektrokimia penyimpan energi listrik arus searah untuk perangkat bergerak.',
    baseValue: 165,
  },
  chip: {
    id: 'chip',
    name: 'Prosesor Silikon',
    category: 'komponen',
    era: 'digital',
    scienceNote: 'Jutaan gerbang logika transistor pada wafer silikon dengan jalur tembaga & emas.',
    baseValue: 280,
  },
  panel_surya: {
    id: 'panel_surya',
    name: 'Panel Surya',
    category: 'komponen',
    era: 'mutakhir',
    scienceNote: 'Sel fotovoltaik yang mengubah foton matahari langsung menjadi energi listrik bersih.',
    baseValue: 340,
  },
  daging_bakar: {
    id: 'daging_bakar',
    name: 'Daging Panggang',
    category: 'konsumsi',
    era: 'batu',
    scienceNote: 'Protein matang yang memulihkan +45 HP dan +30 Stamina secara instan.',
    baseValue: 26,
  },
  ikan_bakar: {
    id: 'ikan_bakar',
    name: 'Ikan Kolam Panggang',
    category: 'konsumsi',
    era: 'kegelapan',
    scienceNote: 'Asam lemak omega-3 & protein ikan yang dipanggang hangat; memulihkan +50 HP & +40 Stamina.',
    baseValue: 34,
  },
  sup_ikan_herbal: {
    id: 'sup_ikan_herbal',
    name: 'Sup Ikan Nutrisi',
    category: 'konsumsi',
    era: 'pertanian',
    scienceNote: 'Kaldu ikan kaya mineral & karbohidrat padi yang memulihkan +80 HP & +65 Stamina.',
    baseValue: 56,
  },
  nasi_hangat: {
    id: 'nasi_hangat',
    name: 'Nasi Energi',
    category: 'konsumsi',
    era: 'pertanian',
    scienceNote: 'Pangan hasil panen yang dimasak bersih; memulihkan +60 HP dan +50 Stamina.',
    baseValue: 32,
  },

  // Drop Bos Monster Gua (berguna untuk bertahan hidup & mempercepat kemajuan teknologi)
  taring_bos_gua: {
    id: 'taring_bos_gua',
    name: 'Taring Raja Gua',
    category: 'komponen',
    era: 'logam',
    scienceNote: 'Drop Bos Gua Pindul/Atap: tulang mineral super padat untuk merakit asesoris HP & sup survival.',
    baseValue: 145,
  },
  inti_kristal_gua: {
    id: 'inti_kristal_gua',
    name: 'Inti Kristal Gua',
    category: 'komponen',
    era: 'listrik',
    scienceNote: 'Drop Bos Gua: resonator energi padat yang dapat diolah menjadi baterai, chip, atau asesoris HP.',
    baseValue: 185,
  },
  relik_mesin_kuno: {
    id: 'relik_mesin_kuno',
    name: 'Relik Roda Purba',
    category: 'komponen',
    era: 'industri',
    scienceNote: 'Drop Bos Gua: komponen logam kuno siap lebur menjadi baja berkualitas tinggi & mikroprosesor.',
    baseValue: 160,
  },
  sel_surya_purba: {
    id: 'sel_surya_purba',
    name: 'Sel Foton Purba',
    category: 'komponen',
    era: 'mutakhir',
    scienceNote: 'Drop Bos Gua Lv. tinggi: kristal fotovoltaik langka untuk merakit Panel Surya & Lencana Inti.',
    baseValue: 260,
  },

  // Asesoris Penambah HP & Perlindungan
  jimat_giok: {
    id: 'jimat_giok',
    name: 'Gelang Batu Giok',
    category: 'pakaian',
    era: 'batu',
    scienceNote: 'Asesoris pergelangan penstabil stamina & vitalitas (+35 HP Maks & +2 Pertahanan).',
    baseValue: 55,
  },
  kalung_taring: {
    id: 'kalung_taring',
    name: 'Kalung Taring Buas',
    category: 'pakaian',
    era: 'pertanian',
    scienceNote: 'Kalung taring predator penambah daya tahan & semangat tempur (+75 HP Maks, +5 DEF, +4 ATK).',
    baseValue: 120,
  },
  cincin_perak_gua: {
    id: 'cincin_perak_gua',
    name: 'Cincin Perak Kuarsa',
    category: 'pakaian',
    era: 'logam',
    scienceNote: 'Asesoris perak murni dari Gua Pintu untuk mempertebal vitalitas penambang (+120 HP Maks, +8 DEF).',
    baseValue: 190,
  },
  sabuk_kristal: {
    id: 'sabuk_kristal',
    name: 'Sabuk Relik Bos Gua',
    category: 'pakaian',
    era: 'industri',
    scienceNote: 'Sabuk tempur hasil jarahan Bos Gua yang memperkuat ketahanan fisik (+180 HP Maks, +12 DEF, +8 ATK).',
    baseValue: 340,
  },
  inti_nusantara: {
    id: 'inti_nusantara',
    name: 'Lencana Inti Nusantara',
    category: 'pakaian',
    era: 'mutakhir',
    scienceNote: 'Asesoris puncak penjelajah Nusantara berdaya kristal surya (+260 HP Maks, +18 DEF, +14 ATK).',
    baseValue: 620,
  },

  // Tools & Crafted Equipment (including Fishing Rods!)
  obor: {
    id: 'obor',
    name: 'Obor Damar',
    category: 'alat',
    era: 'kegelapan',
    scienceNote: 'Pembakaran serat dan kayu yang memancarkan cahaya untuk menembus era kegelapan.',
    baseValue: 18,
  },
  pancing_bambu: {
    id: 'pancing_bambu',
    name: 'Joran Pancing Bambu',
    category: 'alat',
    era: 'kegelapan',
    scienceNote: 'Prinsip tuas lentur & tali serat terpilin dengan kail batu asah untuk memancing ikan kolam.',
    baseValue: 26,
  },
  kapak_batu: {
    id: 'kapak_batu',
    name: 'Kapak & Beliung Batu',
    category: 'alat',
    era: 'batu',
    scienceNote: 'Alat tumbuk berikat serat yang menggandakan hasil penebangan kayu dan pemecahan batu.',
    baseValue: 28,
  },
  cangkul: {
    id: 'cangkul',
    name: 'Cangkul Pertanian',
    category: 'alat',
    era: 'pertanian',
    scienceNote: 'Memadukan bilah bijih besi, batu asah, dan gagang kayu untuk menggemburkan tanah subur.',
    baseValue: 62,
  },
  beliung_besi: {
    id: 'beliung_besi',
    name: 'Beliung Tempa Besi',
    category: 'alat',
    era: 'logam',
    scienceNote: 'Alat tambang berujung besi keras untuk mengekstrak urat bijih dalam dan kuarsa.',
    baseValue: 95,
  },
  pancing_logam: {
    id: 'pancing_logam',
    name: 'Joran Katrol Besi-Kuarsa',
    category: 'alat',
    era: 'logam',
    scienceNote: 'Sistem katrol mekanis & joran baja lentur yang meningkatkan peluang menangkap ikan langka.',
    baseValue: 135,
  },
  bor_uap: {
    id: 'bor_uap',
    name: 'Bor Mekanis Uap',
    category: 'alat',
    era: 'industri',
    scienceNote: 'Bor putar bertenaga piston baja yang meningkatkan perolehan sumber daya hingga 3x lipat.',
    baseValue: 220,
  },
  pemindai_kuantum: {
    id: 'pemindai_kuantum',
    name: 'Ekstraktor Laser Surya',
    category: 'alat',
    era: 'mutakhir',
    scienceNote: 'Pemotong berkas terfokus berdaya surya tanpa limbah untuk menambang mineral presisi.',
    baseValue: 540,
  },
};

export interface Technology {
  id: string;
  name: string;
  era: TechEra;
  cost: number;
  xp: number;
  description: string;
  sciencePrinciple: string;
  benefit: string;
  icon: LucideIcon;
  required?: string;
  materialRequirement?: Record<string, number>;
  quizPrompt: {
    question: string;
    options: [string, string, string];
    correct: number;
    explanation: string;
  };
}

export const TECHNOLOGIES: Technology[] = [
  {
    id: 'api',
    name: 'Pengendalian Api',
    era: 'batu',
    cost: 0,
    xp: 90,
    description: 'Menciptakan percikan api dari benturan batu rijang, ranting kering, dan serat.',
    sciencePrinciple: 'Segitiga Api: panas gesekan + bahan bakar selulosa + oksigen udara.',
    benefit: 'Menyingkirkan kegelapan dunia, membuka pemanggangan daging & ikan serta arang.',
    icon: Flame,
    materialRequirement: { kayu: 2, batu: 2, serat: 2 },
    quizPrompt: {
      question: 'Tiga unsur fisik apa yang wajib ada agar pembakaran api dapat menyala?',
      options: [
        'Panas, Bahan Bakar, dan Oksigen',
        'Air, Tanah Liat, dan Nitrogen',
        'Batu Bara, Besi, dan Gelap',
      ],
      correct: 0,
      explanation: 'Segitiga Api terdiri dari panas (energi aktivasi), bahan bakar, dan oksigen sebagai pengoksidasi.',
    },
  },
  {
    id: 'pertanian',
    name: 'Pertanian & Cangkul',
    era: 'pertanian',
    cost: 0,
    xp: 160,
    description: 'Mengolah tanah subur dengan cangkul berbilah bijih besi, kayu, dan batu asah.',
    sciencePrinciple: 'Aerasi tanah meningkatkan oksigen akar dan siklus nitrogen bagi pertumbuhan padi.',
    benefit: 'Membuka budidaya lahan pertanian tetap dan konstruksi bata.',
    icon: Sprout,
    required: 'api',
    materialRequirement: { kayu: 3, batu: 2, bijih_besi: 1 },
    quizPrompt: {
      question: 'Mengapa tanah perlu digemburkan dengan cangkul sebelum menanam bibit padi?',
      options: [
        'Agar akar mendapat sirkulasi udara dan resapan air yang baik',
        'Agar tanah berubah menjadi logam besi murni',
        'Untuk mencegah sinar matahari menyentuh daun',
      ],
      correct: 0,
      explanation: 'Penggemburan (aerasi) melonggarkan pori tanah sehingga air, mineral, dan oksigen mudah diserap akar.',
    },
  },
  {
    id: 'metalurgi',
    name: 'Metalurgi & Tungku Lebur',
    era: 'logam',
    cost: 0,
    xp: 260,
    description: 'Membangun tungku bata tahan api untuk mereduksi bijih besi dan tembaga menggunakan karbon.',
    sciencePrinciple: 'Reaksi Reduksi (Smelting): Fe2O3 + 3CO → 2Fe + 3CO2 pada suhu > 1.100°C.',
    benefit: 'Membuka peleburan Besi Tempa, Joran Katrol Besi, dan Pencetakan Koin Emas.',
    icon: Hammer,
    required: 'pertanian',
    materialRequirement: { tanah_liat: 4, bijih_besi: 3, batu_bara: 2 },
    quizPrompt: {
      question: 'Apa fungsi batu bara/arang saat melebur bijih besi di dalam tungku panas?',
      options: [
        'Menghasilkan panas tinggi sekaligus karbon untuk mengikat oksigen dari bijih besi',
        'Mendinginkan besi agar cepat membeku menjadi es',
        'Mengubah warna tanah liat menjadi kaca biru',
      ],
      correct: 0,
      explanation: 'Karbon bereaksi dengan oksigen dalam oksida besi (reduksi), membebaskan logam besi murni.',
    },
  },
  {
    id: 'mesin-uap',
    name: 'Mesin Uap & Mekanika',
    era: 'industri',
    cost: 300,
    xp: 420,
    description: 'Mengubah energi panas pembakaran batu bara menjadi tekanan uap penggerak piston baja.',
    sciencePrinciple: 'Termodinamika: ekspansi uap air bertekanan mendorong torak menjadi kerja mekanik.',
    benefit: 'Membuka produksi baja, bor uap, senjata bertekanan, dan lokomotif cepat.',
    icon: TrainFront,
    required: 'metalurgi',
    materialRequirement: { besi_tempa: 3, batu_bara: 4, tembaga_murni: 2 },
    quizPrompt: {
      question: 'Prinsip fisika utama apa yang menggerakkan piston pada mesin uap?',
      options: [
        'Tekanan ekspansi uap air panas yang diubah menjadi gerak mekanis',
        'Tarikan gravitasi bulan terhadap air laut',
        'Gelombang radio dari menara tembaga',
      ],
      correct: 0,
      explanation: 'Air yang dipanaskan mengembang menjadi uap bertekanan tinggi dan mendorong piston secara mekanis.',
    },
  },
  {
    id: 'listrik',
    name: 'Induksi Listrik & Baterai',
    era: 'listrik',
    cost: 680,
    xp: 650,
    description: 'Memanfaatkan induksi elektromagnetik pada kumparan tembaga untuk membangkitkan arus listrik.',
    sciencePrinciple: 'Hukum Faraday: perubahan fluks magnet dalam kumparan tembaga menghasilkan tegangan listrik.',
    benefit: 'Membuka kabel tembaga, sel baterai, penerangan kota, dan mobil elektrik.',
    icon: Zap,
    required: 'mesin-uap',
    materialRequirement: { tembaga_murni: 4, baja: 2, kaca_silikon: 1 },
    quizPrompt: {
      question: 'Mengapa kumparan tembaga digunakan pada generator dan kabel listrik?',
      options: [
        'Tembaga memiliki hambatan listrik rendah sehingga sangat efisien menghantarkan elektron',
        'Tembaga lebih ringan daripada udara',
        'Tembaga tidak dapat meleleh pada suhu berapa pun',
      ],
      correct: 0,
      explanation: 'Tembaga punya konduktivitas listrik sangat tinggi dengan kehilangan energi panas yang minimal.',
    },
  },
  {
    id: 'komputer',
    name: 'Semikonduktor & Komputasi',
    era: 'digital',
    cost: 1400,
    xp: 980,
    description: 'Memurnikan pasir silika menjadi wafer silikon dan merangkai jutaan gerbang logika.',
    sciencePrinciple: 'Semikonduktor silikon didoping agar mampu bertindak sebagai sakelar biner (0 & 1) berkecepatan tinggi.',
    benefit: 'Membuka prosesor silikon, instrumen presisi, dan jaringan informasi.',
    icon: Cpu,
    required: 'listrik',
    materialRequirement: { kaca_silikon: 3, tembaga_murni: 3, kuarsa: 2 },
    quizPrompt: {
      question: 'Bahan alam utama apa yang dimurnikan menjadi wafer semikonduktor chip komputer?',
      options: [
        'Silikon dari pasir silika dan kuarsa',
        'Serat kapas dan tanah gambut',
        'Arang kayu bakar biasa',
      ],
      correct: 0,
      explanation: 'Silikon murni dari silika (SiO2) menjadi bahan dasar transistor pada hampir semua mikroprosesor modern.',
    },
  },
  {
    id: 'internet',
    name: 'Jaringan Global & Data',
    era: 'digital',
    cost: 2400,
    xp: 1450,
    description: 'Menghubungkan komputasi melalui serat optik kaca dan gelombang elektromagnetik.',
    sciencePrinciple: 'Total Internal Reflection memandu pulsa cahaya data melalui serat kaca silika murni.',
    benefit: 'Menambah +25% nilai pengetahuan & akses komunikasi jarak jauh.',
    icon: Wifi,
    required: 'komputer',
    materialRequirement: { chip: 2, kaca_silikon: 3, baterai: 2 },
    quizPrompt: {
      question: 'Bagaimana kabel serat optik mengirimkan data internet dengan kecepatan sangat tinggi?',
      options: [
        'Memantulkan pulsa cahaya laser di dalam inti kaca silika murni',
        'Mengalirkan air bertekanan tinggi lewat pipa besi',
        'Menggunakan asap dari pembakaran batu bara',
      ],
      correct: 0,
      explanation: 'Cahaya membawa bit data melalui pemantulan internal sempurna di sepanjang serat kaca yang sangat jernih.',
    },
  },
  {
    id: 'ai',
    name: 'Kecerdasan Buatan & Energi Bersih',
    era: 'mutakhir',
    cost: 4200,
    xp: 2200,
    description: 'Mengintegrasikan panel fotovoltaik surya, baterai densitas tinggi, dan komputasi cerdas berkelanjutan.',
    sciencePrinciple: 'Efek Fotovoltaik & Pembelajaran Mesin: energi matahari menggerakkan sistem adaptif tanpa emisi karbon.',
    benefit: 'Mencapai Era Mutakhir: Exo-Armor, Ekstraktor Laser Surya, Villa Ekologi, & Pesawat Listrik.',
    icon: BrainCircuit,
    required: 'internet',
    materialRequirement: { chip: 3, baterai: 3, kuarsa: 3 },
    quizPrompt: {
      question: 'Mengapa kombinasi panel surya dan penyimpanan baterai penting bagi peradaban berkelanjutan?',
      options: [
        'Menangkap energi terbarukan matahari tanpa membakar bahan bakar fosil dan menyimpannya saat malam',
        'Menghentikan rotasi bumi agar siang hari permanen',
        'Menghapus seluruh pohon dari permukaan bumi',
      ],
      correct: 0,
      explanation: 'Energi surya + baterai menyediakan daya bersih berkesinambungan tanpa menguras cadangan fosil.',
    },
  },
];

export interface CraftingRecipe {
  id: string;
  outputId: string;
  outputName: string;
  outputAmount: number;
  category: 'olahan' | 'alat' | 'senjata' | 'pakaian' | 'komponen' | 'konsumsi';
  era: TechEra;
  requiredTech?: string;
  requirements: Record<string, number>;
  xp: number;
  coinsReward?: number;
  description: string;
  scienceFact: string;
}

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  // Era Kegelapan -> Zaman Batu
  {
    id: 'craft-obor',
    outputId: 'obor',
    outputName: 'Obor Damar',
    outputAmount: 1,
    category: 'alat',
    era: 'kegelapan',
    requirements: { kayu: 2, serat: 1, batu: 1 },
    xp: 35,
    description: 'Obor tangan pertama untuk menerangi hutan gelap dan mengusir rasa takut.',
    scienceFact: 'Gesekan batu rijang memicu percikan panas ke serat kering yang mudah terbakar.',
  },
  {
    id: 'craft-pancing-bambu',
    outputId: 'pancing_bambu',
    outputName: 'Joran Pancing Bambu',
    outputAmount: 1,
    category: 'alat',
    era: 'kegelapan',
    requirements: { kayu: 2, serat: 2, batu: 1 },
    xp: 45,
    description: 'Alat pancing pertama untuk memancing ikan-ikan aneh di Telaga Desa & Danau Purba.',
    scienceFact: 'Tuas bambu elastis menyerap sentakan tarikan ikan sehingga tali serat tidak mudah putus.',
  },
  {
    id: 'craft-kapak-batu',
    outputId: 'kapak_batu',
    outputName: 'Kapak & Beliung Batu',
    outputAmount: 1,
    category: 'alat',
    era: 'batu',
    requiredTech: 'api',
    requirements: { kayu: 2, batu: 2, serat: 2 },
    xp: 55,
    description: 'Alat kerja awal yang menggandakan hasil tebangan kayu dan pecahan batu.',
    scienceFact: 'Ikatan serat menyebarkan gaya tumbukan agar mata batu tidak lepas dari gagang kayu.',
  },
  {
    id: 'smelt-arang',
    outputId: 'arang',
    outputName: 'Arang Kayu',
    outputAmount: 2,
    category: 'olahan',
    era: 'batu',
    requiredTech: 'api',
    requirements: { kayu: 3, batu: 1 },
    xp: 28,
    description: 'Kayu yang dibakar tertutup tanah menghasilkan karbon panas tinggi.',
    scienceFact: 'Pirolisis menguapkan air & tar sehingga menyisakan karbon padat berkalori tinggi.',
  },
  {
    id: 'cook-daging',
    outputId: 'daging_bakar',
    outputName: 'Daging Panggang',
    outputAmount: 1,
    category: 'konsumsi',
    era: 'batu',
    requiredTech: 'api',
    requirements: { daging: 1, kayu: 1 },
    xp: 22,
    description: 'Makanan bergizi yang memulihkan +45 HP dan +30 Stamina.',
    scienceFact: 'Pemanasan > 75°C mendenaturasi protein sehingga lebih mudah dicerna tubuh manusia.',
  },
  {
    id: 'cook-ikan-bakar',
    outputId: 'ikan_bakar',
    outputName: 'Ikan Kolam Panggang',
    outputAmount: 1,
    category: 'konsumsi',
    era: 'batu',
    requiredTech: 'api',
    requirements: { ikan_lentera: 1, kayu: 1 },
    xp: 32,
    description: 'Ikan lentera panggang kaya protein yang memulihkan +50 HP & +40 Stamina.',
    scienceFact: 'Panas memutus ikatan bakteri sekaligus mempertahankan asam lemak sehat omega-3.',
  },
  // Era Agraria
  {
    id: 'craft-cangkul',
    outputId: 'cangkul',
    outputName: 'Cangkul Pertanian',
    outputAmount: 1,
    category: 'alat',
    era: 'pertanian',
    requiredTech: 'api',
    requirements: { kayu: 2, batu: 2, bijih_besi: 1 },
    xp: 95,
    description: 'Cangkul kokoh untuk menggemburkan tanah dan memulai pertanian.',
    scienceFact: 'Gagang kayu meredam getaran, batu mengasah bilah, dan bijih besi memberi ketahanan gali.',
  },
  {
    id: 'fire-bata',
    outputId: 'bata',
    outputName: 'Bata Bakar',
    outputAmount: 2,
    category: 'olahan',
    era: 'pertanian',
    requiredTech: 'pertanian',
    requirements: { tanah_liat: 3, arang: 1 },
    xp: 45,
    description: 'Batu bata merah keras untuk membangun rumah permanen dan tungku peleburan.',
    scienceFact: 'Pembakaran mengikat partikel silikat tanah liat secara permanen (vitrifikasi ringan).',
  },
  {
    id: 'cook-nasi',
    outputId: 'nasi_hangat',
    outputName: 'Nasi Energi',
    outputAmount: 2,
    category: 'konsumsi',
    era: 'pertanian',
    requiredTech: 'pertanian',
    requirements: { padi: 2, kayu: 1 },
    xp: 38,
    description: 'Pangan utama hasil panen sendiri (+60 HP & +50 Stamina).',
    scienceFact: 'Gelatinisasi pati beras dengan panas air membuat energi karbohidrat cepat diserap.',
  },
  {
    id: 'cook-sup-ikan',
    outputId: 'sup_ikan_herbal',
    outputName: 'Sup Ikan Nutrisi',
    outputAmount: 1,
    category: 'konsumsi',
    era: 'pertanian',
    requiredTech: 'pertanian',
    requirements: { lele_kaca: 1, padi: 1, kayu: 1 },
    xp: 55,
    description: 'Sajian kaldu ikan lele kaca dan beras hangat (+80 HP & +65 Stamina).',
    scienceFact: 'Ekstraksi kaldu melarutkan mineral kalsium dan kolagen menjadi cairan mudah serap.',
  },
  // Era Metalurgi
  {
    id: 'smelt-besi',
    outputId: 'besi_tempa',
    outputName: 'Batangan Besi',
    outputAmount: 2,
    category: 'olahan',
    era: 'logam',
    requiredTech: 'metalurgi',
    requirements: { bijih_besi: 2, batu_bara: 1 },
    xp: 68,
    description: 'Melebur bijih besi bersama batu bara menjadi batangan besi siap tempa.',
    scienceFact: 'Karbon mereduksi oksida besi (Fe2O3) menjadi logam besi murni di suhu tinggi.',
  },
  {
    id: 'smelt-tembaga',
    outputId: 'tembaga_murni',
    outputName: 'Kawat Tembaga',
    outputAmount: 2,
    category: 'olahan',
    era: 'logam',
    requiredTech: 'metalurgi',
    requirements: { bijih_tembaga: 2, arang: 1 },
    xp: 68,
    description: 'Logam konduktor untuk kelistrikan, lilitan dinamo, dan komponen.',
    scienceFact: 'Tembaga melebur pada 1.085°C dan sangat lentur ditarik menjadi kawat halus.',
  },
  {
    id: 'craft-beliung-besi',
    outputId: 'beliung_besi',
    outputName: 'Beliung Tempa Besi',
    outputAmount: 1,
    category: 'alat',
    era: 'logam',
    requiredTech: 'metalurgi',
    requirements: { besi_tempa: 2, kayu: 2, kulit: 1 },
    xp: 120,
    description: 'Mempercepat penambangan mineral keras seperti kuarsa dan emas.',
    scienceFact: 'Besi tempa berujung runcing memusatkan tekanan pada retakan kristal batuan.',
  },
  {
    id: 'craft-pancing-logam',
    outputId: 'pancing_logam',
    outputName: 'Joran Katrol Besi-Kuarsa',
    outputAmount: 1,
    category: 'alat',
    era: 'logam',
    requiredTech: 'metalurgi',
    requirements: { besi_tempa: 2, serat: 3, kuarsa: 1 },
    xp: 140,
    description: 'Joran berkekuatan tinggi dengan sistem katrol untuk menarik ikan langka & legendaris.',
    scienceFact: 'Roda katrol menggandakan gaya mekanis gulungan saat menghadapi ikan air dalam.',
  },
  {
    id: 'mint-koin-emas',
    outputId: 'koin_mint',
    outputName: 'Cetak 120 Koin Emas',
    outputAmount: 1,
    category: 'olahan',
    era: 'logam',
    requiredTech: 'metalurgi',
    requirements: { bijih_emas: 1, batu_bara: 1 },
    xp: 80,
    coinsReward: 120,
    description: 'Memurnikan bijih emas aluvial menjadi 120 koin perdagangan antar-pemain.',
    scienceFact: 'Emas tidak berkarat dan mudah dicetak presisi sehingga menjadi standar alat tukar.',
  },
  {
    id: 'mint-koin-perak',
    outputId: 'koin_mint',
    outputName: 'Cetak 75 Koin Perak',
    outputAmount: 1,
    category: 'olahan',
    era: 'logam',
    requiredTech: 'metalurgi',
    requirements: { perak: 1, batu_bara: 1 },
    xp: 64,
    coinsReward: 75,
    description: 'Mencetak perak gua menjadi dirham perak senilai 75 koin perdagangan.',
    scienceFact: 'Perak murni lebih ringan daripada emas namun memiliki titik lebur tinggi (961,8°C) dan kilau kuat.',
  },
  {
    id: 'polish-berlian-optik',
    outputId: 'kaca_silikon',
    outputName: 'Pemotong Kristal Berlian',
    outputAmount: 3,
    category: 'olahan',
    era: 'industri',
    requiredTech: 'mesin-uap',
    requirements: { berlian: 1, pasir_silika: 2 },
    xp: 160,
    coinsReward: 90,
    description: 'Menggunakan kekerasan berlian untuk membelah wafer & kaca optik presisi tinggi.',
    scienceFact: 'Ikatan kovalen tetrahedral karbon pada berlian memberinya skala kekerasan tertinggi (10 Mohs).',
  },
  // Era Industri
  {
    id: 'smelt-baja',
    outputId: 'baja',
    outputName: 'Pelat Baja',
    outputAmount: 2,
    category: 'olahan',
    era: 'industri',
    requiredTech: 'mesin-uap',
    requirements: { besi_tempa: 2, batu_bara: 2 },
    xp: 95,
    description: 'Paduan besi-karbon berkekuatan tarik tinggi untuk mesin dan pelindung.',
    scienceFact: 'Kadar karbon 0,2%–1,5% mengunci dislokasi atom besi sehingga logam jauh lebih keras.',
  },
  {
    id: 'craft-mesin-kecil',
    outputId: 'mesin_kecil',
    outputName: 'Roda Gigi & Piston',
    outputAmount: 1,
    category: 'komponen',
    era: 'industri',
    requiredTech: 'mesin-uap',
    requirements: { baja: 2, tembaga_murni: 1 },
    xp: 130,
    description: 'Komponen mekanis inti untuk bor uap dan kendaraan bermesin.',
    scienceFact: 'Roda gigi mengalikan torsi sekaligus memindahkan daya putar dengan presisi.',
  },
  {
    id: 'craft-bor-uap',
    outputId: 'bor_uap',
    outputName: 'Bor Mekanis Uap',
    outputAmount: 1,
    category: 'alat',
    era: 'industri',
    requiredTech: 'mesin-uap',
    requirements: { baja: 2, mesin_kecil: 1, batu_bara: 2 },
    xp: 185,
    description: 'Alat tambang industri yang meningkatkan hasil panen mineral secara drastis.',
    scienceFact: 'Ekspansi uap memberi torsi kontinu sehingga penambangan 3x lebih efisien.',
  },
  // Era Listrik & Digital & Mutakhir
  {
    id: 'smelt-kaca-silikon',
    outputId: 'kaca_silikon',
    outputName: 'Kaca & Wafer Silikon',
    outputAmount: 2,
    category: 'olahan',
    era: 'listrik',
    requiredTech: 'metalurgi',
    requirements: { pasir_silika: 3, batu_bara: 2 },
    xp: 110,
    description: 'Melebur pasir silika murni menjadi lembaran kaca dan bahan semikonduktor.',
    scienceFact: 'Silika murni dilebur di atas 1.600°C lalu didinginkan terkontrol menjadi kristal silikon.',
  },
  {
    id: 'craft-baterai',
    outputId: 'baterai',
    outputName: 'Sel Baterai',
    outputAmount: 1,
    category: 'komponen',
    era: 'listrik',
    requiredTech: 'listrik',
    requirements: { tembaga_murni: 2, besi_tempa: 1, batu_bara: 2 },
    xp: 145,
    description: 'Penyimpan energi listrik portabel untuk peralatan modern & mobil listrik.',
    scienceFact: 'Reaksi redoks antara anoda dan katoda memindahkan elektron melalui sirkuit luar.',
  },
  {
    id: 'craft-chip',
    outputId: 'chip',
    outputName: 'Prosesor Silikon',
    outputAmount: 1,
    category: 'komponen',
    era: 'digital',
    requiredTech: 'komputer',
    requirements: { kaca_silikon: 2, tembaga_murni: 2, kuarsa: 1, bijih_emas: 1 },
    xp: 260,
    description: 'Otak elektronik untuk komputer, sensor, robot asisten, dan teknologi AI.',
    scienceFact: 'Fotolitografi mencetak miliaran transistor mikroskopis di atas wafer silikon murni.',
  },
  {
    id: 'craft-panel-surya',
    outputId: 'panel_surya',
    outputName: 'Panel Surya',
    outputAmount: 1,
    category: 'komponen',
    era: 'mutakhir',
    requiredTech: 'ai',
    requirements: { kaca_silikon: 2, tembaga_murni: 2, baterai: 1 },
    xp: 290,
    description: 'Menghasilkan listrik bersih langsung dari cahaya matahari.',
    scienceFact: 'Foton cahaya membebaskan elektron pada sambungan p-n silikon (efek fotovoltaik).',
  },
  {
    id: 'craft-pemindai-kuantum',
    outputId: 'pemindai_kuantum',
    outputName: 'Ekstraktor Laser Surya',
    outputAmount: 1,
    category: 'alat',
    era: 'mutakhir',
    requiredTech: 'ai',
    requirements: { chip: 2, panel_surya: 1, kuarsa: 2 },
    xp: 420,
    description: 'Alat ekstraksi puncak teknologi ramah lingkungan dengan efisiensi maksimal.',
    scienceFact: 'Kristal kuarsa memfokuskan koherensi cahaya laser berdaya panel surya.',
  },
  // Olahan Drop Bos Monster Gua -> Teknologi & Survival
  {
    id: 'boss-craft-baja',
    outputId: 'baja',
    outputName: 'Pelat Baja (Relik Bos)',
    outputAmount: 3,
    category: 'olahan',
    era: 'logam',
    requirements: { relik_mesin_kuno: 1, batu_bara: 1 },
    xp: 125,
    description: 'Melebur Relik Roda Purba dari Bos Gua menjadi 3 Pelat Baja tanpa menunggu mesin uap.',
    scienceFact: 'Logam paduan purba kaya karbon mempercepat kemajuan metalurgi menuju era industri.',
  },
  {
    id: 'boss-craft-baterai',
    outputId: 'baterai',
    outputName: 'Sel Baterai (Inti Kristal)',
    outputAmount: 2,
    category: 'komponen',
    era: 'industri',
    requirements: { inti_kristal_gua: 1, bijih_tembaga: 2 },
    xp: 185,
    description: 'Mengonversi Inti Kristal Bos Gua dan tembaga menjadi 2 Sel Baterai berdaya tinggi.',
    scienceFact: 'Muatan ion kristal gua berpasangan dengan elektroda tembaga menghasilkan tegangan stabil.',
  },
  {
    id: 'boss-craft-chip',
    outputId: 'chip',
    outputName: 'Prosesor Silikon (Relik Bos)',
    outputAmount: 2,
    category: 'komponen',
    era: 'listrik',
    requirements: { inti_kristal_gua: 1, relik_mesin_kuno: 1, bijih_emas: 1 },
    xp: 310,
    description: 'Merangkai Prosesor Silikon dari jarahan Bos Monster gua untuk mempercepat era digital.',
    scienceFact: 'Substrat kristal murni memandu sinyal konduktor emas dengan efisiensi tinggi.',
  },
  {
    id: 'boss-craft-surya',
    outputId: 'panel_surya',
    outputName: 'Panel Surya (Sel Purba)',
    outputAmount: 2,
    category: 'komponen',
    era: 'digital',
    requirements: { sel_surya_purba: 1, kaca_silikon: 1 },
    xp: 360,
    description: 'Memulihkan Sel Foton Purba dari Bos Gua Atap menjadi 2 Panel Surya berdaya besar.',
    scienceFact: 'Lapisan fotovoltaik kristal menangkap foton matahari dengan efisiensi berlipat.',
  },
  {
    id: 'boss-craft-sup-survival',
    outputId: 'sup_ikan_herbal',
    outputName: 'Ramuan Survival Bos Gua',
    outputAmount: 3,
    category: 'konsumsi',
    era: 'batu',
    requirements: { taring_bos_gua: 1, daging: 2 },
    xp: 90,
    description: 'Merebus kaldu bernutrisi tinggi menggunakan Taring Raja Gua menjadi 3 Sup Pemulih +80 HP.',
    scienceFact: 'Kolagen & mineral pekat mendukung pemulihan jaringan tubuh setelah pertempuran gua.',
  },
];

export interface DiscoveryExperiment {
  id: string;
  name: string;
  ingredients: [string, string, string];
  rewardItem: string;
  rewardAmount: number;
  xp: number;
  scienceInsight: string;
}

export const DISCOVERY_EXPERIMENTS: DiscoveryExperiment[] = [
  {
    id: 'exp-obor',
    name: 'Eksperimen Cahaya Pertama',
    ingredients: ['kayu', 'batu', 'serat'],
    rewardItem: 'obor',
    rewardAmount: 2,
    xp: 75,
    scienceInsight: 'Percikan kuarsa batu rijang menyalakan serat kering pada batang kayu bergetah!',
  },
  {
    id: 'exp-pancing',
    name: 'Rekayasa Pancing Telaga',
    ingredients: ['kayu', 'serat', 'kulit'],
    rewardItem: 'pancing_bambu',
    rewardAmount: 1,
    xp: 85,
    scienceInsight: 'Gagang lentur + tali serat terpilin + umpan kulit alami siap menjaring ikan kolam!',
  },
  {
    id: 'exp-cangkul',
    name: 'Rekayasa Cangkul Nusantara',
    ingredients: ['kayu', 'batu', 'bijih_besi'],
    rewardItem: 'cangkul',
    rewardAmount: 1,
    xp: 120,
    scienceInsight: 'Menggabungkan gagang kayu ergonomis, batu asah, dan bilah bijih besi melahirkan cangkul!',
  },
  {
    id: 'exp-baja',
    name: 'Paduan Baja Karbon',
    ingredients: ['bijih_besi', 'batu_bara', 'tanah_liat'],
    rewardItem: 'besi_tempa',
    rewardAmount: 3,
    xp: 140,
    scienceInsight: 'Dinding tanah liat menahan panas pembakaran batu bara untuk mereduksi bijih besi!',
  },
  {
    id: 'exp-silikon',
    name: 'Pemurnian Silika Modern',
    ingredients: ['pasir_silika', 'batu_bara', 'kuarsa'],
    rewardItem: 'kaca_silikon',
    rewardAmount: 2,
    xp: 190,
    scienceInsight: 'Reduksi karbon terhadap pasir silika & kuarsa menghasilkan silikon tingkat elektronik!',
  },
  {
    id: 'exp-surya',
    name: 'Konversi Energi Surya',
    ingredients: ['kaca_silikon', 'tembaga_murni', 'baterai'],
    rewardItem: 'panel_surya',
    rewardAmount: 1,
    xp: 280,
    scienceInsight: 'Wafer silikon + konduktor tembaga + penyimpan baterai membentuk sistem energi hijau!',
  },
];

export interface Weapon {
  id: string;
  name: string;
  damage: number;
  era: TechEra;
  description: string;
  requirements: Record<string, number>;
}

export interface Armor {
  id: string;
  name: string;
  defense: number;
  hpBonus: number;
  era: TechEra;
  description: string;
  requirements: Record<string, number>;
}

export interface Accessory {
  id: string;
  name: string;
  hpBonus: number;
  defenseBonus: number;
  attackBonus: number;
  era: TechEra;
  description: string;
  requirements: Record<string, number>;
}

export const WEAPONS: Weapon[] = [
  {
    id: 'tangan-kosong',
    name: 'Tangan Kosong',
    damage: 5,
    era: 'kegelapan',
    description: 'Pertahanan paling dasar sebelum menemukan cara menempa batu dan kayu.',
    requirements: {},
  },
  {
    id: 'tongkat-batu',
    name: 'Tombak Batu Rijang',
    damage: 14,
    era: 'batu',
    description: 'Batang kayu keras bermata batu tajam yang diikat kuat dengan serat tumbuhan.',
    requirements: { kayu: 2, batu: 2, serat: 1 },
  },
  {
    id: 'pedang-tajam',
    name: 'Parang Besi Tempa',
    damage: 28,
    era: 'logam',
    description: 'Bilah besi tempa seimbang yang ditempa dari bijih besi dan panas arang.',
    requirements: { besi_tempa: 2, kayu: 2, batu: 1 },
  },
  {
    id: 'senapan-uap',
    name: 'Laras Tekanan Uap',
    damage: 46,
    era: 'industri',
    description: 'Pelontar proyektil baja bertekanan uap tinggi untuk menghadapi predator buas.',
    requirements: { baja: 2, mesin_kecil: 1, batu_bara: 2 },
  },
  {
    id: 'blaster-plasma',
    name: 'Pemancar Busur Listrik',
    damage: 72,
    era: 'listrik',
    description: 'Pelepasan muatan kapasitor tinggi melalui koil tembaga dan baterai.',
    requirements: { baterai: 2, tembaga_murni: 2, baja: 1 },
  },
  {
    id: 'senjata-laser',
    name: 'Fokus Laser Kuarsa',
    damage: 105,
    era: 'mutakhir',
    description: 'Berkas foton koheren melalui kristal kuarsa yang dikendalikan prosesor silikon.',
    requirements: { chip: 2, panel_surya: 1, kuarsa: 2 },
  },
];

export const ARMORS: Armor[] = [
  {
    id: 'kain-lusuh',
    name: 'Selimut Serat Awal',
    defense: 1,
    hpBonus: 0,
    era: 'kegelapan',
    description: 'Pakaian sederhana yang melindungi tubuh dari angin malam.',
    requirements: {},
  },
  {
    id: 'pakaian-rami',
    name: 'Tenun Rami & Serat',
    defense: 5,
    hpBonus: 20,
    era: 'batu',
    description: 'Anyaman serat tumbuhan rapat yang nyaman untuk menjelajah hutan (+20 HP Maks).',
    requirements: { serat: 4, kayu: 1 },
  },
  {
    id: 'jubah-kulit',
    name: 'Mantel Kulit Samak',
    defense: 12,
    hpBonus: 45,
    era: 'pertanian',
    description: 'Kulit hewan buruan berlapis guna meredam cakaran hewan liar (+45 HP Maks).',
    requirements: { kulit: 3, serat: 2 },
  },
  {
    id: 'zirah-baja',
    name: 'Zirah Pelat Baja',
    defense: 26,
    hpBonus: 85,
    era: 'industri',
    description: 'Pelindung dada dan bahu dari pelat baja hasil peleburan besi dan karbon (+85 HP Maks).',
    requirements: { baja: 3, kulit: 2 },
  },
  {
    id: 'armor-plasma',
    name: 'Jaket Konduktif Listrik',
    defense: 42,
    hpBonus: 140,
    era: 'listrik',
    description: 'Serat sintetis diperkuat lilitan tembaga dan baterai peredam benturan (+140 HP Maks).',
    requirements: { baterai: 2, tembaga_murni: 2, baja: 1 },
  },
  {
    id: 'exo-armor',
    name: 'Exo-Armor Ekologi',
    defense: 66,
    hpBonus: 220,
    era: 'mutakhir',
    description: 'Rangka eksoskeleton bertenaga surya dengan proteksi energi penuh (+220 HP Maks).',
    requirements: { chip: 2, panel_surya: 1, baterai: 2 },
  },
];

export const ACCESSORIES: Accessory[] = [
  {
    id: 'tanpa-asesoris',
    name: 'Tanpa Asesoris',
    hpBonus: 0,
    defenseBonus: 0,
    attackBonus: 0,
    era: 'kegelapan',
    description: 'Belum mengenakan asesoris penambah vitalitas.',
    requirements: {},
  },
  {
    id: 'jimat_giok',
    name: 'Gelang Batu Giok',
    hpBonus: 35,
    defenseBonus: 2,
    attackBonus: 0,
    era: 'batu',
    description: 'Asesoris awal yang menambah +35 HP Maks & +2 Pertahanan saat dipakai.',
    requirements: { serat: 4, batu: 3, bijih_besi: 1 },
  },
  {
    id: 'kalung_taring',
    name: 'Kalung Taring Buas',
    hpBonus: 75,
    defenseBonus: 5,
    attackBonus: 4,
    era: 'pertanian',
    description: 'Asesoris pemburu gua yang memberi +75 HP Maks, +5 DEF, dan +4 Serangan.',
    requirements: { taring_buas: 2, kulit: 2, perak: 1 },
  },
  {
    id: 'cincin_perak_gua',
    name: 'Cincin Perak Kuarsa',
    hpBonus: 120,
    defenseBonus: 8,
    attackBonus: 3,
    era: 'logam',
    description: 'Cincin perak Gua Pintu berlapis kuarsa penambah +120 HP Maks & +8 DEF.',
    requirements: { perak: 2, kuarsa: 2, bijih_tembaga: 2 },
  },
  {
    id: 'gelang_vitalitas',
    name: 'Gelang Vitalitas Zamrud',
    hpBonus: 95,
    defenseBonus: 3,
    attackBonus: 0,
    era: 'pertanian',
    description: 'Gelang batu hijau penambah daya tahan hidup (+95 HP Maks, +3 DEF).',
    requirements: { serat: 5, kuarsa: 1, bijih_besi: 2 },
  },
  {
    id: 'perisai_bros_baja',
    name: 'Bros Perisai Baja',
    hpBonus: 45,
    defenseBonus: 11,
    attackBonus: 0,
    era: 'logam',
    description: 'Bros pelindung berlapis baja tempa (+45 HP Maks, +11 DEF).',
    requirements: { besi_tempa: 2, baja: 1, batu_bara: 2 },
  },
  {
    id: 'cincin_bara_serang',
    name: 'Cincin Bara Penyerang',
    hpBonus: 35,
    defenseBonus: 2,
    attackBonus: 10,
    era: 'logam',
    description: 'Cincin tembaga-emas pemacu pukulan (+35 HP Maks, +2 DEF, +10 ATK).',
    requirements: { bijih_tembaga: 3, bijih_emas: 1, batu_bara: 2 },
  },
  {
    id: 'sabuk_kristal',
    name: 'Sabuk Relik Bos Gua',
    hpBonus: 180,
    defenseBonus: 12,
    attackBonus: 8,
    era: 'industri',
    description: 'Sabuk tempur dari drop Bos Gua yang memberi +180 HP Maks, +12 DEF, +8 Serangan.',
    requirements: { taring_bos_gua: 1, inti_kristal_gua: 1, baja: 2 },
  },
  {
    id: 'inti_nusantara',
    name: 'Lencana Inti Nusantara',
    hpBonus: 260,
    defenseBonus: 18,
    attackBonus: 14,
    era: 'mutakhir',
    description: 'Asesoris puncak berinti Sel Foton Purba & Berlian (+260 HP Maks, +18 DEF, +14 ATK).',
    requirements: { inti_kristal_gua: 2, sel_surya_purba: 1, berlian: 1, chip: 1 },
  },
];

export type AccessoryStatFocus = 'hp' | 'def' | 'atk' | 'hybrid';
export type AccessoryRollRarity = 'Biasa' | 'Bagus' | 'Langka' | 'Epik';

export interface AccessoryBonusRoll {
  hpBonus: number;
  defenseBonus: number;
  attackBonus: number;
  focus: AccessoryStatFocus;
  rarity: AccessoryRollRarity;
  rolledAt?: string;
}

export interface RandomAccessoryForge {
  id: string;
  name: string;
  tierLabel: string;
  description: string;
  requirements: Record<string, number>;
  poolIds: string[];
  hpRange: [number, number];
  defRange: [number, number];
  atkRange: [number, number];
}

export const RANDOM_ACCESSORY_FORGES: RandomAccessoryForge[] = [
  {
    id: 'tempa_acak_rimba',
    name: 'Tempa Asesoris Acak Rimba',
    tierLabel: 'Tingkat Pemula',
    description: 'Meracik bahan alam menjadi item asesoris acak dengan bonus HP, DEF, atau ATK teracak.',
    requirements: { kayu: 3, serat: 4, batu: 3 },
    poolIds: ['jimat_giok', 'gelang_vitalitas', 'kalung_taring', 'perisai_bros_baja', 'cincin_bara_serang'],
    hpRange: [20, 65],
    defRange: [2, 8],
    atkRange: [2, 8],
  },
  {
    id: 'tempa_acak_tambang',
    name: 'Tempa Asesoris Acak Tambang',
    tierLabel: 'Tingkat Menengah',
    description: 'Melebur bijih gua menjadi item asesoris acak dengan bonus HP, DEF, atau ATK lebih tinggi.',
    requirements: { bijih_besi: 3, bijih_tembaga: 2, perak: 1 },
    poolIds: ['gelang_vitalitas', 'kalung_taring', 'cincin_perak_gua', 'perisai_bros_baja', 'cincin_bara_serang'],
    hpRange: [40, 110],
    defRange: [4, 14],
    atkRange: [4, 13],
  },
  {
    id: 'tempa_acak_bos',
    name: 'Tempa Relik Acak Bos Gua',
    tierLabel: 'Tingkat Epik',
    description: 'Menempa taring bos & emas gua menjadi item asesoris langka/epik dengan lonjakan HP, DEF, atau ATK acak!',
    requirements: { taring_bos_gua: 1, bijih_emas: 2, kuarsa: 2 },
    poolIds: ['cincin_perak_gua', 'gelang_vitalitas', 'perisai_bros_baja', 'cincin_bara_serang', 'sabuk_kristal', 'inti_nusantara'],
    hpRange: [75, 175],
    defRange: [8, 20],
    atkRange: [7, 19],
  },
];

export interface RolledAccessoryResult {
  accessory: Accessory;
  roll: AccessoryBonusRoll;
  totalScore: number;
}

export function scoreAccessoryRoll(roll?: Partial<AccessoryBonusRoll> | null): number {
  if (!roll) return 0;
  return (roll.hpBonus || 0) + (roll.defenseBonus || 0) * 8 + (roll.attackBonus || 0) * 8;
}

export function rollRandomCraftedAccessory(forgeId: string): RolledAccessoryResult {
  const forge = RANDOM_ACCESSORY_FORGES.find((f) => f.id === forgeId) || RANDOM_ACCESSORY_FORGES[0];
  const validPool = ACCESSORIES.filter((a) => a.id !== 'tanpa-asesoris' && forge.poolIds.includes(a.id));
  const picked = validPool[Math.floor(Math.random() * validPool.length)] || ACCESSORIES[1];

  const focuses: AccessoryStatFocus[] = ['hp', 'def', 'atk', 'hybrid'];
  const focus = focuses[Math.floor(Math.random() * focuses.length)];
  const luck = Math.random();
  const rarity: AccessoryRollRarity =
    luck > 0.88 ? 'Epik' : luck > 0.62 ? 'Langka' : luck > 0.3 ? 'Bagus' : 'Biasa';
  const mult = rarity === 'Epik' ? 1.25 : rarity === 'Langka' ? 1.05 : rarity === 'Bagus' ? 0.85 : 0.65;

  const randInt = (min: number, max: number) =>
    Math.max(1, Math.round((min + Math.random() * Math.max(1, max - min)) * mult));

  let hpBonus = 0;
  let defenseBonus = 0;
  let attackBonus = 0;

  if (focus === 'hp') {
    hpBonus = randInt(forge.hpRange[0], forge.hpRange[1]);
    if (Math.random() > 0.5) defenseBonus = Math.max(1, Math.round(randInt(forge.defRange[0], forge.defRange[1]) * 0.45));
  } else if (focus === 'def') {
    defenseBonus = randInt(forge.defRange[0], forge.defRange[1]);
    if (Math.random() > 0.45) hpBonus = Math.round(randInt(forge.hpRange[0], forge.hpRange[1]) * 0.5);
  } else if (focus === 'atk') {
    attackBonus = randInt(forge.atkRange[0], forge.atkRange[1]);
    if (Math.random() > 0.45) hpBonus = Math.round(randInt(forge.hpRange[0], forge.hpRange[1]) * 0.45);
  } else {
    hpBonus = Math.round(randInt(forge.hpRange[0], forge.hpRange[1]) * 0.68);
    defenseBonus = Math.max(1, Math.round(randInt(forge.defRange[0], forge.defRange[1]) * 0.65));
    attackBonus = Math.max(1, Math.round(randInt(forge.atkRange[0], forge.atkRange[1]) * 0.65));
  }

  const roll: AccessoryBonusRoll = {
    hpBonus,
    defenseBonus,
    attackBonus,
    focus,
    rarity,
    rolledAt: new Date().toISOString(),
  };

  return {
    accessory: picked,
    roll,
    totalScore: scoreAccessoryRoll(roll),
  };
}

export function computeEffectiveMaxHealth(
  equippedArmor: string,
  equippedAccessory?: string,
  accessoryRolls?: Record<string, AccessoryBonusRoll>,
): number {
  const accId = equippedAccessory || 'tanpa-asesoris';
  const armorBonus = ARMORS.find((a) => a.id === equippedArmor)?.hpBonus || 0;
  const accBonus = ACCESSORIES.find((a) => a.id === accId)?.hpBonus || 0;
  const rollBonus = accId !== 'tanpa-asesoris' ? accessoryRolls?.[accId]?.hpBonus || 0 : 0;
  return 100 + armorBonus + accBonus + rollBonus;
}

export function computeTotalDefense(
  equippedArmor: string,
  equippedAccessory?: string,
  accessoryRolls?: Record<string, AccessoryBonusRoll>,
): number {
  const accId = equippedAccessory || 'tanpa-asesoris';
  const armorDef = ARMORS.find((a) => a.id === equippedArmor)?.defense || 1;
  const accDef = ACCESSORIES.find((a) => a.id === accId)?.defenseBonus || 0;
  const rollDef = accId !== 'tanpa-asesoris' ? accessoryRolls?.[accId]?.defenseBonus || 0 : 0;
  return armorDef + accDef + rollDef;
}

export function computeAccessoryAttackBonus(
  equippedAccessory?: string,
  accessoryRolls?: Record<string, AccessoryBonusRoll>,
): number {
  const accId = equippedAccessory || 'tanpa-asesoris';
  const baseAtk = ACCESSORIES.find((a) => a.id === accId)?.attackBonus || 0;
  const rollAtk = accId !== 'tanpa-asesoris' ? accessoryRolls?.[accId]?.attackBonus || 0 : 0;
  return baseAtk + rollAtk;
}

export function isRangedWeapon(weaponId: string): boolean {
  return weaponId === 'senapan-uap' || weaponId === 'blaster-plasma' || weaponId === 'senjata-laser';
}

export interface HomeBlueprint {
  id: string;
  tier: number;
  name: string;
  era: TechEra;
  description: string;
  storageBonus: number;
  restBonus: number;
  requirements: Record<string, number>;
  icon: LucideIcon;
}

export const HOME_BLUEPRINTS: HomeBlueprint[] = [
  {
    id: 'kemah-daun',
    tier: 1,
    name: 'Lapak Tikar & Vending Sederhana',
    era: 'batu',
    description: 'Hunian awal sekaligus lapak tikar anyaman bambu dengan rak dagang kayu & lentera hangat.',
    storageBonus: 120,
    restBonus: 30,
    requirements: { kayu: 6, serat: 5, batu: 3 },
    icon: Home,
  },
  {
    id: 'pondok-kayu',
    tier: 2,
    name: 'Pondok Kayu & Kios Desa',
    era: 'pertanian',
    description: 'Pondok beratap kokoh dengan kanopi kios terbuka untuk memajang hasil panen & ikan.',
    storageBonus: 280,
    restBonus: 55,
    requirements: { kayu: 10, bata: 6, tanah_liat: 4 },
    icon: Home,
  },
  {
    id: 'bengkel-batu',
    tier: 3,
    name: 'Warung Niaga & Bengkel Batu',
    era: 'industri',
    description: 'Bangunan batu bata dua ruang dengan tungku tempa logam dan etalase niaga desa.',
    storageBonus: 550,
    restBonus: 80,
    requirements: { bata: 10, besi_tempa: 6, baja: 4, kaca_silikon: 2 },
    icon: Hammer,
  },
  {
    id: 'rumah-modern',
    tier: 4,
    name: 'Ruko Modern 2 Lantai',
    era: 'listrik',
    description: 'Rumah toko dua lantai berlampu neon listrik, etalase kaca besar, dan balkon tinggal nyaman.',
    storageBonus: 1000,
    restBonus: 100,
    requirements: { baja: 6, kaca_silikon: 6, tembaga_murni: 5, baterai: 3 },
    icon: Lightbulb,
  },
  {
    id: 'villa-smart',
    tier: 5,
    name: 'Toko Online & Pusat E-Commerce',
    era: 'mutakhir',
    description: 'Hunian & toko digital futuristik bertenaga panel surya dengan landasan kurir & server bursa global.',
    storageBonus: 2000,
    restBonus: 100,
    requirements: { panel_surya: 3, chip: 3, baterai: 3, kaca_silikon: 5 },
    icon: Sun,
  },
];

export interface VehicleBlueprint {
  id: string;
  name: string;
  era: TechEra;
  speedMultiplier: number;
  speedKmh: number;
  description: string;
  requirements: Record<string, number>;
  icon: LucideIcon;
}

export const VEHICLE_BLUEPRINTS: VehicleBlueprint[] = [
  {
    id: 'sepeda',
    name: 'Sepeda Mekanik Besi',
    era: 'pertanian',
    speedMultiplier: 1.55,
    speedKmh: 24,
    description: 'Rangka kayu-besi dengan roda mekanis yang menggandakan kecepatan jelajah.',
    requirements: { besi_tempa: 2, kayu: 4, kulit: 2 },
    icon: Bike,
  },
  {
    id: 'kereta',
    name: 'Lokomotif Uap Mini',
    era: 'industri',
    speedMultiplier: 2.0,
    speedKmh: 65,
    description: 'Kendaraan beroda baja bertenaga ketel uap untuk mengangkut hasil tambang.',
    requirements: { baja: 4, mesin_kecil: 2, batu_bara: 4 },
    icon: TrainFront,
  },
  {
    id: 'mobil',
    name: 'Mobil Elektrik',
    era: 'listrik',
    speedMultiplier: 2.45,
    speedKmh: 110,
    description: 'Kendaraan senyap nol asap knalpot dengan motor tembaga dan baterai.',
    requirements: { baja: 4, baterai: 3, tembaga_murni: 4, kaca_silikon: 2 },
    icon: Car,
  },
  {
    id: 'pesawat',
    name: 'Pesawat Layang Surya',
    era: 'mutakhir',
    speedMultiplier: 3.1,
    speedKmh: 340,
    description: 'Wahana aerodinamis bertenaga panel surya dan kontrol chip otonom.',
    requirements: { panel_surya: 2, chip: 3, baterai: 3, baja: 3 },
    icon: Plane,
  },
];

export interface PlayerProfile {
  id: string;
  name: string;
  accountSecret?: string;
  level: number;
  xp: number;
  coins: number;
  economyProof?: string;
  claimedMilestones?: string[];
  unlockedTechs: string[];
  inventory: Record<string, number>;
  vault: Record<string, number>;
  discoveredExperiments: string[];
  discoveredFish?: StrangeFishId[];
  discoveredBeasts?: WildBeastId[];
  miningLevel?: number;
  miningXp?: number;
  discoveredOres?: string[];
  completedStories?: string[];
  homeTier: number;
  homePos: { x: number; z: number } | null;
  ownedVehicles: string[];
  activeVehicle: string | null;
  completedDiscoveries: number;
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  equippedWeapon: string;
  equippedArmor: string;
  equippedAccessory?: string;
  accessoryRolls?: Record<string, AccessoryBonusRoll>;
  equippedTool: string;
  torchLit: boolean;
  farmPlots: Array<{ id: string; stage: 'empty' | 'planted' | 'watered' | 'ready'; readyAt?: string }>;
  createdAt: string;
  lastSavedAt: string;
}

export function getPlayerEra(unlockedTechs: string[]): TechEra {
  if (unlockedTechs.includes('ai')) return 'mutakhir';
  if (unlockedTechs.includes('komputer') || unlockedTechs.includes('internet')) return 'digital';
  if (unlockedTechs.includes('listrik')) return 'listrik';
  if (unlockedTechs.includes('mesin-uap')) return 'industri';
  if (unlockedTechs.includes('metalurgi')) return 'logam';
  if (unlockedTechs.includes('pertanian')) return 'pertanian';
  if (unlockedTechs.includes('api')) return 'batu';
  return 'kegelapan';
}

export function getToolHarvestBonus(toolId: string): number {
  switch (toolId) {
    case 'pemindai_kuantum':
      return 4;
    case 'bor_uap':
      return 3;
    case 'beliung_besi':
      return 2;
    case 'kapak_batu':
      return 2;
    case 'cangkul':
      return 2;
    default:
      return 1;
  }
}

export function isFishingRod(toolId: string): boolean {
  return toolId === 'pancing_bambu' || toolId === 'pancing_logam';
}

export function getFishingPower(toolId: string): number {
  if (toolId === 'pancing_logam') return 2;
  if (toolId === 'pancing_bambu') return 1;
  return 0;
}

export function getBestFishingRod(
  equippedTool: string,
  inventory: Record<string, number>,
): 'pancing_logam' | 'pancing_bambu' | null {
  if (equippedTool === 'pancing_logam' && (inventory.pancing_logam || 0) > 0) return 'pancing_logam';
  if (equippedTool === 'pancing_bambu' && (inventory.pancing_bambu || 0) > 0) return 'pancing_bambu';
  if ((inventory.pancing_logam || 0) > 0) return 'pancing_logam';
  if ((inventory.pancing_bambu || 0) > 0) return 'pancing_bambu';
  return null;
}

export const TOOL_ORDER = [
  'tangan',
  'obor',
  'pancing_bambu',
  'kapak_batu',
  'cangkul',
  'beliung_besi',
  'pancing_logam',
  'bor_uap',
  'pemindai_kuantum',
];

export const TOOL_ICONS: Record<string, LucideIcon> = {
  tangan: Compass,
  obor: Flame,
  pancing_bambu: Fish,
  kapak_batu: Axe,
  cangkul: Sprout,
  beliung_besi: Pickaxe,
  pancing_logam: Fish,
  bor_uap: Wrench,
  pemindai_kuantum: Atom,
};

export const CATEGORY_ICONS: Record<ItemCategory, LucideIcon> = {
  alam: Sprout,
  olahan: Flame,
  alat: Hammer,
  senjata: Swords,
  pakaian: Shield,
  komponen: BatteryCharging,
  konsumsi: Bot,
};

export const VEHICLE_ICONS = {
  sepeda: Bike,
  kereta: TrainFront,
  mobil: Car,
  pesawat: Plane,
  laptop: Laptop,
  rocket: Rocket,
};

export type ElementalSkillId = 'fire' | 'ice' | 'lightning' | 'heal';

export interface SkillMaterialOption {
  itemId: string;
  qty: number;
  healAmount?: number;
}

export interface ElementalSkillSpec {
  id: ElementalSkillId;
  shortLabel: string;
  name: string;
  hotkey: string;
  requiredTech: string;
  staminaCost: number;
  materialOptions: SkillMaterialOption[];
  scienceNote: string;
}

export const ELEMENTAL_SKILLS: Record<ElementalSkillId, ElementalSkillSpec> = {
  fire: {
    id: 'fire',
    shortLabel: 'Api',
    name: 'Bola Api Nusantara',
    hotkey: 'Z',
    requiredTech: 'api',
    staminaCost: 8,
    materialOptions: [
      { itemId: 'arang', qty: 1 },
      { itemId: 'kayu', qty: 1 },
    ],
    scienceNote:
      'Memerlukan penemuan Pengendalian Api serta bahan bakar nyata di tas (1x Arang atau 1x Kayu).',
  },
  ice: {
    id: 'ice',
    shortLabel: 'Es',
    name: 'Embun Beku Termodinamika',
    hotkey: 'X',
    requiredTech: 'mesin-uap',
    staminaCost: 10,
    materialOptions: [
      { itemId: 'kuarsa', qty: 1 },
      { itemId: 'pasir_silika', qty: 2 },
    ],
    scienceNote:
      'Memerlukan penemuan Mesin Uap (prinsip pendinginan termodinamika) dan media penyerap panas (1x Kristal Kuarsa atau 2x Pasir Silika).',
  },
  lightning: {
    id: 'lightning',
    shortLabel: 'Petir',
    name: 'Halilintar Induksi',
    hotkey: 'C',
    requiredTech: 'listrik',
    staminaCost: 14,
    materialOptions: [
      { itemId: 'baterai', qty: 1 },
      { itemId: 'belut_listrik', qty: 1 },
      { itemId: 'tembaga_murni', qty: 1 },
    ],
    scienceNote:
      'Memerlukan penemuan Induksi Listrik & Baterai serta sumber muatan (1x Baterai, 1x Belut Voltase, atau 1x Kawat Tembaga).',
  },
  heal: {
    id: 'heal',
    shortLabel: 'Sembuh',
    name: 'Pemulihan Survival',
    hotkey: 'V',
    requiredTech: 'api',
    staminaCost: 6,
    materialOptions: [
      { itemId: 'sup_ikan_herbal', qty: 1, healAmount: 85 },
      { itemId: 'nasi_hangat', qty: 1, healAmount: 60 },
      { itemId: 'ikan_bakar', qty: 1, healAmount: 55 },
      { itemId: 'daging_bakar', qty: 1, healAmount: 45 },
      { itemId: 'serat', qty: 2, healAmount: 28 },
    ],
    scienceNote:
      'Memerlukan Pengendalian Api serta bekal pangan matang atau 2x Serat untuk perban steril.',
  },
};

export interface SkillAvailabilityResult {
  spec: ElementalSkillSpec;
  unlocked: boolean;
  hasMaterial: boolean;
  hasStamina: boolean;
  ready: boolean;
  matchedMaterial: SkillMaterialOption | null;
  lockReason: string | null;
}

export function evaluateSkillAvailability(
  skillId: ElementalSkillId,
  profile: Pick<PlayerProfile, 'unlockedTechs' | 'inventory' | 'stamina'>,
): SkillAvailabilityResult {
  const spec = ELEMENTAL_SKILLS[skillId];
  const unlocked = profile.unlockedTechs.includes(spec.requiredTech);
  const techMeta = TECHNOLOGIES.find((t) => t.id === spec.requiredTech);
  const matchedMaterial =
    spec.materialOptions.find((opt) => (profile.inventory[opt.itemId] || 0) >= opt.qty) || null;
  const hasMaterial = matchedMaterial !== null;
  const hasStamina = profile.stamina >= spec.staminaCost;

  let lockReason: string | null = null;
  if (!unlocked) {
    lockReason = `Jurus ${spec.shortLabel} terkunci! Temukan teknologi "${techMeta?.name || spec.requiredTech}" di tab Peradaban terlebih dahulu.`;
  } else if (!hasMaterial) {
    const optionsText = spec.materialOptions
      .map((opt) => `${opt.qty}x ${ITEMS[opt.itemId]?.name || opt.itemId}`)
      .join(' / ');
    lockReason = `Bahan untuk jurus ${spec.shortLabel} habis! Siapkan di tas: ${optionsText}.`;
  } else if (!hasStamina) {
    lockReason = `Stamina tidak cukup untuk jurus ${spec.shortLabel} (butuh ${spec.staminaCost} STM).`;
  }

  return {
    spec,
    unlocked,
    hasMaterial,
    hasStamina,
    ready: unlocked && hasMaterial && hasStamina,
    matchedMaterial,
    lockReason,
  };
}

export interface CoinExchangeOffer {
  id: string;
  label: string;
  category: 'pemula' | 'olahan' | 'mancing' | 'buruan' | 'emas';
  requirements: Record<string, number>;
  coins: number;
  hint: string;
}

export const COIN_EXCHANGE_OFFERS: CoinExchangeOffer[] = [
  {
    id: 'kayu_pack',
    label: 'Setor Kayu Hutan',
    category: 'pemula',
    requirements: { kayu: 4 },
    coins: 8,
    hint: 'Tebang pohon di sekitar Desa Damai atau Hutan',
  },
  {
    id: 'batu_pack',
    label: 'Setor Batu Kali',
    category: 'pemula',
    requirements: { batu: 4 },
    coins: 10,
    hint: 'Kumpulkan bongkahan batu alam',
  },
  {
    id: 'arang_pack',
    label: 'Setor Arang Kayu',
    category: 'olahan',
    requirements: { arang: 2 },
    coins: 14,
    hint: 'Bakar kayu di Tempa & Lab',
  },
  {
    id: 'bata_pack',
    label: 'Setor Bata Bakar',
    category: 'olahan',
    requirements: { bata: 2 },
    coins: 18,
    hint: 'Cetak dan bakar tanah liat menjadi bata',
  },
  {
    id: 'ikan_bakar_1',
    label: 'Sajian Ikan Panggang',
    category: 'olahan',
    requirements: { ikan_bakar: 1 },
    coins: 24,
    hint: 'Masak hasil pancingan dengan api',
  },
  {
    id: 'daging_bakar_1',
    label: 'Sajian Daging Panggang',
    category: 'olahan',
    requirements: { daging_bakar: 1 },
    coins: 26,
    hint: 'Panggang daging hasil buruan',
  },
  {
    id: 'sup_ikan_1',
    label: 'Sup Ikan Nutrisi',
    category: 'olahan',
    requirements: { sup_ikan_herbal: 1 },
    coins: 40,
    hint: 'Masak Lele Kaca + Padi di Tempa & Lab',
  },
  {
    id: 'ikan_lentera_1',
    label: 'Ikan Lentera Kolam',
    category: 'mancing',
    requirements: { ikan_lentera: 1 },
    coins: 24,
    hint: 'Pancing di Telaga Teratai Desa (aman untuk pemula)',
  },
  {
    id: 'lele_kaca_1',
    label: 'Lele Kaca Transparan',
    category: 'mancing',
    requirements: { lele_kaca: 1 },
    coins: 28,
    hint: 'Pancing di sungai atau telaga bening',
  },
  {
    id: 'ikan_gergaji_1',
    label: 'Ikan Gergaji Mini',
    category: 'mancing',
    requirements: { ikan_gergaji: 1 },
    coins: 42,
    hint: 'Pancing di Kolam Kristal Hutan / Danau Purba',
  },
  {
    id: 'nautilus_1',
    label: 'Nautilus Pelangi',
    category: 'mancing',
    requirements: { nautilus_pelangi: 1 },
    coins: 68,
    hint: 'Ikan langka dari perairan dalam',
  },
  {
    id: 'belut_1',
    label: 'Belut Voltase',
    category: 'mancing',
    requirements: { belut_listrik: 1 },
    coins: 78,
    hint: 'Ikan langka bermuatan listrik',
  },
  {
    id: 'koi_1',
    label: 'Koi Kristal Legendaris',
    category: 'mancing',
    requirements: { koi_kristal: 1 },
    coins: 95,
    hint: 'Tangkap dengan Joran Katrol Logam',
  },
  {
    id: 'taring_buas_1',
    label: 'Taring Hewan Buas',
    category: 'buruan',
    requirements: { taring_buas: 1 },
    coins: 36,
    hint: 'Hadapi Serigala/Celeng di luar desa',
  },
  {
    id: 'cakar_gunung_1',
    label: 'Cakar Predator Gunung',
    category: 'buruan',
    requirements: { cakar_gunung: 1 },
    coins: 60,
    hint: 'Kalahkan Macan Tebing / Beruang Cadas',
  },
  {
    id: 'mint_emas',
    label: 'Cetak Koin Emas Murni',
    category: 'emas',
    requirements: { bijih_emas: 1, batu_bara: 1 },
    coins: 120,
    hint: 'Tambang Pegunungan / Gua + Teknologi Metalurgi',
  },
  {
    id: 'perak_1',
    label: 'Setor Bijih Perak Murni',
    category: 'emas',
    requirements: { perak: 1 },
    coins: 58,
    hint: 'Gali Gua Tambang mulai Skill Menambang Lv.3',
  },
  {
    id: 'berlian_1',
    label: 'Setor Berlian Kristal',
    category: 'emas',
    requirements: { berlian: 1 },
    coins: 195,
    hint: 'Gali Gua Tambang terdalam mulai Skill Menambang Lv.5',
  },
];

export interface CoinMilestoneSpec {
  id: string;
  title: string;
  description: string;
  coins: number;
  minLevel?: number;
  requiredTech?: string;
}

export const COIN_MILESTONES: CoinMilestoneSpec[] = [
  {
    id: 'starter_perintis',
    title: 'Modal Awal Perintis (Lv.1+)',
    description: 'Dana pembekalan awal agar pemain baru dapat belajar berdagang di Bursa.',
    coins: 30,
    minLevel: 1,
  },
  {
    id: 'capai_lv3',
    title: 'Penjelajah Tangguh (Lv.3)',
    description: 'Penghargaan ketekunan bertahan hidup hingga Level 3.',
    coins: 40,
    minLevel: 3,
  },
  {
    id: 'capai_lv5',
    title: 'Perintis Ahli (Lv.5)',
    description: 'Penghargaan pengalaman eksplorasi & survival hingga Level 5.',
    coins: 60,
    minLevel: 5,
  },
  {
    id: 'capai_lv8',
    title: 'Penjaga Nusantara (Lv.8)',
    description: 'Penghargaan penjelajah senior Nusantara hingga Level 8.',
    coins: 100,
    minLevel: 8,
  },
  {
    id: 'ilmu_api',
    title: 'Penemuan Pengendalian Api',
    description: 'Beasiswa ilmuwan setelah menguasai teknologi Api di tab Peradaban.',
    coins: 35,
    requiredTech: 'api',
  },
  {
    id: 'ilmu_pertanian',
    title: 'Penemuan Pertanian & Cangkul',
    description: 'Beasiswa pangan setelah menguasai Pertanian di tab Peradaban.',
    coins: 45,
    requiredTech: 'pertanian',
  },
  {
    id: 'ilmu_metalurgi',
    title: 'Penemuan Metalurgi & Tungku',
    description: 'Beasiswa rekayasa logam setelah membuka Metalurgi.',
    coins: 70,
    requiredTech: 'metalurgi',
  },
];

// ============================================================
// SISTEM SKILL MENAMBANG & GUA MINERAL (BATU -> BERLIAN)
// ============================================================

export interface MiningOreTierSpec {
  itemId: 'batu' | 'batu_bara' | 'bijih_besi' | 'bijih_tembaga' | 'perak' | 'kuarsa' | 'bijih_emas' | 'berlian';
  name: string;
  requiredMiningLevel: number;
  colorHex: string;
  xpPerUnit: number;
  weight: number;
  lore: string;
}

export const MINING_ORE_TIERS: MiningOreTierSpec[] = [
  {
    itemId: 'batu',
    name: 'Batu Rijang & Kali',
    requiredMiningLevel: 1,
    colorHex: '#9ca3af',
    xpPerUnit: 8,
    weight: 30,
    lore: 'Lapisan batuan dasar di mulut gua tambang.',
  },
  {
    itemId: 'batu_bara',
    name: 'Batu Bara',
    requiredMiningLevel: 1,
    colorHex: '#334155',
    xpPerUnit: 12,
    weight: 28,
    lore: 'Urat karbon hitam berenergi tinggi untuk tungku peleburan.',
  },
  {
    itemId: 'bijih_besi',
    name: 'Bijih Besi',
    requiredMiningLevel: 2,
    colorHex: '#b45309',
    xpPerUnit: 18,
    weight: 22,
    lore: 'Terbuka mulai Skill Tambang Lv.2 untuk menempa perkakas kuat.',
  },
  {
    itemId: 'bijih_tembaga',
    name: 'Bijih Tembaga',
    requiredMiningLevel: 2,
    colorHex: '#d97706',
    xpPerUnit: 18,
    weight: 18,
    lore: 'Urat logam kehijauan-tembaga pengantar listrik unggul.',
  },
  {
    itemId: 'perak',
    name: 'Bijih Perak Murni',
    requiredMiningLevel: 3,
    colorHex: '#e2e8f0',
    xpPerUnit: 28,
    weight: 14,
    lore: 'Terbuka mulai Skill Tambang Lv.3 di lorong kristal gua.',
  },
  {
    itemId: 'kuarsa',
    name: 'Kristal Kuarsa',
    requiredMiningLevel: 3,
    colorHex: '#f8fafc',
    xpPerUnit: 26,
    weight: 12,
    lore: 'Kristal bening alami pengisi rongga batuan gua.',
  },
  {
    itemId: 'bijih_emas',
    name: 'Bijih Emas Aluvial',
    requiredMiningLevel: 4,
    colorHex: '#facc15',
    xpPerUnit: 40,
    weight: 10,
    lore: 'Terbuka mulai Skill Tambang Lv.4 di urat kuarsa keemasan.',
  },
  {
    itemId: 'berlian',
    name: 'Berlian Kristal',
    requiredMiningLevel: 5,
    colorHex: '#38bdf8',
    xpPerUnit: 65,
    weight: 7,
    lore: 'Permata puncak terbuka mulai Skill Tambang Lv.5 di inti gua.',
  },
];

export const MAX_MINING_LEVEL = 7;

export function miningXpForLevel(level: number): number {
  const safe = Math.max(1, Math.floor(level));
  if (safe <= 1) return 0;
  // Lv.2: 60, Lv.3: 150, Lv.4: 280, Lv.5: 460, Lv.6: 700, Lv.7: 1000
  return Math.round(35 * Math.pow(safe - 1, 1.72) + 25 * (safe - 1));
}

export function miningLevelFromXp(xp: number): number {
  const safeXp = Math.max(0, Math.floor(xp));
  let lvl = 1;
  for (let next = 2; next <= MAX_MINING_LEVEL; next += 1) {
    if (safeXp >= miningXpForLevel(next)) {
      lvl = next;
    } else {
      break;
    }
  }
  return lvl;
}

export function rollMiningYield(
  miningLevel: number,
  equippedTool: string,
  nearCave: boolean,
  preferredOreId?: MiningOreTierSpec['itemId'],
): {
  drops: Array<{ itemId: MiningOreTierSpec['itemId']; name: string; amount: number; isRare: boolean }>;
  gainedMiningXp: number;
  unlockedPoolNames: string[];
} {
  const level = Math.max(1, Math.floor(miningLevel));
  const eligible = MINING_ORE_TIERS.filter((tier) => level >= tier.requiredMiningLevel);
  const toolBonus = getToolHarvestBonus(equippedTool);
  const rollCount = nearCave ? (level >= 4 ? 2 : 1) + (Math.random() < 0.35 ? 1 : 0) : 1;

  // Higher mining skill slightly increases chance of rarer unlocked ores
  const weighted = eligible.map((tier) => {
    const skillBoost = tier.requiredMiningLevel >= 3 ? 1 + (level - tier.requiredMiningLevel) * 0.35 : 1;
    const preferredBoost = preferredOreId && tier.itemId === preferredOreId ? 2.8 : 1;
    const caveBoost = nearCave && tier.requiredMiningLevel >= 3 ? 1.4 : 1;
    return {
      tier,
      effectiveWeight: tier.weight * skillBoost * preferredBoost * caveBoost,
    };
  });

  const totalWeight = weighted.reduce((sum, entry) => sum + entry.effectiveWeight, 0);
  const counts = new Map<MiningOreTierSpec['itemId'], { spec: MiningOreTierSpec; amount: number }>();

  for (let r = 0; r < rollCount; r += 1) {
    let cursor = Math.random() * totalWeight;
    let chosen = weighted[0].tier;
    for (const entry of weighted) {
      cursor -= entry.effectiveWeight;
      if (cursor <= 0) {
        chosen = entry.tier;
        break;
      }
    }
    const baseQty = chosen.requiredMiningLevel >= 4 ? 1 : toolBonus >= 3 ? 2 : 1;
    const prev = counts.get(chosen.itemId);
    counts.set(chosen.itemId, {
      spec: chosen,
      amount: (prev?.amount || 0) + baseQty,
    });
  }

  let gainedMiningXp = nearCave ? 14 : 9;
  const drops: Array<{ itemId: MiningOreTierSpec['itemId']; name: string; amount: number; isRare: boolean }> = [];
  for (const { spec, amount } of counts.values()) {
    gainedMiningXp += spec.xpPerUnit * amount;
    drops.push({
      itemId: spec.itemId,
      name: spec.name,
      amount,
      isRare: spec.requiredMiningLevel >= 3,
    });
  }

  return {
    drops,
    gainedMiningXp,
    unlockedPoolNames: eligible.map((e) => e.name),
  };
}

// ============================================================
// 5 GUA DUNGEON NUSANTARA & BOS MONSTER
// ============================================================

export interface CaveMonsterTemplate {
  speciesId: WildBeastId;
  name: string;
  maxHealth: number;
  attackDamage: number;
  moveSpeed: number;
  aggroRange: number;
  xp: number;
  drops: Record<string, number>;
}

export interface CaveBossDropRule {
  itemId: string;
  minQty: number;
  maxQty: number;
  chance: number;
}

export interface CaveBossSpec {
  id: string;
  caveId: CaveId;
  name: string;
  title: string;
  level: number;
  maxHealth: number;
  attackDamage: number;
  moveSpeed: number;
  xp: number;
  coinsReward: number;
  accentColor: string;
  drops: CaveBossDropRule[];
}

export interface CaveDefinition {
  id: CaveId;
  number: number;
  name: string;
  levelRange: string;
  minLevel: number;
  maxLevel: number;
  aggressiveMonsters: boolean;
  hasBoss: boolean;
  coopBoss: boolean;
  accentColor: string;
  ambientGlowHex: number;
  allowedOres: MiningOreTierSpec['itemId'][];
  monsters: CaveMonsterTemplate[];
  description: string;
}

export const CAVE_DEFINITIONS: CaveDefinition[] = [
  {
    id: 'gua_teras',
    number: 1,
    name: 'Gua Teras',
    levelRange: 'Lv. 1–10',
    minLevel: 1,
    maxLevel: 10,
    aggressiveMonsters: false,
    hasBoss: false,
    coopBoss: false,
    accentColor: '#34d399',
    ambientGlowHex: 0x34d399,
    allowedOres: ['batu', 'batu_bara', 'bijih_besi'],
    description:
      'Gua pemula untuk Level 1–10 berisi hewan biasa yang jinak dan bahan tambang dasar seperti Batu Bara serta Bijih Besi.',
    monsters: [
      {
        speciesId: 'serigala_gunung',
        name: 'Serigala Muda Teras',
        maxHealth: 45,
        attackDamage: 7,
        moveSpeed: 1.45,
        aggroRange: 5.5,
        xp: 35,
        drops: { daging: 1, kulit: 2 },
      },
      {
        speciesId: 'babi_hutan',
        name: 'Celeng Kecil Gua',
        maxHealth: 55,
        attackDamage: 9,
        moveSpeed: 1.35,
        aggroRange: 5.0,
        xp: 40,
        drops: { daging: 2, kulit: 2 },
      },
    ],
  },
  {
    id: 'gua_pintu',
    number: 2,
    name: 'Gua Pintu',
    levelRange: 'Lv. 11–20',
    minLevel: 11,
    maxLevel: 20,
    aggressiveMonsters: false,
    hasBoss: false,
    coopBoss: false,
    accentColor: '#38bdf8',
    ambientGlowHex: 0x38bdf8,
    allowedOres: ['batu_bara', 'bijih_besi', 'bijih_tembaga', 'perak'],
    description:
      'Gua tingkat Level 11–20 berisi hewan level bawah–menengah serta urat tambang tambahan berupa Bijih Tembaga dan Perak murni.',
    monsters: [
      {
        speciesId: 'babi_hutan',
        name: 'Celeng Perak Pintu',
        maxHealth: 95,
        attackDamage: 15,
        moveSpeed: 1.65,
        aggroRange: 7.5,
        xp: 64,
        drops: { kulit: 2, daging: 2, taring_buas: 1 },
      },
      {
        speciesId: 'macan_kabut',
        name: 'Macan Lorong Pintu',
        maxHealth: 115,
        attackDamage: 19,
        moveSpeed: 1.95,
        aggroRange: 8.5,
        xp: 78,
        drops: { kulit: 3, taring_buas: 1, bijih_tembaga: 1 },
      },
    ],
  },
  {
    id: 'gua_pawon',
    number: 3,
    name: 'Gua Pawon',
    levelRange: 'Lv. 21–50',
    minLevel: 21,
    maxLevel: 50,
    aggressiveMonsters: true,
    hasBoss: false,
    coopBoss: false,
    accentColor: '#f59e0b',
    ambientGlowHex: 0xf59e0b,
    allowedOres: ['batu_bara', 'bijih_besi', 'bijih_tembaga', 'perak', 'kuarsa', 'bijih_emas', 'berlian'],
    description:
      'Gua Level 21–50 berisi hewan buas yang sangat gampang menyerang serta seluruh barang tambang termasuk Emas & Berlian.',
    monsters: [
      {
        speciesId: 'macan_kabut',
        name: 'Macan Buas Pawon',
        maxHealth: 155,
        attackDamage: 26,
        moveSpeed: 2.35,
        aggroRange: 14.5,
        xp: 110,
        drops: { kulit: 3, daging: 2, taring_buas: 2 },
      },
      {
        speciesId: 'beruang_cadas',
        name: 'Beruang Bara Pawon',
        maxHealth: 205,
        attackDamage: 32,
        moveSpeed: 1.85,
        aggroRange: 14.0,
        xp: 145,
        drops: { kulit: 4, cakar_gunung: 1, bijih_emas: 1 },
      },
    ],
  },
  {
    id: 'gua_pindul',
    number: 4,
    name: 'Gua Pindul',
    levelRange: 'Hewan Buas + Bos',
    minLevel: 25,
    maxLevel: 60,
    aggressiveMonsters: true,
    hasBoss: true,
    coopBoss: false,
    accentColor: '#f43f5e',
    ambientGlowHex: 0xf43f5e,
    allowedOres: ['bijih_besi', 'bijih_tembaga', 'perak', 'kuarsa', 'bijih_emas', 'berlian'],
    description:
      'Dihuni predator buas serta Bos Monster Penjaga Kristal Pindul dengan beragam drop item menarik untuk survival dan teknologi.',
    monsters: [
      {
        speciesId: 'serigala_gunung',
        name: 'Serigala Pengawal Pindul',
        maxHealth: 170,
        attackDamage: 25,
        moveSpeed: 2.2,
        aggroRange: 12.5,
        xp: 115,
        drops: { kulit: 3, taring_buas: 2 },
      },
      {
        speciesId: 'beruang_cadas',
        name: 'Beruang Kristal Pindul',
        maxHealth: 225,
        attackDamage: 34,
        moveSpeed: 1.75,
        aggroRange: 12.5,
        xp: 160,
        drops: { cakar_gunung: 1, kuarsa: 2 },
      },
    ],
  },
  {
    id: 'gua_atap',
    number: 5,
    name: 'Gua Atap',
    levelRange: 'Co-op Bos Lv. 1–10',
    minLevel: 10,
    maxLevel: 99,
    aggressiveMonsters: true,
    hasBoss: true,
    coopBoss: true,
    accentColor: '#a855f7',
    ambientGlowHex: 0xa855f7,
    allowedOres: ['perak', 'kuarsa', 'bijih_emas', 'berlian'],
    description:
      'Arena Bos Monster Lv.1 hingga Lv.10! Pemain dapat bekerja sama dalam grup dan membagi drop bos secara otomatis atau persetujuan kelompok.',
    monsters: [
      {
        speciesId: 'macan_kabut',
        name: 'Penjaga Bayangan Atap',
        maxHealth: 190,
        attackDamage: 28,
        moveSpeed: 2.25,
        aggroRange: 11.5,
        xp: 130,
        drops: { kulit: 3, taring_buas: 2, perak: 1 },
      },
    ],
  },
];

export function getCaveDefinition(caveId: CaveId): CaveDefinition {
  return CAVE_DEFINITIONS.find((c) => c.id === caveId) || CAVE_DEFINITIONS[0];
}

export function getCaveBossSpec(caveId: CaveId, requestedBossLevel = 1): CaveBossSpec | null {
  if (caveId === 'gua_pindul') {
    return {
      id: 'bos_pindul',
      caveId: 'gua_pindul',
      name: 'Raja Kristal Gua Pindul',
      title: 'Bos Penjaga Gua Pindul',
      level: 1,
      maxHealth: 520,
      attackDamage: 30,
      moveSpeed: 1.8,
      xp: 360,
      coinsReward: 160,
      accentColor: '#f43f5e',
      drops: [
        { itemId: 'inti_kristal_gua', minQty: 1, maxQty: 2, chance: 1.0 },
        { itemId: 'taring_bos_gua', minQty: 1, maxQty: 2, chance: 1.0 },
        { itemId: 'relik_mesin_kuno', minQty: 1, maxQty: 1, chance: 0.75 },
        { itemId: 'bijih_emas', minQty: 2, maxQty: 3, chance: 1.0 },
        { itemId: 'berlian', minQty: 1, maxQty: 1, chance: 0.55 },
      ],
    };
  }
  if (caveId === 'gua_atap') {
    const lvl = Math.max(1, Math.min(10, Math.floor(requestedBossLevel)));
    const drops: CaveBossDropRule[] = [
      { itemId: 'inti_kristal_gua', minQty: 1, maxQty: lvl >= 6 ? 3 : 2, chance: 1.0 },
      { itemId: 'taring_bos_gua', minQty: 1, maxQty: lvl >= 5 ? 3 : 2, chance: 1.0 },
      { itemId: 'relik_mesin_kuno', minQty: 1, maxQty: lvl >= 7 ? 2 : 1, chance: 0.85 },
      { itemId: 'bijih_emas', minQty: 1 + Math.floor(lvl / 3), maxQty: 2 + Math.floor(lvl / 2), chance: 1.0 },
      { itemId: 'berlian', minQty: 1, maxQty: lvl >= 7 ? 2 : 1, chance: 0.45 + lvl * 0.05 },
    ];
    if (lvl >= 3) {
      drops.push({ itemId: 'sel_surya_purba', minQty: 1, maxQty: lvl >= 8 ? 2 : 1, chance: 0.55 + lvl * 0.04 });
    }
    if (lvl >= 5) {
      drops.push({ itemId: 'chip', minQty: 1, maxQty: 1, chance: 0.4 + lvl * 0.04 });
    }
    return {
      id: `bos_atap_lv${lvl}`,
      caveId: 'gua_atap',
      name: `Titan Obsidian Atap Lv.${lvl}`,
      title: `Bos Monster Gua Atap · Tingkat ${lvl}/10`,
      level: lvl,
      maxHealth: Math.round(450 + lvl * 280 + lvl * lvl * 12),
      attackDamage: Math.round(22 + lvl * 5.2),
      moveSpeed: 1.75 + Math.min(0.65, lvl * 0.06),
      xp: 280 + lvl * 140,
      coinsReward: 110 + lvl * 55,
      accentColor: '#a855f7',
      drops,
    };
  }
  return null;
}

export function rollCaveMiningYield(
  caveId: CaveId,
  miningLevel: number,
  equippedTool: string,
  preferredOreId?: MiningOreTierSpec['itemId'],
): {
  drops: Array<{ itemId: MiningOreTierSpec['itemId']; name: string; amount: number; isRare: boolean }>;
  gainedMiningXp: number;
  unlockedPoolNames: string[];
} {
  const cave = getCaveDefinition(caveId);
  const level = Math.max(1, Math.floor(miningLevel));
  const caveTiers = MINING_ORE_TIERS.filter((tier) => cave.allowedOres.includes(tier.itemId));
  // Each cave unlocks its characteristic minerals immediately inside its portal;
  // higher player mining skill raises rare mineral drop weight & bonus quantities!
  const eligible = caveTiers.filter((tier) => {
    if (caveId === 'gua_teras') return true;
    if (caveId === 'gua_pintu') return true;
    if (caveId === 'gua_pawon') {
      // All ores including Gold always mineable in Gua Pawon; diamond opens naturally or via skill
      return tier.itemId !== 'berlian' || level >= 3;
    }
    return true;
  });

  const pool = eligible.length > 0 ? eligible : caveTiers;
  const toolBonus = getToolHarvestBonus(equippedTool);
  const rollCount = (cave.number >= 3 || level >= 4 ? 2 : 1) + (Math.random() < 0.35 ? 1 : 0);

  const weighted = pool.map((tier) => {
    const skillBoost = 1 + Math.max(0, level - 1) * (tier.requiredMiningLevel >= 3 ? 0.38 : 0.08);
    const preferredBoost = preferredOreId && tier.itemId === preferredOreId ? 2.6 : 1;
    return {
      tier,
      effectiveWeight: tier.weight * skillBoost * preferredBoost,
    };
  });

  const totalWeight = weighted.reduce((sum, entry) => sum + entry.effectiveWeight, 0);
  const counts = new Map<MiningOreTierSpec['itemId'], { spec: MiningOreTierSpec; amount: number }>();

  for (let r = 0; r < rollCount; r += 1) {
    let cursor = Math.random() * totalWeight;
    let chosen = weighted[0].tier;
    for (const entry of weighted) {
      cursor -= entry.effectiveWeight;
      if (cursor <= 0) {
        chosen = entry.tier;
        break;
      }
    }
    const baseQty = chosen.requiredMiningLevel >= 4 ? 1 : toolBonus >= 3 ? 2 : 1;
    const prev = counts.get(chosen.itemId);
    counts.set(chosen.itemId, {
      spec: chosen,
      amount: (prev?.amount || 0) + baseQty,
    });
  }

  let gainedMiningXp = 12 + cave.number * 4;
  const drops: Array<{ itemId: MiningOreTierSpec['itemId']; name: string; amount: number; isRare: boolean }> = [];
  for (const { spec, amount } of counts.values()) {
    gainedMiningXp += spec.xpPerUnit * amount;
    drops.push({
      itemId: spec.itemId,
      name: spec.name,
      amount,
      isRare: spec.requiredMiningLevel >= 3,
    });
  }

  return {
    drops,
    gainedMiningXp,
    unlockedPoolNames: pool.map((e) => e.name),
  };
}

// ============================================================
// ALUR CERITA & KEJUTAN NUSANTARA
// ============================================================

export interface StoryChoice {
  id: string;
  label: string;
  twistText: string;
  rewardItems?: Record<string, number>;
  rewardCoins?: number;
  rewardXp?: number;
  rewardMiningXp?: number;
}

export interface StoryChapter {
  id: string;
  triggerLabel: string;
  title: string;
  narrative: string;
  twistTag: string;
  choices: [StoryChoice, StoryChoice];
}

export const STORY_CHAPTERS: StoryChapter[] = [
  {
    id: 'story_lentera_desa',
    triggerLabel: 'Bisikan Angin Telaga Desa',
    title: 'Kapsul Waktu di Bawah Jembatan Tua',
    narrative:
      'Saat melangkah di dekat tepian Telaga Desa, kaki kamu menyentuh lempeng perunggu berukir aksara kuno yang masih hangat memancarkan cahaya biru lembut.',
    twistTag: 'Kejutan Penjelajah Awal',
    choices: [
      {
        id: 'buka_kapsul',
        label: 'Buka Segel Perunggu dengan Hati-Hati',
        twistText:
          'Di dalamnya tersimpan kompas bambu tua, segenggam bijih besi murni, serta kristal kuarsa tentang lokasi Gua Kristal di timur laut!',
        rewardItems: { bijih_besi: 2, kuarsa: 1, batu_bara: 2 },
        rewardXp: 45,
      },
      {
        id: 'serahkan_tetua',
        label: 'Catat Prasasti untuk Arsip Desa Damai',
        twistText:
          'Para warga takjub dengan salinan aksara itu dan memberimu bekal kayu, serat pancing, bibit padi, serta sebongkah perak desa.',
        rewardItems: { kayu: 4, serat: 4, bibit: 2, perak: 1 },
        rewardXp: 40,
      },
    ],
  },
  {
    id: 'story_gua_bergema',
    triggerLabel: 'Gema Misterius Gua Tambang',
    title: 'Rel Tua & Lentera Penambang Hilang',
    narrative:
      'Begitu memasuki lengkungan batu Gua Tambang Nusantara, lentera minyak tiba-tiba menyala sendiri dan memantulkan kilau perak serta berlian di langit-langit gua!',
    twistTag: 'Kejutan Dungeon Gua',
    choices: [
      {
        id: 'ikuti_rel',
        label: 'Telusuri Rel Lori Tua ke Lorong Kiri',
        twistText:
          'Di ujung rel kamu menemukan tas kulit penambang purba berisi batu bara berkualitas tinggi, bijih besi, dan pengalaman tambang berharga!',
        rewardItems: { batu_bara: 4, bijih_besi: 2 },
        rewardMiningXp: 45,
        rewardXp: 45,
      },
      {
        id: 'ketuk_kristal',
        label: 'Ketuk Dinding Kristal yang Berdengung',
        twistText:
          'Getarannya meruntuhkan rongga tersembunyi penuh perak murni dan kuarsa—ternyata gua ini menyimpan urat permata bertingkat hingga berlian!',
        rewardItems: { perak: 2, kuarsa: 2 },
        rewardMiningXp: 55,
        rewardXp: 40,
      },
    ],
  },
  {
    id: 'story_ikan_bercahaya',
    triggerLabel: 'Tangkapan Ikan Unik Pertama',
    title: 'Kolektor Galeri Mengirim Kurir Merpati',
    narrative:
      'Seekor merpati pembawa surat hinggap di bahumu! Kurator Galeri Akuarium Nusantara mendengar kabar tentang ikan unik buruanmu dan menaruh perhatian besar.',
    twistTag: 'Kejutan Galeri Ikan',
    choices: [
      {
        id: 'terima_undangan',
        label: 'Siapkan Akuarium Pajangan di Galeri',
        twistText:
          'Kurator mengirimkan bahan baku kaca silika dan kayu lapis agar ikanmu bisa dipajang di Galeri, disukai warga, didonasi, atau dilelang!',
        rewardItems: { pasir_silika: 4, kayu: 4, perak: 1 },
        rewardXp: 50,
      },
      {
        id: 'teliti_sisik',
        label: 'Teliti Bio-Optik Sisik Ikan di Lab',
        twistText:
          'Analisis sisik menghasilkan temuan kristal kuarsa dan seekor ikan lentera cadangan untuk penelitian dan galeri.',
        rewardItems: { kuarsa: 2, ikan_lentera: 1 },
        rewardXp: 65,
      },
    ],
  },
  {
    id: 'story_niaga_nusantara',
    triggerLabel: 'Membangun Lapak / Ruko Pertama',
    title: 'Karavan Pedagang dari Seberang Pulau',
    narrative:
      'Berdirinya lapak hunianmu menarik rombongan pedagang lintas selat. Mereka terkejut melihat semangat niagamu dari tikar sederhana hingga siap berkembang.',
    twistTag: 'Kejutan Ekonomi & Hunian',
    choices: [
      {
        id: 'jamu_karavan',
        label: 'Jamui Karavan dengan Hidangan Hangat',
        twistText:
          'Mereka membalas budi dengan memberi bata konstruksi dan perak murni (dapat ditukar menjadi koin di Bursa) untuk mempercepat peningkatan menuju Ruko!',
        rewardItems: { bata: 4, daging_bakar: 1, perak: 1 },
        rewardXp: 55,
      },
      {
        id: 'tukar_cetak_biru',
        label: 'Pelajari Jaringan Logistik & Kurir',
        twistText:
          'Pimpinan karavan membocorkan cara mengelola stok tembaga dan besi tempa sebagai fondasi Toko Online masa depan.',
        rewardItems: { bijih_tembaga: 3, besi_tempa: 2 },
        rewardXp: 65,
      },
    ],
  },
  {
    id: 'story_harta_berlian',
    triggerLabel: 'Penemuan Urat Perak / Berlian',
    title: 'Rahasia Inti Gunung Berapi Padam',
    narrative:
      'Hantaman beliungmu membuka geode raksasa berkilau di kedalaman Gua Tambang! Tekanan tektonik jutaan tahun lalu mengkristalkan karbon murni di tempat ini.',
    twistTag: 'Kejutan Mineral Langka',
    choices: [
      {
        id: 'ukir_permata',
        label: 'Ambil Inti Kristal Berlian & Perak',
        twistText:
          'Pecahan geode menghasilkan berlian langka dan perak murni—nama penambangmu mulai melegenda di seantero Nusantara!',
        rewardItems: { berlian: 1, perak: 1 },
        rewardMiningXp: 70,
        rewardXp: 80,
      },
      {
        id: 'jual_lelang_mineral',
        label: 'Catat Koordinat Urat untuk Konsorsium Tambang',
        twistText:
          'Konsorsium mengirimkan bijih emas murni dan batu bara siap cetak koin emas sebagai imbalan hak paten eksplorasi.',
        rewardItems: { bijih_emas: 2, batu_bara: 4 },
        rewardMiningXp: 55,
        rewardXp: 70,
      },
    ],
  },
  {
    id: 'story_era_digital_toko',
    triggerLabel: 'Mencapai Era Modern / Toko Online',
    title: 'Pesanan Perdana Lintas Benua!',
    narrative:
      'Jaringan nirkabel menara desa bergetar—sistem etalase modernmu baru saja menerima pesanan lintas benua pertama dari luar Nusantara!',
    twistTag: 'Kejutan Peradaban Mutakhir',
    choices: [
      {
        id: 'luncurkan_ekspres',
        label: 'Aktifkan Pengiriman Otomatis Drone Surya',
        twistText:
          'Pengiriman tuntas dalam hitungan detik! Pelanggan internasional mengirim komponen prosesor canggih dan berlian kristal sebagai penghargaan.',
        rewardItems: { chip: 1, baterai: 2, berlian: 1 },
        rewardXp: 120,
      },
      {
        id: 'donasi_riset_hijau',
        label: 'Investasikan Sebagian Laba untuk Energi Bersih',
        twistText:
          'Lembaga riset Nusantara mengirimkan panel surya eksperimental, kaca silikon, dan pengakuan sebagai Pelopor Ekologi Digital.',
        rewardItems: { panel_surya: 1, kaca_silikon: 3, perak: 2 },
        rewardXp: 140,
      },
    ],
  },
];

export interface CraftTargetMatch {
  kind: 'recipe' | 'weapon' | 'armor' | 'accessory';
  targetId: string;
  cardDomId: string;
  filter: 'alat' | 'olahan' | 'komponen' | 'konsumsi' | 'senjata' | 'pakaian' | 'asesoris';
  label: string;
}

export function resolveCraftTargetForItem(itemId: string, unlockedTechs: string[] = []): CraftTargetMatch | null {
  const recipeMatches = CRAFTING_RECIPES.filter((r) => r.outputId === itemId && !r.coinsReward);
  if (recipeMatches.length > 0) {
    const preferred =
      recipeMatches.find((r) => !r.id.startsWith('boss-') && (!r.requiredTech || unlockedTechs.includes(r.requiredTech))) ||
      recipeMatches.find((r) => !r.id.startsWith('boss-')) ||
      recipeMatches.find((r) => !r.requiredTech || unlockedTechs.includes(r.requiredTech)) ||
      recipeMatches[0];
    return {
      kind: 'recipe',
      targetId: preferred.id,
      cardDomId: `craft-card-${preferred.id}`,
      filter: preferred.category,
      label: preferred.outputName,
    };
  }
  const weapon = WEAPONS.find((w) => w.id === itemId && w.id !== 'tangan-kosong');
  if (weapon) {
    return {
      kind: 'weapon',
      targetId: weapon.id,
      cardDomId: `craft-card-weapon-${weapon.id}`,
      filter: 'senjata',
      label: weapon.name,
    };
  }
  const armor = ARMORS.find((a) => a.id === itemId && a.id !== 'kain-lusuh');
  if (armor) {
    return {
      kind: 'armor',
      targetId: armor.id,
      cardDomId: `craft-card-armor-${armor.id}`,
      filter: 'pakaian',
      label: armor.name,
    };
  }
  const accessory = ACCESSORIES.find((acc) => acc.id === itemId && acc.id !== 'tanpa-asesoris');
  if (accessory) {
    return {
      kind: 'accessory',
      targetId: accessory.id,
      cardDomId: `craft-card-accessory-${accessory.id}`,
      filter: 'asesoris',
      label: accessory.name,
    };
  }
  return null;
}

export function getRawItemSourceHint(itemId: string): string {
  const label = ITEMS[itemId]?.name || itemId;
  switch (itemId) {
    case 'kayu':
    case 'batu':
    case 'serat':
    case 'bibit':
      return `${label} merupakan bahan alam — kumpulkan langsung di Desa Damai atau Hutan Tropis (atau aktifkan Auto Kumpul).`;
    case 'tanah_liat':
    case 'pasir_silika':
      return `${label} diambil di Tepian Sungai Jernih (sekitar jembatan & bantaran sungai).`;
    case 'bijih_besi':
    case 'batu_bara':
      return `${label} ditambang di dalam Gua Teras (atau Gua Pintu / Pawon) lewat portal gua.`;
    case 'bijih_tembaga':
    case 'perak':
      return `${label} ditambang di dalam Gua Pintu atau gua tingkat lebih tinggi.`;
    case 'bijih_emas':
    case 'kuarsa':
      return `${label} ditambang di dalam Gua Pawon atau gua tingkat tinggi (atau dari kejutan cerita & tambang level tinggi).`;
    case 'berlian':
      return `${label} ditambang pada urat langka di gua tingkat atas / skill tambang Lv.5+.`;
    case 'kulit':
    case 'daging':
    case 'taring_buas':
    case 'cakar_gunung':
      return `${label} didapat dengan berburu hewan buas di Pegunungan Berbahaya atau monster dalam gua.`;
    case 'padi':
      return `${label} dipanen dari petak sawahmu (tanam Bibit Padi Liar lalu siram & panen).`;
    case 'ikan_lentera':
    case 'lele_kaca':
    case 'ikan_gergaji':
    case 'nautilus_pelangi':
    case 'belut_listrik':
    case 'koi_kristal':
      return `${label} dipancing di Telaga Teratai atau kolam hutan menggunakan Joran Pancing.`;
    case 'relik_mesin_kuno':
    case 'inti_kristal_gua':
      return `${label} adalah drop langka dari Bos Monster di Gua Pindul atau Gua Atap.`;
    default:
      return `${label} dapat dikumpulkan di dunia, ditambang di gua, atau dibeli di Bursa Pemain.`;
  }
}




