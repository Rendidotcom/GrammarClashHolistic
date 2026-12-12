/**
 * Sistem Moderasi Chat MMO RPG Berbahasa Indonesia (Adab, Budaya & Ramah Anak)
 * ---------------------------------------------------------------------------
 * Menerapkan Aturan 1–5:
 * 1. Deteksi kata kasar/umpatan (Indonesia, Sunda, gamer slang) dalam tingkat Berat, Sedang, Ringan.
 * 2. Normalisasi variasi penulisan (leet-speak, huruf berulang, singkatan konsonan, spasi/simbol, pecah kata, fullwidth, emoji).
 * 3. Pencegahan false positive dengan pemeriksaan batas kata utuh, konteks hewan/edukasi, dan whitelist istilah game.
 * 4. Proteksi tautan web, domain tersamar, penyingkat link, undangan luar, IP, phishing, dan info kontak pribadi.
 * 5. Konteks bercanda vs menyerang serta output JSON standar ({ keputusan, kategori, pesan_bersih, tingkat_pelanggaran, alasan_singkat }).
 */

export type ModerationDecision = 'AMAN' | 'SENSOR' | 'BLOKIR';

export type ModerationCategory =
  | 'umpatan_berat'
  | 'umpatan_sedang'
  | 'umpatan_ringan'
  | 'sara'
  | 'seksual'
  | 'ancaman'
  | 'link'
  | 'phishing'
  | 'kontak_pribadi';

export interface ChatModerationResult {
  keputusan: ModerationDecision;
  kategori: ModerationCategory[];
  pesan_bersih: string;
  tingkat_pelanggaran: 0 | 1 | 2 | 3;
  alasan_singkat: string;
  // Alias kompatibilitas dengan pemanggil internal klien/server
  allowed: boolean;
  cleanText: string;
  reason?: string;
}

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '6': 'g',
  '7': 't',
  '8': 'b',
  '9': 'g',
  '@': 'a',
  '$': 's',
  '!': 'i',
  '|': 'i',
};

// Whitelist kata normal Indonesia/Inggris & istilah resmi dalam game agar tidak pernah salah blokir
const SAFE_WORD_WHITELIST = new Set<string>([
  'kasus',
  'asumsi',
  'asuransi',
  'asupan',
  'asuhan',
  'asuh',
  'pantai',
  'santai',
  'tainted',
  'taiwan',
  'peleton',
  'pelerai',
  'analisis',
  'analisa',
  'bangsa',
  'bangsawan',
  'bangun',
  'membangun',
  'bangunan',
  'sialnya',
  'bokeh',
  'kunyah',
  'cukup',
  'mencukupi',
  'kecukupan',
  'cuka',
  'cukur',
  'siap',
  'siapa',
  'siang',
  'rahasia',
  'manusia',
  'asia',
  'indonesia',
  'nusantara',
  'kontribusi',
  'kontrak',
  'kontrol',
  'kontak',
  'konteks',
  'memerlukan',
  'diperlukan',
  'perlu',
  'memerah',
  'pemerah',
  'pancing',
  'memancing',
  'seruling',
  'beruang',
  'serigala',
  'celeng',
  'macan',
  'kuarsa',
  'silika',
  'tembaga',
  'baterai',
  'obor',
  'bambu',
  'cangkul',
  'beliung',
  'kayu',
  'batu',
  'serat',
  'padi',
  'ikan',
  'kolam',
  'telaga',
  'desa',
  'hutan',
  'gunung',
  'surya',
  'sembuh',
  'api',
  'petir',
  'damai',
  'teratai',
  'lentera',
  'nautilus',
  'belut',
  'koi',
  'kristal',
]);

// Kata-kata seksual/vulgar, penghinaan perempuan, makian ekstrem (Tingkat BERAT -> BLOKIR)
const SEVERE_SEXUAL_WORDS = new Set<string>([
  'kontol',
  'konthol',
  'kontholl',
  'momok',
  'memek',
  'memeq',
  'memex',
  'ngentot',
  'ngentod',
  'entot',
  'kentot',
  'ngewe',
  'ewe',
  'pepek',
  'peler',
  'jembut',
  'titit',
  'sepong',
  'pantek',
  'panteq',
  'kimak',
  'pukimak',
  'puki',
  'itil',
  'bokep',
  'porno',
  'porn',
  'hentai',
  'colmek',
  'coli',
  'cuki',
  'cibai',
  'toket',
  'tetek',
  'ngaceng',
  'sange',
  'lonte',
  'pelacur',
  'jablay',
  'perek',
  'sundal',
  'bispak',
  'pecun',
  'whore',
  'slut',
  'pussy',
  'cock',
  'dick',
  'cunt',
  'fuck',
  'fucking',
  'fucker',
  'fucked',
  'motherfucker',
]);

