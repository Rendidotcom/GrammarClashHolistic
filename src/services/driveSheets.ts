import { DriveSpreadsheetInfo, LoginLogRecord, QuestionItem } from '../types/game';

export const DEFAULT_DRIVE_FOLDER_ID = '1M3i6TLj7NKr0DXhkKBs9pJf5_Jg2Sb7z';
export const DEFAULT_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/1M3i6TLj7NKr0DXhkKBs9pJf5_Jg2Sb7z';
export const DEFAULT_SPREADSHEET_NAME = 'TechOnline_Database';
export const LOGIN_SHEET_TITLE = 'Login_Logs';
export const QUESTIONS_SHEET_TITLE = 'Bank_Soal';

const LOGIN_HEADERS = [
  'Timestamp',
  'Personal_ID',
  'Nama_Pemain',
  'Mode',
  'Akun_Google',
  'Aktivitas',
  'Skor_P1',
  'Skor_P2',
  'Akurasi',
  'Hasil',
];

const QUESTION_HEADERS = [
  'ID',
  'Deck',
  'Topic',
  'Prompt',
  'Option_A',
  'Option_B',
  'Option_C',
  'Option_D',
  'Correct_Index',
  'Rationale',
  'Created_By',
  'Created_At',
];

interface SheetProperty {
  sheetId: number;
  title: string;
}

interface SpreadsheetMetadataResponse {
  spreadsheetId: string;
  spreadsheetUrl?: string;
  properties?: { title?: string };
  sheets?: Array<{ properties?: SheetProperty }>;
}

async function googleFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });

  if (!res.ok) {
    let errDetail = `HTTP ${res.status}`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) {
        errDetail = errJson.error.message;
      }
    } catch {
      // ignore parse error
    }
    throw new Error(errDetail);
  }

  return res.json() as Promise<T>;
}

function sanitizeSheetCell(value: string | number): string | number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  const trimmed = String(value);
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}

export async function findSpreadsheetInFolder(
  accessToken: string,
  folderId: string = DEFAULT_DRIVE_FOLDER_ID
): Promise<{ id: string; name: string; webViewLink?: string } | null> {
  const safeFolder = folderId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeFolder) return null;
  const q = encodeURIComponent(
    `'${safeFolder}' in parents and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`
  );
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)&orderBy=modifiedTime desc&supportsAllDrives=true&includeItemsFromAllDrives=true`;
  const data = await googleFetch<{
    files?: Array<{ id: string; name: string; webViewLink?: string }>;
  }>(url, accessToken);

  const files = data.files || [];
  if (files.length === 0) return null;
  const preferred = files.find((f) => f.name === DEFAULT_SPREADSHEET_NAME);
  return preferred || files[0];
}

export async function inspectAndRepairSpreadsheet(
  accessToken: string,
  spreadsheetId: string
): Promise<DriveSpreadsheetInfo> {
  const meta = await googleFetch<SpreadsheetMetadataResponse>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties`,
    accessToken
  );

  const existingSheets = (meta.sheets || [])
    .map((s) => s.properties)
    .filter((p): p is SheetProperty => Boolean(p && typeof p.title === 'string'));

  let loginSheet = existingSheets.find((s) => s.title === LOGIN_SHEET_TITLE) || null;
  let questionsSheet = existingSheets.find((s) => s.title === QUESTIONS_SHEET_TITLE) || null;

  const requests: Array<Record<string, unknown>> = [];
  if (!loginSheet) {
    requests.push({ addSheet: { properties: { title: LOGIN_SHEET_TITLE } } });
  }
  if (!questionsSheet) {
    requests.push({ addSheet: { properties: { title: QUESTIONS_SHEET_TITLE } } });
  }

  if (requests.length > 0) {
    const batchRes = await googleFetch<{
      replies?: Array<{ addSheet?: { properties?: SheetProperty } }>;
    }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ requests }),
      }
    );

    for (const reply of batchRes.replies || []) {
      const props = reply.addSheet?.properties;
      if (props?.title === LOGIN_SHEET_TITLE) loginSheet = props;
      if (props?.title === QUESTIONS_SHEET_TITLE) questionsSheet = props;
    }
  }

  // Ensure header rows exist on both tabs
  await ensureHeaderRow(accessToken, spreadsheetId, LOGIN_SHEET_TITLE, LOGIN_HEADERS);
  await ensureHeaderRow(accessToken, spreadsheetId, QUESTIONS_SHEET_TITLE, QUESTION_HEADERS);

  return {
    id: meta.spreadsheetId,
    name: meta.properties?.title || DEFAULT_SPREADSHEET_NAME,
    url: meta.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${meta.spreadsheetId}`,
    loginSheetId: loginSheet?.sheetId ?? null,
    loginSheetTitle: loginSheet?.title || LOGIN_SHEET_TITLE,
    questionsSheetId: questionsSheet?.sheetId ?? null,
    questionsSheetTitle: questionsSheet?.title || QUESTIONS_SHEET_TITLE,
  };
}

async function ensureHeaderRow(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string,
  headers: string[]
): Promise<void> {
  const range = encodeURIComponent(`'${sheetTitle}'!A1:L1`);
  const existing = await googleFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${range}`,
    accessToken
  );

  const firstRow = existing.values?.[0] || [];
  if (firstRow.length === 0 || !firstRow[0]) {
    await googleFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        spreadsheetId
      )}/values/${range}?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({ values: [headers] }),
      }
    );
  }
}

