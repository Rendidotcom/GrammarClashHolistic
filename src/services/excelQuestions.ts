import * as XLSX from 'xlsx';

export interface ParsedExcelQuestion {
  deck: string;
  topic: string;
  prompt: string;
  options: [string, string, string, string];
  correct: number;
  rationale: string;
}

export interface ExcelParseResult {
  valid: ParsedExcelQuestion[];
  skipped: Array<{ row: number; reason: string }>;
}

function normalizeHeader(key: string): string {
  return key.trim().toLowerCase().replace(/[\s\-]+/g, '_');
}

function pickField(row: Record<string, unknown>, candidates: string[]): string {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    for (const [rawKey, val] of entries) {
      if (normalizeHeader(rawKey) === cand && val !== undefined && val !== null) {
        const s = String(val).trim();
        if (s.length > 0) return s;
      }
    }
  }
  return '';
}

function parseCorrectIndex(raw: string): number | null {
  const clean = raw.trim().toUpperCase();
  if (!clean) return null;
  if (clean === 'A' || clean === '0' || clean === 'PILIHAN A' || clean === 'OPSI A') return 0;
  if (clean === 'B' || clean === '1' || clean === 'PILIHAN B' || clean === 'OPSI B') return 1;
  if (clean === 'C' || clean === '2' || clean === 'PILIHAN C' || clean === 'OPSI C') return 2;
  if (clean === 'D' || clean === '3' || clean === 'PILIHAN D' || clean === 'OPSI D') return 3;
  // Support 1-based numbering when explicitly 4 (since 1-3 overlap with 0-based, check context: if user wrote 4 -> 3)
  if (clean === '4') return 3;
  return null;
}

function normalizeDeck(raw: string): string {
  const clean = raw.trim().toLowerCase();
  if (!clean) return 'custom';
  if (['food', 'tech', 'world', 'reading', 'custom'].includes(clean)) return clean;
  if (clean.includes('food') || clean.includes('unit 2')) return 'food';
  if (clean.includes('tech') || clean.includes('unit 3')) return 'tech';
  if (clean.includes('world') || clean.includes('unit 4')) return 'world';
  if (clean.includes('read') || clean.includes('hots')) return 'reading';
  return 'custom';
}

export async function parseQuestionsFromExcel(file: File): Promise<ExcelParseResult> {
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Ukuran file melebihi batas 5 MB.');
  }
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    return { valid: [], skipped: [{ row: 1, reason: 'File Excel kosong (tidak ada sheet).' }] };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const valid: ParsedExcelQuestion[] = [];
  const skipped: Array<{ row: number; reason: string }> = [];

  rows.forEach((row, index) => {
    const excelRow = index + 2;
    const prompt = pickField(row, ['prompt', 'pertanyaan', 'soal', 'question']);
    const optA = pickField(row, ['option_a', 'opsi_a', 'pilihan_a', 'a']);
    const optB = pickField(row, ['option_b', 'opsi_b', 'pilihan_b', 'b']);
    const optC = pickField(row, ['option_c', 'opsi_c', 'pilihan_c', 'c']);
    const optD = pickField(row, ['option_d', 'opsi_d', 'pilihan_d', 'd']);
    const correctRaw = pickField(row, ['correct', 'correct_index', 'kunci', 'jawaban', 'kunci_jawaban']);
    const topic = pickField(row, ['topic', 'topik', 'materi']) || 'ENGLISH GRADE SEVEN';
    const deckRaw = pickField(row, ['deck', 'kategori', 'unit']);
    const rationale =
      pickField(row, ['rationale', 'pembahasan', 'penjelasan']) ||
      'Jawaban sesuai kaidah tata bahasa yang benar.';

    if (!prompt) {
      skipped.push({ row: excelRow, reason: 'Kolom Prompt/Pertanyaan kosong' });
      return;
    }
    if (!optA || !optB || !optC || !optD) {
      skipped.push({ row: excelRow, reason: 'Salah satu opsi A/B/C/D kosong' });
      return;
    }

    const correctIdx = parseCorrectIndex(correctRaw);
    if (correctIdx === null) {
      skipped.push({
        row: excelRow,
        reason: `Kolom Correct/Kunci tidak valid ("${correctRaw || 'kosong'}"). Gunakan A/B/C/D atau 0/1/2/3.`,
      });
      return;
    }

    valid.push({
      deck: normalizeDeck(deckRaw),
      topic,
      prompt,
      options: [optA, optB, optC, optD],
      correct: correctIdx,
      rationale,
    });
  });

  return { valid, skipped };
}

export function downloadExcelTemplate(): void {
  const sampleRows = [
    {
      Deck: 'custom',
      Topic: 'Simple Present • Daily Routine',
      Prompt: 'Raka usually ___ to school by bicycle every morning.',
      Option_A: 'go',
      Option_B: 'goes',
      Option_C: 'going',
      Option_D: 'went',
      Correct: 'B',
      Rationale: 'Subjek tunggal "Raka" pada Simple Present menggunakan kata kerja berakhiran -es ("goes").',
    },
    {
      Deck: 'food',
      Topic: 'Quantifiers • Countable',
      Prompt: 'There are ___ fresh apples in the kitchen basket.',
      Option_A: 'a little',
      Option_B: 'much',
      Option_C: 'a few',
      Option_D: 'any',
      Correct: 'C',
      Rationale: '"Apples" adalah countable noun jamak sehingga berpasangan dengan "a few".',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows);
  worksheet['!cols'] = [
    { wch: 12 },
    { wch: 28 },
    { wch: 52 },
    { wch: 22 },
    { wch: 22 },
    { wch: 22 },
    { wch: 22 },
    { wch: 10 },
    { wch: 48 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Bank_Soal');
  XLSX.writeFile(workbook, 'Template_Bank_Soal_EnglishGradeSeven.xlsx');
}