const SEVERE_ABUSE_WORDS = new Set<string>([
  'jancok',
  'jancuk',
  'cuk',
  'dancok',
  'asu',
  'bangsat',
  'bangsad',
  'bajingan',
  'keparat',
  'sialan',
  'laknat',
  'bedebah',
  'asshole',
  'bastard',
  'bitch',
  'bitches',
  'shit',
  'bullshit',
  'murahan',
  'kys',
]);

const SEVERE_PHRASES: Array<{ phrase: string; category: ModerationCategory }> = [
  // Penghinaan ke orang tua / keluarga
  { phrase: 'anak anjing', category: 'umpatan_berat' },
  { phrase: 'anak haram', category: 'umpatan_berat' },
  { phrase: 'anak setan', category: 'umpatan_berat' },
  { phrase: 'anak babi', category: 'umpatan_berat' },
  { phrase: 'ibu lu', category: 'umpatan_berat' },
  { phrase: 'ibu lo', category: 'umpatan_berat' },
  { phrase: 'bapak lu', category: 'umpatan_berat' },
  { phrase: 'bapak lo', category: 'umpatan_berat' },
  { phrase: 'bapak kau', category: 'umpatan_berat' },
  { phrase: 'emak lu', category: 'umpatan_berat' },
  { phrase: 'emak lo', category: 'umpatan_berat' },
  { phrase: 'emak kau', category: 'umpatan_berat' },
  { phrase: 'mak lo', category: 'umpatan_berat' },
  { phrase: 'mak lu', category: 'umpatan_berat' },
  { phrase: 'ema sia', category: 'umpatan_berat' },
  { phrase: 'bapa sia', category: 'umpatan_berat' },
  // Ancaman & doxing / suruh bunuh diri
  { phrase: 'uninstall aja', category: 'ancaman' },
  { phrase: 'bunuh diri', category: 'ancaman' },
  { phrase: 'mati aja lu', category: 'ancaman' },
  { phrase: 'mati aja lo', category: 'ancaman' },
  { phrase: 'mati aja kau', category: 'ancaman' },
  { phrase: 'mati aja', category: 'ancaman' },
  { phrase: 'mati sana', category: 'ancaman' },
  { phrase: 'kill yourself', category: 'ancaman' },
  { phrase: 'go die', category: 'ancaman' },
  { phrase: 'lu beban tim', category: 'ancaman' },
  { phrase: 'lo beban tim', category: 'ancaman' },
  { phrase: 'sampah masyarakat', category: 'ancaman' },
  { phrase: 'otak udang', category: 'umpatan_berat' },
  { phrase: 'otak kosong', category: 'umpatan_berat' },
  { phrase: 'bocil kematian', category: 'ancaman' },
  { phrase: 'gue bunuh lu', category: 'ancaman' },
  { phrase: 'gw bunuh lu', category: 'ancaman' },
  { phrase: 'gue bunuh lo', category: 'ancaman' },
  { phrase: 'gue cari rumah lu', category: 'ancaman' },
  { phrase: 'gw cari rumah lu', category: 'ancaman' },
  { phrase: 'cari rumah lu', category: 'ancaman' },
  { phrase: 'gue doxing lu', category: 'ancaman' },
  { phrase: 'gw doxing lu', category: 'ancaman' },
  { phrase: 'doxing lu', category: 'ancaman' },
  { phrase: 'gue hack akun lu', category: 'ancaman' },
  { phrase: 'gw hack akun lu', category: 'ancaman' },
  { phrase: 'hack akun lu', category: 'ancaman' },
  // SARA / diskriminasi bernada hinaan
  { phrase: 'dasar kafir', category: 'sara' },
  { phrase: 'kafir lu', category: 'sara' },
  { phrase: 'lu kafir', category: 'sara' },
  { phrase: 'dasar cina', category: 'sara' },
  { phrase: 'cina lu', category: 'sara' },
  { phrase: 'cina bangsat', category: 'sara' },
  { phrase: 'dasar cacat', category: 'sara' },
  { phrase: 'cacat lu', category: 'sara' },
  { phrase: 'lu cacat', category: 'sara' },
  { phrase: 'dasar autis', category: 'sara' },
  { phrase: 'autis lu', category: 'sara' },
  { phrase: 'lu autis', category: 'sara' },
  { phrase: 'dasar bencong', category: 'sara' },
  { phrase: 'bencong lu', category: 'sara' },
  { phrase: 'dasar banci', category: 'sara' },
  { phrase: 'banci lu', category: 'sara' },
  // Makian Sunda berat saat digabung dengan penghinaan keras
  { phrase: 'bangsat sia', category: 'umpatan_berat' },
];