export async function createDatabaseSpreadsheetInFolder(
  accessToken: string,
  folderId: string = DEFAULT_DRIVE_FOLDER_ID
): Promise<DriveSpreadsheetInfo> {
  const created = await googleFetch<{ id: string; name: string; webViewLink?: string }>(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink&supportsAllDrives=true',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        name: DEFAULT_SPREADSHEET_NAME,
        mimeType: 'application/vnd.google-apps.spreadsheet',
        parents: [folderId],
      }),
    }
  );

  return inspectAndRepairSpreadsheet(accessToken, created.id);
}

export async function appendLoginLogToSheet(
  accessToken: string,
  info: DriveSpreadsheetInfo,
  entry: {
    personalId: string;
    playerName: string;
    mode: string;
    googleAccount: string;
    eventType: string;
    p1Score?: number | string;
    p2Score?: number | string;
    accuracy?: string;
    result?: string;
  }
): Promise<void> {
  const range = encodeURIComponent(`'${info.loginSheetTitle}'!A:J`);
  const row = [
    new Date().toISOString(),
    sanitizeSheetCell(entry.personalId),
    sanitizeSheetCell(entry.playerName || '-'),
    sanitizeSheetCell(entry.mode),
    sanitizeSheetCell(entry.googleAccount || '-'),
    sanitizeSheetCell(entry.eventType),
    sanitizeSheetCell(entry.p1Score ?? '-'),
    sanitizeSheetCell(entry.p2Score ?? '-'),
    sanitizeSheetCell(entry.accuracy ?? '-'),
    sanitizeSheetCell(entry.result ?? '-'),
  ];

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      info.id
    )}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values: [row] }),
    }
  );
}

export async function fetchLoginLogsFromSheet(
  accessToken: string,
  info: DriveSpreadsheetInfo
): Promise<LoginLogRecord[]> {
  const range = encodeURIComponent(`'${info.loginSheetTitle}'!A2:J200`);
  const data = await googleFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      info.id
    )}/values/${range}`,
    accessToken
  );

  const rows = data.values || [];
  return rows
    .map((r, idx) => ({
      rowNumber: idx + 2,
      timestamp: r[0] || '',
      personalId: r[1] || '',
      playerName: r[2] || '',
      mode: r[3] || '',
      googleAccount: r[4] || '',
      eventType: r[5] || '',
      p1Score: r[6] || '-',
      p2Score: r[7] || '-',
      accuracy: r[8] || '-',
      result: r[9] || '-',
    }))
    .filter((item) => item.personalId || item.timestamp)
    .reverse();
}

export async function fetchQuestionsFromSheet(
  accessToken: string,
  info: DriveSpreadsheetInfo
): Promise<QuestionItem[]> {
  const range = encodeURIComponent(`'${info.questionsSheetTitle}'!A2:L500`);
  const data = await googleFetch<{ values?: string[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      info.id
    )}/values/${range}`,
    accessToken
  );

  const rows = data.values || [];
  const parsed: QuestionItem[] = [];

  rows.forEach((r, idx) => {
    const prompt = (r[3] || '').trim();
    const optA = (r[4] || '').trim();
    const optB = (r[5] || '').trim();
    const optC = (r[6] || '').trim();
    const optD = (r[7] || '').trim();
    const correctIdx = Number(r[8]);
    if (
      prompt &&
      optA &&
      optB &&
      optC &&
      optD &&
      Number.isInteger(correctIdx) &&
      correctIdx >= 0 &&
      correctIdx <= 3
    ) {
      parsed.push({
        id: (r[0] || `drv_${idx + 2}`).trim(),
        deck: (r[1] || 'custom').trim().toLowerCase(),
        topic: (r[2] || 'Soal Guru (Drive)').trim(),
        prompt,
        options: [optA, optB, optC, optD],
        correct: correctIdx,
        rationale: (r[9] || 'Jawaban sesuai kaidah tata bahasa.').trim(),
        createdBy: (r[10] || 'Guru').trim(),
        createdAt: (r[11] || '').trim(),
        rowNumber: idx + 2,
        source: 'drive',
      });
    }
  });

  return parsed;
}

