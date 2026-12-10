import type { LucideIcon } from 'lucide-react';
import {
  Bike,
  Bot,
  BrainCircuit,
  Car,
  Cpu,
  Flame,
  Hammer,
  Home,
  Hotel,
  Laptop,
  Lightbulb,
  Plane,
  RadioTower,
  Rocket,
  Sparkles,
  TrainFront,
  Wifi,
  Wrench,
  Zap,
} from 'lucide-react';

export type TechEra = 'tradisional' | 'pertanian' | 'industri' | 'listrik' | 'digital' | 'modern';

export interface Technology {
  id: string;
  name: string;
  era: TechEra;
  cost: number;
  xp: number;
  description: string;
  benefit: string;
  icon: LucideIcon;
  required?: string;
}

export interface ShopItem {
  id: string;
  name: string;
  category: 'alat' | 'bahan' | 'gadget';
  cost: number;
  description: string;
  icon: LucideIcon;
}

export interface Property {
  id: string;
  name: string;
  type: 'rumah' | 'hotel';
  cost: number;
  rentCost?: number;
  description: string;
  icon: LucideIcon;
}

export interface Vehicle {
  id: string;
  name: string;
  cost: number;
  speed: number;
  description: string;
  icon: LucideIcon;
}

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
  era: TechEra;
  description: string;
  requirements: Record<string, number>;
}

export interface PlayerProfile {
  id: string;
  name: string;
  level: number;
  xp: number;
  coins: number;
  unlockedTechs: string[];
  inventory: Record<string, number>;
  ownedProperties: string[];
  rentedHotel: string | null;
  ownedVehicles: string[];
  activeVehicle: string | null;
  completedJobs: number;
  health: number;
  maxHealth: number;
  equippedWeapon: string;
  equippedArmor: string;
  farmPlots: Array<{ id: string; stage: 'empty' | 'planted' | 'watered' | 'ready'; readyAt?: string }>;
  createdAt: string;
  lastSavedAt: string;
}

export const TECHNOLOGIES: Technology[] = [
  {
    id: 'batu',
    name: 'Peralatan Batu',
    era: 'tradisional',
    cost: 0,
    xp: 0,
    description: 'Kapak sederhana dan alat serpih untuk bertahan hidup.',
    benefit: 'Membuka pekerjaan pengumpulan sumber daya.',
    icon: Hammer,
  },
  {
    id: 'api',
    name: 'Pengendalian Api',
    era: 'tradisional',
    cost: 80,
    xp: 80,
    description: 'Memasak, menerangi malam, dan menjaga diri dari cuaca.',
    benefit: '+10% hasil pekerjaan.',
    icon: Flame,
    required: 'batu',
  },
  {
    id: 'pertanian',
    name: 'Pertanian',
    era: 'pertanian',
    cost: 220,
    xp: 170,
    description: 'Menanam pangan dan membangun pemukiman tetap.',
    benefit: 'Membuka pekerjaan pertanian.',
    icon: Sparkles,
    required: 'api',
  },
  {
    id: 'mesin-uap',
    name: 'Mesin Uap',
    era: 'industri',
    cost: 520,
    xp: 320,
    description: 'Tenaga mekanis untuk pabrik, kereta, dan produksi massal.',
    benefit: '+20% hasil pekerjaan.',
    icon: TrainFront,
    required: 'pertanian',
  },
  {
    id: 'listrik',
    name: 'Listrik',
    era: 'listrik',
    cost: 1100,
    xp: 560,
    description: 'Energi serbaguna yang mengubah rumah dan industri.',
    benefit: 'Membuka gadget dan kendaraan modern.',
    icon: Zap,
    required: 'mesin-uap',
  },
  {
    id: 'komputer',
    name: 'Komputer',
    era: 'digital',
    cost: 2300,
    xp: 900,
    description: 'Mengolah data dan menciptakan dunia kerja digital.',
    benefit: 'Membuka pekerjaan teknologi.',
    icon: Laptop,
    required: 'listrik',
  },
  {
    id: 'internet',
    name: 'Internet',
    era: 'digital',
    cost: 4300,
    xp: 1400,
    description: 'Menghubungkan manusia, informasi, dan layanan global.',
    benefit: '+35% hasil pekerjaan.',
    icon: Wifi,
    required: 'komputer',
  },
  {
    id: 'ai',
    name: 'Kecerdasan Buatan',
    era: 'modern',
    cost: 8500,
    xp: 2600,
    description: 'Menciptakan sistem yang belajar dan mempercepat inovasi.',
    benefit: 'Membuka era teknologi mutakhir.',
    icon: BrainCircuit,
    required: 'internet',
  },
];

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'bibit',
    name: 'Bibit Padi',
    category: 'bahan',
    cost: 18,
    description: 'Benih untuk menanam pangan di plot pertanian.',
    icon: Sparkles,
  },
  {
    id: 'kapak',
    name: 'Kapak Batu',
    category: 'alat',
    cost: 35,
    description: 'Alat awal untuk mengumpulkan kayu dan batu.',
    icon: Hammer,
  },
  {
    id: 'obor',
    name: 'Obor',
    category: 'alat',
    cost: 65,
    description: 'Penerangan untuk menjelajah saat malam.',
    icon: Flame,
  },
  {
    id: 'perkakas',
    name: 'Perkakas Mesin',
    category: 'alat',
    cost: 240,
    description: 'Meningkatkan efisiensi pekerjaan industri.',
    icon: Wrench,
  },
  {
    id: 'mesin_kecil',
    name: 'Komponen Mesin',
    category: 'gadget',
    cost: 280,
    description: 'Rangkaian mekanis untuk senjata bertekanan uap.',
    icon: Wrench,
  },
  {
    id: 'baterai',
    name: 'Baterai Portabel',
    category: 'gadget',
    cost: 480,
    description: 'Sumber energi untuk perangkat modern.',
    icon: Lightbulb,
  },
  {
    id: 'chip',
    name: 'Chip Komputer',
    category: 'gadget',
    cost: 920,
    description: 'Komponen penting untuk membangun perangkat digital.',
    icon: Cpu,
  },
  {
    id: 'robot',
    name: 'Robot Asisten',
    category: 'gadget',
    cost: 1800,
    description: 'Asisten otomatis yang membantu aktivitas harian.',
    icon: Bot,
  },
];