// Kata SEDANG -> sensor menjadi *** (termasuk singkatan vokal & Sunda kasar)
const MODERATE_WORDS = new Set<string>([
  'anjing',
  'anjyng',
  'anjeng',
  'ajeng',
  'anjir',
  'anjrit',
  'anjink',
  'anying',
  'anjg',
  'ajg',
  'anj',
  'anjim',
  'anjay',
  'njing',
  'njir',
  'tai',
  'taik',
  'tahi',
  'brengsek',
  'kampret',
  'sompret',
  'kunyuk',
  'monyet',
  'babi',
  'bangke',
  'bangkai',
  'setan',
  'iblis',
  'mampus',
  'modar',
  'tolol',
  'goblok',
  'goblog',
  'bego',
  'dungu',
  'geblek',
  'idiot',
  'bloon',
  'oon',
  'tulul',
  'kehed',
  'belegug',
  'bedegong',
  'bacot',
  'bacod',
  'congor',
  'cocot',
  'kntl',
  'ktl',
  'mmk',
  'bgst',
  'gblk',
  'tlol',
  'tll',
  'pntk',
  'jnck',
  'ngntd',
  'sia',
  'siah',
  'lutung',
  'munding',
  'bangor',
  'bedul',
  'sarap',
]);

const MODERATE_PHRASES: string[] = [
  'tai kucing',
  'belegug siah',
  'belegug sia',
  'anjing sia',
  'goblog sia',
  'kehed sia',
  'gelo siah',
  'edan siah',
  'sia mah',
  'cicing sia',
  'tong loba omong',
  'heunteu puguh',
  'teuing ah sia',
  'dasar bodoh',
  'bodoh lu',
  'bodoh lo',
  'lu bodoh',
  'lo bodoh',
  'bodo amat lu',
  'maneh bodoh',
  'maneh tolol',
  'maneh goblog',
];

// Kata RINGAN: boleh tampil jika bercanda antarteman, tapi diblokir bila menyerang pemain lain
const MILD_WORDS = new Set<string>([
  'sampah',
  'beban',
  'noob',
  'nub',
  'cupu',
  'lemah',
  'mokondo',
  'kocak',
  'gelo',
  'edan',
  'gila',
  'sinting',
  'stres',
  'kampungan',
  'norak',
  'bocah',
]);

const MILD_ATTACK_PHRASES: string[] = [
  'bacot doang',
  'tolol tolol an',
  'report aja',
  'bocil epep',
  'lu bot',
  'lo bot',
  'dasar bot',
  'dasar kids',
];

const COMPACT_SEVERE_ROOTS = [
  'fuck',
  'ngentot',
  'ngentod',
  'kontol',
  'konthol',
  'memek',
  'pepek',
  'pukimak',
  'pantek',
  'jancok',
  'jancuk',
  'dancok',
  'jembut',
  'lonte',
  'pelacur',
  'jablay',
  'bangsat',
  'bajingan',
  'keparat',
  'colmek',
  'bunuhdiri',
  'killyourself',
];

const COMPACT_MODERATE_ROOTS = [
  'anjing',
  'anjyng',
  'anjeng',
  'goblok',
  'goblog',
  'tolol',
  'belegug',
  'kampret',
  'bacot',
];

const LINK_SHORTENERS_AND_PLATFORMS = [
  'bit.ly',
  'tinyurl.com',
  'tinyurl',
  'cutt.ly',
  's.id',
  'shorturl',
  'rebrand.ly',
  't.co',
  'goo.gl',
  'ow.ly',
  'is.gd',
  'linktr.ee',
  'tiny.cc',
  'discord.gg',
  'discord.com/invite',
  't.me/',
  'telegram.me',
  'wa.me',
  'chat.whatsapp.com',
  'instagram.com',
  'tiktok.com',
  'youtube.com',
  'youtu.be',
  'facebook.com',
  'fb.me',
  'twitch.tv',
  'trakteer.id',
  'saweria.co',
  'trakteer',
  'saweria',
];