export async function appendQuestionToSheet(
  accessToken: string,
  info: DriveSpreadsheetInfo,
  q: {
    deck: string;
    topic: string;
    prompt: string;
    options: [string, string, string, string];
    correct: number;
    rationale: string;
  },
  createdBy: string
): Promise<QuestionItem> {
  const id = `drv_${Date.now().toString(36)}`;
  const createdAt = new Date().toISOString();
  const range = encodeURIComponent(`'${info.questionsSheetTitle}'!A:L`);
  const row = [
    id,
    sanitizeSheetCell(q.deck),
    sanitizeSheetCell(q.topic),
    sanitizeSheetCell(q.prompt),
    sanitizeSheetCell(q.options[0]),
    sanitizeSheetCell(q.options[1]),
    sanitizeSheetCell(q.options[2]),
    sanitizeSheetCell(q.options[3]),
    String(q.correct),
    sanitizeSheetCell(q.rationale),
    sanitizeSheetCell(createdBy),
    createdAt,
  ];

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      info.id
    )}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values: [row] }),
    }
  );

  return {
    id,
    deck: q.deck,
    topic: q.topic,
    prompt: q.prompt,
    options: q.options,
    correct: q.correct,
    rationale: q.rationale,
    createdBy,
    createdAt,
    source: 'drive',
  };
}

export async function appendQuestionsBatchToSheet(
  accessToken: string,
  info: DriveSpreadsheetInfo,
  items: Array<{
    deck: string;
    topic: string;
    prompt: string;
    options: [string, string, string, string];
    correct: number;
    rationale: string;
  }>,
  createdBy: string
): Promise<number> {
  if (items.length === 0) return 0;
  const createdAt = new Date().toISOString();
  const baseStamp = Date.now().toString(36);
  const range = encodeURIComponent(`'${info.questionsSheetTitle}'!A:L`);
  const rows = items.map((q, idx) => [
    `xls_${baseStamp}_${idx + 1}`,
    sanitizeSheetCell(q.deck),
    sanitizeSheetCell(q.topic),
    sanitizeSheetCell(q.prompt),
    sanitizeSheetCell(q.options[0]),
    sanitizeSheetCell(q.options[1]),
    sanitizeSheetCell(q.options[2]),
    sanitizeSheetCell(q.options[3]),
    String(q.correct),
    sanitizeSheetCell(q.rationale),
    sanitizeSheetCell(createdBy),
    createdAt,
  ]);

  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      info.id
    )}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ values: rows }),
    }
  );

  return rows.length;
}

export async function deleteQuestionRowFromSheet(
  accessToken: string,
  info: DriveSpreadsheetInfo,
  rowNumber: number
): Promise<void> {
  if (info.questionsSheetId === null) {
    throw new Error('ID tab Bank_Soal tidak ditemukan.');
  }
  await googleFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      info.id
    )}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId: info.questionsSheetId,
                dimension: 'ROWS',
                startIndex: rowNumber - 1,
                endIndex: rowNumber,
              },
            },
          },
        ],
      }),
    }
  );
}
