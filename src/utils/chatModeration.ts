/**
 * Sistem moderasi obrolan ramah anak & anti-perundungan (adab dan budaya).
 * Memeriksa kata kasar, umpatan, istilah seksual, maupun ejekan/perundungan
 * dengan normalisasi leet-speak dan spasi tersembunyi tanpa memblokir kata Indonesia biasa.
 */

export interface ChatModerationResult {
  allowed: boolean;
  cleanText: string;
  reason?: string;
}

const PROFANITY_WHOLE_WORDS = [
  'fuck',
  'fucking',
  'fucker',
  'fucked',
  'motherfucker',
  'mf',
  'shit',
  'bullshit',
  'bitch',
  'bitches',
  'asshole',
  'bastard',
  'dick',
  'cock',
  'pussy',
  'whore',
  'slut',
  'cunt',
  'porn',
  'porno',
  'hentai',
  'bokep',
  'ngewe',
  'ewe',
  'ngentot',
  'entot',
  'ngentod',
  'kentot',
  'kanjut',
  'heunceut',
  'kontol',
  'kntl',
  'memek',
  'mmk',
  'pepek',
  'puki',
  'pukimak',
  'kimak',
  'pantek',
  'panteq',
  'jancok',
  'jancuk',
  'dancok',
  'cok',
  'cuk',
  'jembut',
  'itil',
  'toket',
  'tetek',
  'coli',
  'colmek',
  'ngaceng',
  'sange',
  'lonte',
  'perek',
  'pecun',
  'jablay',
  'pelacur',
  'anjing',
  'anjir',
  'anjrit',
  'anjg',
  'njir',
  'njing',
  'asu',
  'asuu',
  'bangsat',
  'bgst',
  'bajingan',
  'keparat',
  'kampret',
  'brengsek',
  'tai',
  'taik',
  'tae',
  'goblok',
  'gblk',
  'tolol',
  'tll',
  'bego',
  'idiot',
  'dungu',
  'bacot',
  'bacod',
  'bcot',
  'babi',
  'monyet',
  'kunyuk',
  'setan',
  'kys',
];

const BULLYING_PHRASES = [
  'mati aja',
  'mati aj',
  'mati lo',
  'mati lu',
  'mati kau',
  'bunuh diri',
  'kill yourself',
  'go die',
  'sampah masyarakat',
  'anak haram',
  'dasar bodoh',
  'dasar tolol',
  'dasar goblok',
  'dasar bego',
  'dasar cupu',
  'pecundang',
  'gak guna',
  'ga guna',
  'tidak berguna',
  'muka jelek',
  'bapak kau',
  'emak kau',
  'mak lo',
];

// Kata yang aman saat disambung tanpa spasi untuk mencegah sensor menyaru (mis. "f u c k", "ng3nt0t")
const COMPACT_SPACED_BAD_WORDS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'pussy',
  'porno',
  'bokep',
  'ngewe',
  'ewe',
  'ngentot',
  'ngentod',
  'kontol',
  'kanjut',
  'heunceut',
  'memek',
  'pepek',
  'pukimak',
  'pantek',
  'jancok',
  'jancuk',
  'jembut',
  'lonte',
  'pelacur',
  'bangsat',
  'bajingan',
  'goblok',
  'anjing',
  'bunuhdiri',
  'killyourself',
];

const LEET_MAP: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '6': 'g',
  '7': 't',
  '8': 'b',
  '@': 'a',
  '$': 's',
  '!': 'i',
};

function stripZeroWidth(text: string): string {
  return text.replace(/[\u200B-\u200D\uFEFF]/g, '');
}

function normalizeToken(raw: string): string {
  const lower = stripZeroWidth(raw).toLowerCase();
  let mapped = '';
  for (let i = 0; i < lower.length; i += 1) {
    const ch = lower[i];
    mapped += LEET_MAP[ch] ?? ch;
  }
  return mapped
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function collapseRepeatedChars(word: string): string {
  return word.replace(/(.)\1{2,}/g, '$1$1');
}

function collapseToSingleLetters(word: string): string {
  return word.replace(/(.)\1+/g, '$1');
}

const WHOLE_WORD_SET = new Set(PROFANITY_WHOLE_WORDS);
const WHOLE_WORD_SINGLE_SET = new Set(PROFANITY_WHOLE_WORDS.map(collapseToSingleLetters));

function detectUnsafeContent(rawText: string): 'profanity' | 'bullying' | null {
  const normalized = normalizeToken(rawText);
  if (!normalized) return null;

  for (const phrase of BULLYING_PHRASES) {
    if (normalized.includes(phrase)) {
      return 'bullying';
    }
  }

  const words = normalized.split(' ').filter(Boolean);
  for (const w of words) {
    const c2 = collapseRepeatedChars(w);
    const c1 = collapseToSingleLetters(w);
    if (WHOLE_WORD_SET.has(w) || WHOLE_WORD_SET.has(c2) || WHOLE_WORD_SINGLE_SET.has(c1)) {
      return 'profanity';
    }
    for (const root of COMPACT_SPACED_BAD_WORDS) {
      if (w.includes(root) || c2.includes(root)) {
        return 'profanity';
      }
    }
  }

  // Deteksi kata terpisah per huruf / tanda baca seperti "f u c k" atau "n.g.e.n.t.o.t"
  const rawTokens = stripZeroWidth(rawText)
    .toLowerCase()
    .split(/[^a-z0-9@$!]+/)
    .filter(Boolean);
  let shortRun = '';
  for (let i = 0; i <= rawTokens.length; i += 1) {
    const tok = rawTokens[i] || '';
    if (tok.length > 0 && tok.length <= 2) {
      let normTok = '';
      for (let j = 0; j < tok.length; j += 1) {
        normTok += LEET_MAP[tok[j]] ?? tok[j];
      }
      shortRun += normTok;
    } else {
      if (shortRun.length >= 3) {
        const s1 = collapseToSingleLetters(shortRun);
        if (COMPACT_SPACED_BAD_WORDS.some((bw) => shortRun.includes(bw) || s1.includes(collapseToSingleLetters(bw)))) {
          return 'profanity';
        }
      }
      shortRun = '';
    }
  }

  return null;
}

export function moderateChatMessage(rawText: string): ChatModerationResult {
  const cleanText = stripZeroWidth(String(rawText || ''))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);

  if (!cleanText) {
    return {
      allowed: false,
      cleanText: '',
      reason: 'Pesan masih kosong.',
    };
  }

  const issue = detectUnsafeContent(cleanText);
  if (issue === 'bullying') {
    return {
      allowed: false,
      cleanText,
      reason:
        'Pesan ditahan: Mari jaga adab, budaya saling menghormati, dan hindari ejekan atau perundungan agar dunia aman untuk semua usia.',
    };
  }
  if (issue === 'profanity') {
    return {
      allowed: false,
      cleanText,
      reason:
        'Pesan ditahan: Mohon gunakan bahasa yang sopan dan santun. Kata kasar tidak diperbolehkan demi menjaga lingkungan belajar anak-anak.',
    };
  }

  return { allowed: true, cleanText };
}

export function sanitizeDisplayChatText(rawText: string): string {
  const text = stripZeroWidth(String(rawText || '')).trim();
  if (!text) return '';
  const issue = detectUnsafeContent(text);
  if (issue) {
    return '[Pesan disaring demi menjaga adab & kenyamanan anak]';
  }
  return text;
}