const LINK_INVITE_PHRASES = [
  'cek link di bio',
  'klik link',
  'join grup wa',
  'masuk grup wa',
  'add wa gue',
  'add wa gw',
  'add wa aku',
  'dm gue di ig',
  'dm gw di ig',
  'chat di telegram',
  'beli gold murah di',
  'jual akun di',
  'top up murah di',
  'gratis diamond klik',
  'gratis gold klik',
];

const PHISHING_PHRASES = [
  'login ulang',
  'verifikasi akun',
  'akun kamu diblokir klik',
  'akun anda diblokir',
  'hadiah gratis dari gm',
  'gm minta password',
  'kirim password',
  'kirim otp',
  'kirim kode verifikasi',
];

const TLD_LIST =
  'com|net|org|id|co\\.id|xyz|gg|me|io|ly|link|site|online|shop|store|top|club|info|biz|cc|tk|ml|ga|cf|app|dev|tv|to|co';

const STANDARD_URL_RE = new RegExp(
  `(?:https?:\\/\\/|ftp:\\/\\/|hxxps?:\\/\\/|www\\.|[a-z0-9-]{2,}\\.(?:${TLD_LIST})(?:\\/|$|\\s|[,;!?]))`,
  'i',
);

const SPACED_DISTINCT_TLDS =
  'com|net|org|co\\.id|xyz|gg|info|biz|site|online|shop|store|top|club|app|dev|link|ly|tk|ml|ga|cf';

const OBFUSCATED_DOMAIN_RE = new RegExp(
  `(?:\\b(?:w\\s+w\\s+w|h\\s+t\\s+t\\s+p\\s*s?)\\b|[a-z0-9-]{2,}\\s*(?:\\(\\s*(?:dot|\\.)\\s*\\)|\\[\\s*(?:dot|\\.)\\s*\\]|\\{\\s*(?:dot|\\.)\\s*\\}|d\\s*o\\s*t|d0t|titik)\\s*(?:${TLD_LIST}|c0m|c\\s+o\\s+m|co\\s+titik\\s+id)\\b|[a-z0-9-]{2,}\\s*[.,;]\\s*(?:${SPACED_DISTINCT_TLDS}|c0m|c\\s+o\\s+m)\\b|\\b(?:dotcom|dot\\s*com|d0t\\s*c0m|titik\\s*com|titik\\s*co\\s*titik\\s*id)\\b)`,
  'i',
);

const IPV4_RE = /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?::\d{2,5})?\b/;
const PHONE_RE = /(?:\+62|62|08)(?:[\s.\-]?\d){7,13}/;
const EMAIL_RE = /[a-z0-9._%+-]+\s*(?:@|\(at\)|\[at\])\s*[a-z0-9.-]+\s*(?:\.|dot)\s*[a-z]{2,}/i;