export const WEAPONS: Weapon[] = [
  {
    id: 'tongkat-batu',
    name: 'Tongkat Batu',
    damage: 10,
    era: 'tradisional',
    description: 'Senjata sederhana untuk menjaga jarak dari hewan liar.',
    requirements: { kayu: 2, batu: 1 },
  },
  {
    id: 'pedang-tajam',
    name: 'Pedang Tajam',
    damage: 24,
    era: 'pertanian',
    description: 'Bilah baja yang dibuat dari bijih yang ditempa dengan hati-hati.',
    requirements: { bijih_besi: 4, kayu: 2, batu: 1 },
  },
  {
    id: 'senapan-uap',
    name: 'Senapan Uap',
    damage: 42,
    era: 'industri',
    description: 'Senjata mekanis bertekanan untuk menghadapi ancaman besar.',
    requirements: { bijih_besi: 8, mesin_kecil: 2, batu_bara: 3 },
  },
  {
    id: 'blaster-plasma',
    name: 'Blaster Plasma',
    damage: 68,
    era: 'listrik',
    description: 'Energi terkontrol yang mampu menembus pelindung berat.',
    requirements: { baterai: 3, chip: 2, bijih_besi: 5 },
  },
  {
    id: 'senjata-laser',
    name: 'Senjata Laser',
    damage: 96,
    era: 'digital',
    description: 'Laser presisi dengan pemrosesan energi dan pendinginan aktif.',
    requirements: { chip: 5, baterai: 4, kristal: 2 },
  },
];