function stripInvisibleAndNormalizeUnicode(text: string): string {
  // Ubah karakter fullwidth ASCII (U+FF01..U+FF5E) ke ASCII biasa, buang aksen/combining & zero-width
  let out = '';
  const cleaned = text.replace(/[\u200B-\u200D\uFEFF]/g, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  for (let i = 0; i < cleaned.length; i += 1) {
    const code = cleaned.charCodeAt(i);
    if (code >= 0xff01 && code <= 0xff5e) {
      out += String.fromCharCode(code - 0xfee0);
    } else {
      out += cleaned[i];
    }
  }
  return out;
}

function applyLeet(token: string): string {
  let out = '';
  for (let i = 0; i < token.length; i += 1) {
    const ch = token[i];
    out += LEET_MAP[ch] ?? ch;
  }
  return out;
}

function collapseToDouble(word: string): string {
  return word.replace(/(.)\1{2,}/g, '$1$1');
}

function collapseToSingle(word: string): string {
  return word.replace(/(.)\1+/g, '$1');
}

const SEVERE_SET = new Set<string>([...SEVERE_SEXUAL_WORDS, ...SEVERE_ABUSE_WORDS]);
const SEVERE_SINGLE_SET = new Set<string>(Array.from(SEVERE_SET).map(collapseToSingle));
const MODERATE_SINGLE_SET = new Set<string>(Array.from(MODERATE_WORDS).map(collapseToSingle));

function normalizeSentence(raw: string): string {
  const unicodeClean = stripInvisibleAndNormalizeUnicode(raw).toLowerCase();
  // Normalisasi angka/simbol hanya bila menempel dengan huruf agar angka murni seperti "100" tidak berubah
  const tokens = unicodeClean.split(/\s+/).filter(Boolean);
  const normalizedTokens = tokens.map((tok) => {
    const hasLetter = /[a-z@$!]/.test(tok);
    const cleaned = hasLetter ? applyLeet(tok) : tok;
    return cleaned.replace(/[^a-z0-9]/g, ' ');
  });
  return normalizedTokens.join(' ').replace(/\s+/g, ' ').trim();
}

function classifySingleWord(rawWord: string): 'severe_sexual' | 'severe_abuse' | 'moderate' | 'mild' | null {
  if (!rawWord) return null;
  const hasLetterOrMask = /[a-z@$!]/.test(rawWord);
  if (!hasLetterOrMask) return null;

  const leet = applyLeet(rawWord.toLowerCase()).replace(/[^a-z]/g, '');
  if (!leet || SAFE_WORD_WHITELIST.has(leet)) return null;

  const c2 = collapseToDouble(leet);
  const c1 = collapseToSingle(leet);
  if (SAFE_WORD_WHITELIST.has(c2) || SAFE_WORD_WHITELIST.has(c1)) return null;

  if (SEVERE_SEXUAL_WORDS.has(leet) || SEVERE_SEXUAL_WORDS.has(c2)) return 'severe_sexual';
  if (SEVERE_ABUSE_WORDS.has(leet) || SEVERE_ABUSE_WORDS.has(c2)) return 'severe_abuse';

  if (
    SEVERE_SINGLE_SET.has(c1) &&
    leet.length >= 4 &&
    !SAFE_WORD_WHITELIST.has(leet)
  ) {
    // Pastikan singkatan single-letter tidak memicu kata pendek tak bersalah
    if (Array.from(SEVERE_SEXUAL_WORDS).some((w) => collapseToSingle(w) === c1)) return 'severe_sexual';
    return 'severe_abuse';
  }

  if (MODERATE_WORDS.has(leet) || MODERATE_WORDS.has(c2) || (leet.length >= 3 && MODERATE_SINGLE_SET.has(c1))) {
    return 'moderate';
  }

  // Cek akar kata kasar yang ditempel dalam satu token panjang (mis. "goblogbanget", "ngentotlu")
  for (const root of COMPACT_SEVERE_ROOTS) {
    if (leet.includes(root) || c2.includes(root)) {
      if (root === 'ngentot' || root === 'ngentod' || root === 'kontol' || root === 'konthol' || root === 'memek' || root === 'pepek' || root === 'pukimak' || root === 'pantek' || root === 'jembut' || root === 'lonte' || root === 'pelacur' || root === 'jablay' || root === 'colmek' || root === 'fuck') {
        return 'severe_sexual';
      }
      return 'severe_abuse';
    }
  }
  for (const root of COMPACT_MODERATE_ROOTS) {
    if (leet.includes(root) || c2.includes(root)) {
      return 'moderate';
    }
  }

  if (MILD_WORDS.has(leet) || MILD_WORDS.has(c2)) return 'mild';
  return null;
}

function isNeutralAnimalOrEducationContext(normalized: string, word: string): boolean {
  if (word !== 'monyet' && word !== 'babi') return false;
  return /\b(hewan|hutan|berburu|belajar|pelajaran|ilmu|gambar|lihat|makan|ekor|celeng|liar|gunung)\b/.test(normalized);
}

function isPositiveOrNeutralSlangContext(normalized: string, word: string): boolean {
  if (word === 'kocak') {
    return !/\b(goblok|tolol|bego|anjing|bangsat|sampah|beban|cupu|noob|bocah)\b/.test(normalized);
  }
  if (word === 'gila' || word === 'edan' || word === 'gelo') {
    return /\b(keren|bagus|mantap|indah|hebat|seru|asik|epic|cantik|pemandangan)\b/.test(normalized);
  }
  return false;
}

function isPlayfulLaughContext(normalized: string): boolean {
  return /\b(wkwk+|haha+|hehe+|hihi+|awok+|lol|xixi+|bro|cuy|sob|gue|aku|saya)\b/.test(normalized);
}

function isHostileTargetContext(normalized: string): boolean {
  return /\b(lu|lo|elu|elo|kau|kamu|kalian|dasar|mati|report|beban|sampah|bocil|sia|siah|maneh)\b/.test(normalized);
}

function detectLinkPhishingOrContact(rawClean: string): ModerationCategory[] {
  const categories = new Set<ModerationCategory>();
  const unicodeClean = stripInvisibleAndNormalizeUnicode(rawClean);
  const lower = unicodeClean.toLowerCase();
  const leetLower = applyLeet(lower);

  if (PHISHING_PHRASES.some((p) => leetLower.includes(p))) {
    categories.add('phishing');
  }

  if (
    STANDARD_URL_RE.test(unicodeClean) ||
    OBFUSCATED_DOMAIN_RE.test(unicodeClean) ||
    OBFUSCATED_DOMAIN_RE.test(leetLower) ||
    IPV4_RE.test(unicodeClean) ||
    LINK_SHORTENERS_AND_PLATFORMS.some((d) => lower.includes(d) || leetLower.includes(d)) ||
    LINK_INVITE_PHRASES.some((p) => leetLower.includes(p)) ||
    (/\b(garis miring|slash)\b/.test(lower) && /\b(dot|titik|com|id|http|www|gg|ly)\b/.test(leetLower))
  ) {
    categories.add('link');
  }

  if (EMAIL_RE.test(unicodeClean) || PHONE_RE.test(unicodeClean)) {
    categories.add('kontak_pribadi');
  }

  return Array.from(categories);
}

interface RawSpan {
  start: number;
  end: number;
  text: string;
}

function tokenizeSpans(text: string): RawSpan[] {
  const spans: RawSpan[] = [];
  const regex = /[^\s.,;:!?()[\]{}"'/<>\\|+_=~`]+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    spans.push({
      start: match.index,
      end: match.index + match[0].length,
      text: match[0],
    });
  }
  return spans;
}

function buildCensoredMessage(rawText: string, censorMaskRanges: Array<{ start: number; end: number }>): string {
  if (censorMaskRanges.length === 0) return rawText;
  const sorted = [...censorMaskRanges].sort((a, b) => a.start - b.start);
  const merged: Array<{ start: number; end: number }> = [];
  for (const r of sorted) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end + 1) {
      last.end = Math.max(last.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }
  let out = '';
  let cursor = 0;
  for (const r of merged) {
    out += rawText.slice(cursor, r.start) + '***';
    cursor = r.end;
  }
  out += rawText.slice(cursor);
  return out.replace(/\s+/g, ' ').trim();
}

export function moderateChatMessage(rawText: string): ChatModerationResult {
  const cleanInput = stripInvisibleAndNormalizeUnicode(String(rawText || ''))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);

  if (!cleanInput) {
    return {
      keputusan: 'BLOKIR',
      kategori: [],
      pesan_bersih: '',
      tingkat_pelanggaran: 0,
      alasan_singkat: 'Pesan chat tidak boleh kosong.',
      allowed: false,
      cleanText: '',
      reason: 'Pesan chat tidak boleh kosong.',
    };
  }

  const normalized = normalizeSentence(cleanInput);
  const categories = new Set<ModerationCategory>();
  const censorRanges: Array<{ start: number; end: number }> = [];

  // 1. Cek Link, Phishing & Kontak Pribadi (Aturan 4 -> langsung BLOKIR)
  const safetyIssues = detectLinkPhishingOrContact(cleanInput);
  for (const cat of safetyIssues) categories.add(cat);
  if (safetyIssues.length > 0) {
    const alasan = safetyIssues.includes('phishing')
      ? 'Pesan diblokir karena terindikasi penipuan akun atau phishing.'
      : safetyIssues.includes('kontak_pribadi')
        ? 'Demi keamanan pemain, nomor HP atau email pribadi tidak boleh dibagikan di chat umum.'
        : 'Pesan diblokir karena mengandung tautan web atau ajakan keluar dari game.';
    return {
      keputusan: 'BLOKIR',
      kategori: Array.from(categories),
      pesan_bersih: '',
      tingkat_pelanggaran: 3,
      alasan_singkat: alasan,
      allowed: false,
      cleanText: '',
      reason: alasan,
    };
  }

  // 2. Cek Frasa Pelanggaran Berat (Keluarga, Ancaman, SARA)
  for (const item of SEVERE_PHRASES) {
    if (normalized.includes(item.phrase)) {
      categories.add(item.category);
      if (item.category === 'ancaman') {
        return {
          keputusan: 'BLOKIR',
          kategori: Array.from(categories),
          pesan_bersih: '',
          tingkat_pelanggaran: 3,
          alasan_singkat: 'Pesan diblokir karena mengandung ancaman, perundungan berat, atau ujaran berbahaya.',
          allowed: false,
          cleanText: '',
          reason: 'Pesan diblokir karena mengandung ancaman, perundungan berat, atau ujaran berbahaya.',
        };
      }
      if (item.category === 'sara') {
        return {
          keputusan: 'BLOKIR',
          kategori: Array.from(categories),
          pesan_bersih: '',
          tingkat_pelanggaran: 3,
          alasan_singkat: 'Pesan diblokir karena mengandung penghinaan atau diskriminasi SARA.',
          allowed: false,
          cleanText: '',
          reason: 'Pesan diblokir karena mengandung penghinaan atau diskriminasi SARA.',
        };
      }
    }
  }

  if (categories.has('umpatan_berat')) {
    const reason = 'Pesan diblokir karena mengandung umpatan berat atau penghinaan kepada keluarga.';
    return {
      keputusan: 'BLOKIR',
      kategori: Array.from(categories),
      pesan_bersih: '',
      tingkat_pelanggaran: 3,
      alasan_singkat: reason,
      allowed: false,
      cleanText: '',
      reason,
    };
  }

  // 3. Cek Token Individual & Kata Terpecah/Tersamar (a.n.j.i.n.g, an jing, kon tol, emoji anjing)
  const spans = tokenizeSpans(cleanInput);
  let hasSevere = false;
  let hasModerate = false;
  let hasHostileMild = false;
  let hasPlayfulMild = false;

  const isHostile = isHostileTargetContext(normalized);
  const isPlayful = isPlayfulLaughContext(normalized);

  // Emoji 🐕 / 🐶 bila jelas dipakai mengumpat ke pemain lain
  if (/[\u{1F415}\u{1F436}]/u.test(cleanInput) && isHostile) {
    hasModerate = true;
    categories.add('umpatan_sedang');
  }

  for (let i = 0; i < spans.length; i += 1) {
    const span = spans[i];
    const leetClean = applyLeet(span.text.toLowerCase()).replace(/[^a-z]/g, '');
    const cls = classifySingleWord(span.text);

    if (cls === 'severe_sexual') {
      hasSevere = true;
      categories.add('umpatan_berat');
      categories.add('seksual');
    } else if (cls === 'severe_abuse') {
      hasSevere = true;
      categories.add('umpatan_berat');
    } else if (cls === 'moderate') {
      if (isNeutralAnimalOrEducationContext(normalized, leetClean) && !isHostile) {
        continue;
      }
      hasModerate = true;
      categories.add('umpatan_sedang');
      censorRanges.push({ start: span.start, end: span.end });
    } else if (cls === 'mild') {
      if (isPositiveOrNeutralSlangContext(normalized, leetClean)) {
        continue;
      }
      if (isHostile && !isPlayful) {
        hasHostileMild = true;
        categories.add('umpatan_ringan');
      } else {
        hasPlayfulMild = true;
        categories.add('umpatan_ringan');
      }
    }
  }

  // Deteksi kata tersamar dengan spasi/titik/simbol per 1-2 huruf: "a n j i n g", "k.o.n.t.o.l"
  let shortRun = '';
  let runStartSpanIdx = -1;
  const spanIndicesFromShort = spans.map((s) => s);
  for (let i = 0; i <= spanIndicesFromShort.length; i += 1) {
    const sp = spanIndicesFromShort[i];
    const tokenAlpha = sp ? applyLeet(sp.text.toLowerCase()).replace(/[^a-z]/g, '') : '';
    if (sp && tokenAlpha.length > 0 && tokenAlpha.length <= 2) {
      if (runStartSpanIdx === -1) runStartSpanIdx = i;
      shortRun += tokenAlpha;
    } else {
      if (shortRun.length >= 3) {
        const s2 = collapseToDouble(shortRun);
        const s1 = collapseToSingle(shortRun);
        if (
          COMPACT_SEVERE_ROOTS.some((r) => shortRun.includes(r) || s2.includes(r) || s1.includes(collapseToSingle(r))) ||
          SEVERE_SET.has(shortRun) ||
          SEVERE_SET.has(s2)
        ) {
          hasSevere = true;
          categories.add('umpatan_berat');
        } else if (
          COMPACT_MODERATE_ROOTS.some((r) => shortRun.includes(r) || s2.includes(r) || s1.includes(collapseToSingle(r))) ||
          MODERATE_WORDS.has(shortRun) ||
          MODERATE_WORDS.has(s2)
        ) {
          hasModerate = true;
          categories.add('umpatan_sedang');
          const firstSp = spanIndicesFromShort[runStartSpanIdx];
          const lastSp = spanIndicesFromShort[i - 1];
          if (firstSp && lastSp) {
            censorRanges.push({ start: firstSp.start, end: lastSp.end });
          }
        }
      }
      shortRun = '';
      runStartSpanIdx = -1;
    }
  }

  // Deteksi pecah 2-kata seperti "an jing", "kon tol", "bang sat"
  for (let i = 0; i < spans.length - 1; i += 1) {
    const wA = applyLeet(spans[i].text.toLowerCase()).replace(/[^a-z]/g, '');
    const wB = applyLeet(spans[i + 1].text.toLowerCase()).replace(/[^a-z]/g, '');
    if (!wA || !wB || wA.length > 5 || wB.length > 5) continue;
    // Jangan gabung jika keduanya sudah kata aman lengkap yang wajar berdiri sendiri
    if (SAFE_WORD_WHITELIST.has(wA) && SAFE_WORD_WHITELIST.has(wB)) continue;
    const combined = `${wA}${wB}`;
    if (SEVERE_SET.has(combined) || COMPACT_SEVERE_ROOTS.includes(combined)) {
      hasSevere = true;
      categories.add('umpatan_berat');
      if (SEVERE_SEXUAL_WORDS.has(combined)) categories.add('seksual');
    } else if (MODERATE_WORDS.has(combined) || COMPACT_MODERATE_ROOTS.includes(combined)) {
      hasModerate = true;
      categories.add('umpatan_sedang');
      censorRanges.push({ start: spans[i].start, end: spans[i + 1].end });
    }
  }

  // Cek frasa sedang (Sunda kasar / ejekan sedang) & frasa ringan menyerang
  for (const phrase of MODERATE_PHRASES) {
    const re = new RegExp(`\\b${phrase.replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (re.test(normalized)) {
      hasModerate = true;
      categories.add('umpatan_sedang');
      const rawMatch = cleanInput.match(re);
      if (rawMatch && typeof rawMatch.index === 'number') {
        censorRanges.push({ start: rawMatch.index, end: rawMatch.index + rawMatch[0].length });
      }
    }
  }

  if (MILD_ATTACK_PHRASES.some((p) => normalized.includes(p)) && !isPlayful) {
    hasHostileMild = true;
    categories.add('umpatan_ringan');
  }

  // Keputusan Akhir
  if (hasSevere) {
    const isSexual = categories.has('seksual');
    const reason = isSexual
      ? 'Pesan diblokir karena mengandung kata vulgar atau konten tidak pantas bagi pemain segala usia.'
      : 'Pesan diblokir karena mengandung umpatan berat yang melanggar adab dan etika bermain.';
    return {
      keputusan: 'BLOKIR',
      kategori: Array.from(categories),
      pesan_bersih: '',
      tingkat_pelanggaran: 3,
      alasan_singkat: reason,
      allowed: false,
      cleanText: '',
      reason,
    };
  }

  if (hasHostileMild && !hasModerate) {
    const reason = 'Pesan diblokir karena bernada menyerang atau merendahkan pemain lain.';
    return {
      keputusan: 'BLOKIR',
      kategori: Array.from(categories),
      pesan_bersih: '',
      tingkat_pelanggaran: 2,
      alasan_singkat: reason,
      allowed: false,
      cleanText: '',
      reason,
    };
  }

  if (hasModerate) {
    const censored = buildCensoredMessage(cleanInput, censorRanges);
    const finalCensored = censored === cleanInput ? '***' : censored;
    const reason = 'Sebagian kata kasar pada pesan disensor otomatis menjadi *** demi menjaga kenyamanan bersama.';
    return {
      keputusan: 'SENSOR',
      kategori: Array.from(categories),
      pesan_bersih: finalCensored,
      tingkat_pelanggaran: isPlayful ? 1 : 2,
      alasan_singkat: reason,
      allowed: true,
      cleanText: finalCensored,
      reason,
    };
  }

  if (hasPlayfulMild) {
    return {
      keputusan: 'AMAN',
      kategori: Array.from(categories),
      pesan_bersih: cleanInput,
      tingkat_pelanggaran: 1,
      alasan_singkat: 'Pesan bernada candaan ringan, tetap jaga kesopanan saat berbicara dengan sesama pemain.',
      allowed: true,
      cleanText: cleanInput,
    };
  }

  return {
    keputusan: 'AMAN',
    kategori: [],
    pesan_bersih: cleanInput,
    tingkat_pelanggaran: 0,
    alasan_singkat: 'Pesan aman, sopan, dan sesuai etika komunitas.',
    allowed: true,
    cleanText: cleanInput,
  };
}

export function sanitizeDisplayChatText(rawText: string): string {
  const mod = moderateChatMessage(rawText);
  if (mod.keputusan === 'BLOKIR') {
    return '[Pesan disaring demi menjaga adab, keamanan & kenyamanan anak]';
  }
  return mod.pesan_bersih;
}