export const ARMORS: Armor[] = [
  {
    id: 'pakaian-rami',
    name: 'Pakaian Rami',
    defense: 4,
    era: 'tradisional',
    description: 'Pakaian sederhana yang melindungi dari luka ringan.',
    requirements: { serat: 4 },
  },
  {
    id: 'jubah-kulit',
    name: 'Jubah Kulit',
    defense: 10,
    era: 'pertanian',
    description: 'Kulit hewan yang dijahit menjadi pelindung fleksibel.',
    requirements: { kulit: 3, serat: 2 },
  },
  {
    id: 'zirah-baja',
    name: 'Zirah Baja',
    defense: 22,
    era: 'industri',
    description: 'Pelat logam yang menahan serangan dan benturan berat.',
    requirements: { bijih_besi: 6, batu_bara: 2 },
  },
  {
    id: 'armor-plasma',
    name: 'Armor Plasma',
    defense: 38,
    era: 'listrik',
    description: 'Lapisan energi aktif yang meredam dampak berbahaya.',
    requirements: { baterai: 3, bijih_besi: 4, chip: 1 },
  },
  {
    id: 'exo-armor',
    name: 'Exo-Armor',
    defense: 58,
    era: 'digital',
    description: 'Rangka eksoskeleton dengan sensor dan perlindungan adaptif.',
    requirements: { chip: 6, baterai: 5, kristal: 3 },
  },
];

export const PROPERTIES: Property[] = [
  {
    id: 'pondok',
    name: 'Pondok Awal',
    type: 'rumah',
    cost: 500,
    description: 'Tempat berteduh sederhana untuk memulai kehidupan.',
    icon: Home,
  },
  {
    id: 'rumah-modern',
    name: 'Rumah Modern',
    type: 'rumah',
    cost: 3200,
    description: 'Hunian nyaman dengan listrik dan peralatan modern.',
    icon: Home,
  },
  {
    id: 'villa-smart',
    name: 'Villa Smart Home',
    type: 'rumah',
    cost: 7800,
    description: 'Rumah masa depan dengan sistem otomatis dan energi hijau.',
    icon: Sparkles,
  },
  {
    id: 'hotel-kota',
    name: 'Hotel Kota',
    type: 'hotel',
    cost: 0,
    rentCost: 180,
    description: 'Menginap satu malam di pusat kota.',
    icon: Hotel,
  },
  {
    id: 'hotel-lux',
    name: 'Hotel Luxury',
    type: 'hotel',
    cost: 0,
    rentCost: 650,
    description: 'Menginap dengan fasilitas premium dan akses cepat.',
    icon: Hotel,
  },
];

export const VEHICLES: Vehicle[] = [
  {
    id: 'sepeda',
    name: 'Sepeda',
    cost: 260,
    speed: 20,
    description: 'Transportasi sederhana untuk perjalanan dekat.',
    icon: Bike,
  },
  {
    id: 'mobil',
    name: 'Mobil Elektrik',
    cost: 2100,
    speed: 85,
    description: 'Mobil bertenaga listrik untuk perjalanan kota.',
    icon: Car,
  },
  {
    id: 'kereta',
    name: 'Kereta Cepat',
    cost: 4600,
    speed: 180,
    description: 'Akses transportasi antarkota dengan cepat.',
    icon: TrainFront,
  },
  {
    id: 'pesawat',
    name: 'Pesawat Pribadi',
    cost: 12000,
    speed: 850,
    description: 'Menjelajah dunia tanpa batas dan dalam waktu singkat.',
    icon: Plane,
  },
];

export const ERA_LABELS: Record<TechEra, string> = {
  tradisional: 'Era Tradisional',
  pertanian: 'Era Pertanian',
  industri: 'Revolusi Industri',
  listrik: 'Era Listrik',
  digital: 'Era Digital',
  modern: 'Era Mutakhir',
};

export const WORLD_JOBS = [
  {
    id: 'kumpulkan',
    title: 'Mengumpulkan Sumber Daya',
    description: 'Cari kayu, batu, dan bahan dasar.',
    reward: 28,
    xp: 18,
    icon: Hammer,
  },
  {
    id: 'bertani',
    title: 'Bertani',
    description: 'Tanam dan panen bahan pangan.',
    reward: 58,
    xp: 32,
    icon: Sparkles,
  },
  {
    id: 'pabrik',
    title: 'Bekerja di Pabrik',
    description: 'Produksi barang menggunakan mesin.',
    reward: 105,
    xp: 55,
    icon: Wrench,
  },
  {
    id: 'digital',
    title: 'Pekerjaan Digital',
    description: 'Bangun layanan dan produk teknologi.',
    reward: 220,
    xp: 110,
    icon: RadioTower,
  },
  {
    id: 'ai',
    title: 'Riset AI',
    description: 'Latih sistem cerdas untuk memecahkan masalah.',
    reward: 480,
    xp: 220,
    icon: Bot,
  },
];
