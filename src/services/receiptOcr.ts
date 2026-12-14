export type ReceiptOcrErrorCode =
  | 'MISSING_API_KEY'
  | 'INVALID_IMAGE'
  | 'SERVERS_BUSY'
  | 'API_ERROR'
  | 'UNREADABLE_RECEIPT';

export class ReceiptOcrError extends Error {
  code: ReceiptOcrErrorCode;
  status?: number;

  constructor(code: ReceiptOcrErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'ReceiptOcrError';
    this.code = code;
    this.status = status;
  }
}

export interface ReceiptOcrResult {
  amount: number;
  merchant: string;
  category: string;
  date: string;
  notes: string;
}

const VALID_CATEGORIES = [
  'Food & Dining',
  'Coffee',
  'Transport',
  'Groceries',
  'Shopping',
  'Entertainment',
  'Utilities',
  'Healthcare',
  'Subscriptions',
  'Rent',
  'Education',
  'Other',
] as const;

export function getCategoryEmoji(category: string): string {
  const normalized = category.toLowerCase();
  if (normalized.includes('coffee')) return '☕';
  if (normalized.includes('food')) return '🍔';
  if (normalized.includes('transport')) return '🚗';
  if (normalized.includes('grocer')) return '🛒';
  if (normalized.includes('shop')) return '🛍️';
  if (normalized.includes('entertain')) return '🎬';
  if (normalized.includes('utilit')) return '💡';
  if (normalized.includes('health')) return '💊';
  if (normalized.includes('subscrip')) return '📱';
  if (normalized.includes('rent')) return '🏠';
  if (normalized.includes('educat')) return '📚';
  return '🧾';
}

export function normalizeReceiptCategory(rawCategory?: string): string {
  const lower = String(rawCategory || '').trim().toLowerCase();
  if (!lower) return 'Other';

  if (lower.includes('coffee') || lower.includes('cafe') || lower.includes('kopi') || lower.includes('tea')) {
    return 'Coffee';
  }
  if (
    lower.includes('food') ||
    lower.includes('drink') ||
    lower.includes('dining') ||
    lower.includes('restaurant') ||
    lower.includes('makan') ||
    lower.includes('beverage')
  ) {
    return 'Food & Dining';
  }
  if (
    lower.includes('transport') ||
    lower.includes('grab') ||
    lower.includes('lrt') ||
    lower.includes('mrt') ||
    lower.includes('petrol') ||
    lower.includes('fuel') ||
    lower.includes('parking') ||
    lower.includes('toll')
  ) {
    return 'Transport';
  }
  if (
    lower.includes('grocer') ||
    lower.includes('supermarket') ||
    lower.includes('mart') ||
    lower.includes('99 speedmart') ||
    lower.includes('jaya') ||
    lower.includes('mydin')
  ) {
    return 'Groceries';
  }
  if (
    lower.includes('health') ||
    lower.includes('pharmac') ||
    lower.includes('clinic') ||
    lower.includes('watsons') ||
    lower.includes('guardian') ||
    lower.includes('medical')
  ) {
    return 'Healthcare';
  }
  if (
    lower.includes('utilit') ||
    lower.includes('electric') ||
    lower.includes('water') ||
    lower.includes('internet') ||
    lower.includes('wifi') ||
    lower.includes('telco') ||
    lower.includes('mobile')
  ) {
    return 'Utilities';
  }
  if (lower.includes('subscrip') || lower.includes('stream')) {
    return 'Subscriptions';
  }
  if (lower.includes('rent') || lower.includes('hostel')) {
    return 'Rent';
  }
  if (
    lower.includes('entertain') ||
    lower.includes('cinema') ||
    lower.includes('movie') ||
    lower.includes('game') ||
    lower.includes('bowling') ||
    lower.includes('karaoke')
  ) {
    return 'Entertainment';
  }
  if (
    lower.includes('educat') ||
    lower.includes('book') ||
    lower.includes('stationery') ||
    lower.includes('tuition') ||
    lower.includes('university') ||
    lower.includes('printing')
  ) {
    return 'Education';
  }
  if (lower.includes('shop') || lower.includes('retail') || lower.includes('fashion')) {
    return 'Shopping';
  }

  const exact = VALID_CATEGORIES.find((cat) => cat.toLowerCase() === lower);
  return exact || 'Other';
}

function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function normalizeIsoDate(rawDate?: string): string {
  const trimmed = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    const candidate = new Date(y, m - 1, d);
    if (
      candidate.getFullYear() === y &&
      candidate.getMonth() === m - 1 &&
      candidate.getDate() === d
    ) {
      return trimmed;
    }
  }
  return getTodayIsoDate();
}

export function parseIsoDateToLocalDate(isoDate?: string): Date | null {
  const trimmed = String(isoDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map(Number);
  const current = new Date();
  const candidate = new Date(y, m - 1, d, current.getHours(), current.getMinutes());
  if (
    candidate.getFullYear() === y &&
    candidate.getMonth() === m - 1 &&
    candidate.getDate() === d
  ) {
    return candidate;
  }
  return null;
}

export interface CategoryOption {
  id: string;
  name: string;
  emoji: string;
}

export function mapReceiptToFormValues(
  receiptData: {
    amount?: number | string;
    title?: string;
    merchant?: string;
    category?: string;
    date?: string;
    notes?: string;
    receiptUri?: string | null;
  } | null | undefined,
  defaultCategories: CategoryOption[],
  moreCategories: CategoryOption[],
  fallbackNote: string
) {
  const parsedAmount = receiptData ? parseFloat(String(receiptData.amount ?? '')) : NaN;
  if (!receiptData || isNaN(parsedAmount) || parsedAmount <= 0) {
    return null;
  }

  const allCats = [...defaultCategories, ...moreCategories];
  const rawCategory = normalizeReceiptCategory(receiptData.category);
  const matchedCategory = allCats.find(
    (c) => c.name.toLowerCase() === rawCategory.toLowerCase()
  );

  return {
    amount: parsedAmount.toFixed(2),
    title: String(receiptData.title || receiptData.merchant || '').trim(),
    notes: String(receiptData.notes || '').trim() || fallbackNote,
    matchedCategory: matchedCategory || defaultCategories[0],
    showMore: matchedCategory
      ? moreCategories.some((c) => c.id === matchedCategory.id)
      : false,
    isCustomCategory: !matchedCategory && Boolean(rawCategory),
    customCategoryName: !matchedCategory && rawCategory ? rawCategory : '',
    dateObj: parseIsoDateToLocalDate(receiptData.date),
    receiptUri: receiptData.receiptUri || null,
  };
}

function extractJsonObject(text: string): Record<string, unknown> {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
    }
    throw new ReceiptOcrError('UNREADABLE_RECEIPT', 'Could not parse JSON from Gemini OCR response.');
  }
}

const GEMINI_PRIMARY_MODEL = 'gemini-3.8-flash';
const GEMINI_TIMEOUT_MS = 7000;
const OCRSPACE_ENDPOINT = 'https://api.ocr.space/parse/image';
const OCRSPACE_TIMEOUT_MS = 15000;

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs: number,
  providerLabel: string
): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const fetchPromise = fetch(url, {
    ...options,
    ...(controller ? { signal: controller.signal } : {}),
  });

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      controller?.abort();
      reject(
        new ReceiptOcrError(
          'API_ERROR',
          `${providerLabel} timed out after ${Math.round(timeoutMs / 1000)}s.`
        )
      );
    }, timeoutMs);
  });

  try {
    return await Promise.race([fetchPromise, timeoutPromise]);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

function parseGeminiResponsePayload(payload: Record<string, any> | null): ReceiptOcrResult {
  const parts = payload?.candidates?.[0]?.content?.parts;
  const rawText = Array.isArray(parts)
    ? parts
        .map((p: { text?: string }) => p?.text || '')
        .join('\n')
        .trim()
    : '';

  if (!rawText) {
    throw new ReceiptOcrError('UNREADABLE_RECEIPT', 'Gemini returned an empty response.');
  }

  const parsed = extractJsonObject(rawText);
  const rawAmount = parsed.amount;
  const numericAmount =
    typeof rawAmount === 'number'
      ? rawAmount
      : parseFloat(String(rawAmount ?? '').replace(/[^0-9.]/g, ''));

  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    throw new ReceiptOcrError(
      'UNREADABLE_RECEIPT',
      'Could not read a valid total amount from this receipt image.'
    );
  }

  const merchant = String(parsed.merchant || '').trim() || 'Receipt Expense';
  const category = normalizeReceiptCategory(
    typeof parsed.category === 'string' ? parsed.category : 'Other'
  );
  const date = normalizeIsoDate(
    typeof parsed.date === 'string' ? parsed.date : undefined
  );
  const notes = String(parsed.notes || '').trim();

  return {
    amount: Math.round(numericAmount * 100) / 100,
    merchant,
    category,
    date,
    notes,
  };
}

async function tryGeminiPrimary(cleanBase64: string): Promise<ReceiptOcrResult | null> {
  const apiKey = (process.env.EXPO_PUBLIC_GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    console.warn('[ReceiptOCR] Plan A skipped: EXPO_PUBLIC_GEMINI_API_KEY not set.');
    return null;
  }

  const todayIso = getTodayIsoDate();
  const prompt = [
    'You are an accurate Malaysian receipt OCR extractor for a student finance app called CashCompass.',
    'Analyze the provided receipt image and extract the transaction details.',
    'Return ONLY a valid JSON object (no markdown, no explanation, no code fences) with this exact schema:',
    '{ "amount": number, "merchant": string, "category": string, "date": "YYYY-MM-DD", "notes": string }',
    '',
    'Rules:',
    '- "amount": final grand total paid in MYR/RM as a positive number (e.g., 18.50). Never include "RM" or currency symbols.',
    '- "merchant": store, restaurant, or vendor name in clean title case (e.g., "Starbucks", "FamilyMart", "MR D.I.Y.", "Grab").',
    '- "category": MUST be strictly one of: "Food & Drinks", "Coffee", "Transport", "Groceries", "Shopping", "Entertainment", "Utilities", "Healthcare", "Education", "Other".',
    `- "date": receipt transaction date formatted strictly as YYYY-MM-DD. If unreadable or missing, use "${todayIso}".`,
    '- "notes": short 1-line summary of purchased items or payment details (max 80 chars).',
    '- If the image is not a receipt or the total amount cannot be read at all, return { "amount": 0, "merchant": "", "category": "Other", "date": "' + todayIso + '", "notes": "unreadable" }.',
  ].join('\n');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_PRIMARY_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const response = await fetchWithTimeout(
      endpoint,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType: 'image/jpeg',
                    data: cleanBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        }),
      },
      GEMINI_TIMEOUT_MS,
      `Gemini (${GEMINI_PRIMARY_MODEL})`
    );

    if (!response.ok) {
      console.warn(
        `[ReceiptOCR] Plan A (${GEMINI_PRIMARY_MODEL}) failed with HTTP ${response.status}; failing over to OCR.space.`
      );
      return null;
    }

    const payload = (await response.json()) as Record<string, any>;
    return parseGeminiResponsePayload(payload);
  } catch (err) {
    console.warn(
      '[ReceiptOCR] Plan A failed; failing over to OCR.space:',
      err instanceof Error ? err.message : err
    );
    return null;
  }
}

function extractPricesFromLine(line: string): number[] {
  const matches = line.match(/\b\d{1,6}(?:,\d{3})*\.\d{2}\b/g);
  if (!matches) return [];
  return matches
    .map((token) => parseFloat(token.replace(/,/g, '')))
    .filter((num) => Number.isFinite(num) && num > 0 && num < 100000);
}

function extractAmountFromOcrText(lines: string[], fullText: string): number {
  const highPriorityPattern = /\b(grand\s*total|net\s*total|total\s*sales|amount\s*due|total\s*payable|total\s*incl|jumlah\s*besar|jumlah)\b/i;
  const standardTotalPattern = /\btotal\b/i;
  const nonTotalLinePattern = /\b(sub\s*-?\s*total|cash|change|tendered|balance|rounding|gst|sst|tax|service\s*charge)\b/i;

  const findPriceNearLine = (lineIndex: number): number | null => {
    const currentPrices = extractPricesFromLine(lines[lineIndex]);
    if (currentPrices.length > 0) {
      return currentPrices[currentPrices.length - 1];
    }
    if (lineIndex + 1 < lines.length) {
      const nextPrices = extractPricesFromLine(lines[lineIndex + 1]);
      if (nextPrices.length > 0) {
        return nextPrices[nextPrices.length - 1];
      }
    }
    return null;
  };

  for (let i = 0; i < lines.length; i++) {
    if (highPriorityPattern.test(lines[i])) {
      const val = findPriceNearLine(i);
      if (val !== null) return val;
    }
  }

  for (let i = 0; i < lines.length; i++) {
    if (standardTotalPattern.test(lines[i]) && !nonTotalLinePattern.test(lines[i])) {
      const val = findPriceNearLine(i);
      if (val !== null) return val;
    }
  }

  for (let i = 0; i < lines.length; i++) {
    if (/\bRM\b/i.test(lines[i]) && !nonTotalLinePattern.test(lines[i])) {
      const val = findPriceNearLine(i);
      if (val !== null) return val;
    }
  }

  const allPrices = extractPricesFromLine(fullText);
  if (allPrices.length > 0) {
    return Math.max(...allPrices);
  }

  return 0;
}

function extractMerchantFromOcrText(lines: string[]): string {
  const noiseLinePattern =
    /\b(tax\s*invoice|official\s*receipt|customer\s*copy|duplicate|receipt|invoice|gst|sst|tin|roc|ssm|reg\s*no|co\.\s*no|tel|fax|hp|date|time|cashier|counter|welcome|thank\s*you)\b/i;
  const dateOnlyPattern = /^\d{1,4}[-/]\d{1,2}[-/]\d{1,4}/;

  for (const rawLine of lines.slice(0, 10)) {
    const cleaned = rawLine.replace(/\s+/g, ' ').trim();
    if (cleaned.length < 3) continue;
    if (dateOnlyPattern.test(cleaned)) continue;
    if (noiseLinePattern.test(cleaned)) continue;

    const letterCount = (cleaned.match(/[A-Za-z]/g) || []).length;
    if (letterCount < 3) continue;
    if (/^\d[\d\s.,:/-]*$/.test(cleaned)) continue;

    return cleaned.slice(0, 48);
  }

  return 'Receipt Expense';
}

function formatIsoCandidate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return null;
  }
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function extractDateFromOcrText(text: string): string {
  const isoMatch = text.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    const formatted = formatIsoCandidate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3])
    );
    if (formatted) return formatted;
  }

  const dmyMatch = text.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2}|\d{2})\b/);
  if (dmyMatch) {
    const rawYear = Number(dmyMatch[3]);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    const formatted = formatIsoCandidate(year, Number(dmyMatch[2]), Number(dmyMatch[1]));
    if (formatted) return formatted;
  }

  return getTodayIsoDate();
}

function inferCategoryFromOcrText(text: string): string {
  const lower = text.toLowerCase();

  if (/(ayam|kopi|cafe|restaurant|restoran|makan|nasi|mee|tea|teh|bistro|bakery|starbucks|zus)/.test(lower)) {
    return normalizeReceiptCategory('Food & Drinks');
  }
  if (/(petronas|shell|petron|caltex|grab|tng|touch\s*'?\s*n\s*go|lrt|mrt|parking|toll)/.test(lower)) {
    return 'Transport';
  }
  if (/(mart|speedmart|mydin|lotus|jaya|econsave|supermarket|grocer|kk\s*super)/.test(lower)) {
    return 'Groceries';
  }
  if (/(uniqlo|shopee|watsons|guardian|mr\s*d\.?i\.?y|daiso|padini|cotton\s*on)/.test(lower)) {
    return 'Shopping';
  }
  if (/(tnb|unifi|maxis|celcom|digi|u\s*mobile|telekom|indah\s*water|syabas|air\s*selangor)/.test(lower)) {
    return 'Utilities';
  }

  return 'Other';
}

function extractNotesFromOcrText(lines: string[], merchant: string): string {
  const ignorePattern =
    /\b(total|subtotal|sub-total|cash|change|rounding|gst|sst|tax|visa|master|qr|duitnow|tng|ewallet|tel|fax|invoice|receipt|date|time|thank)\b/i;

  const itemSnippets: string[] = [];
  for (const line of lines) {
    if (line === merchant) continue;
    if (ignorePattern.test(line)) continue;
    const prices = extractPricesFromLine(line);
    if (prices.length === 0) continue;

    const labelOnly = line
      .replace(/\bRM\b/gi, '')
      .replace(/\b\d{1,6}(?:,\d{3})*\.\d{2}\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (labelOnly.length >= 3 && /[A-Za-z]/.test(labelOnly)) {
      itemSnippets.push(labelOnly);
      if (itemSnippets.length >= 2) break;
    }
  }

  if (itemSnippets.length > 0) {
    return itemSnippets.join(', ').slice(0, 80);
  }
  return 'Scanned via OCR backup';
}

async function scanWithOcrSpaceBackup(cleanBase64: string): Promise<ReceiptOcrResult> {
  const apiKey = (process.env.EXPO_PUBLIC_OCRSPACE_API_KEY || '').trim() || 'helloworld';
  const formParams: Record<string, string> = {
    apikey: apiKey,
    base64Image: `data:image/jpeg;base64,${cleanBase64}`,
    OCREngine: '2',
    scale: 'true',
  };

  const urlEncodedBody = Object.entries(formParams)
    .map(([key, val]) => `${encodeURIComponent(key)}=${encodeURIComponent(val)}`)
    .join('&');

  let response: Response;
  try {
    response = await fetchWithTimeout(
      OCRSPACE_ENDPOINT,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: urlEncodedBody,
      },
      OCRSPACE_TIMEOUT_MS,
      'OCR.space'
    );
  } catch (err) {
    if (err instanceof ReceiptOcrError) {
      throw err;
    }
    throw new ReceiptOcrError(
      'API_ERROR',
      err instanceof Error ? err.message : 'OCR.space backup request failed.'
    );
  }

  let data: Record<string, any> | null = null;
  try {
    data = (await response.json()) as Record<string, any>;
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new ReceiptOcrError(
      'API_ERROR',
      `OCR.space returned HTTP ${response.status}.`,
      response.status
    );
  }

  if (data?.IsErroredOnProcessing) {
    const errDetails = Array.isArray(data.ErrorMessage)
      ? data.ErrorMessage.join(' ')
      : String(data.ErrorMessage || data.ErrorDetails || 'OCR.space processing error.');
    throw new ReceiptOcrError('API_ERROR', errDetails);
  }

  const parsedText = String(data?.ParsedResults?.[0]?.ParsedText || '').trim();
  if (!parsedText) {
    throw new ReceiptOcrError(
      'UNREADABLE_RECEIPT',
      'OCR backup could not detect any text on this receipt.'
    );
  }

  const lines = parsedText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const amount = extractAmountFromOcrText(lines, parsedText);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ReceiptOcrError(
      'UNREADABLE_RECEIPT',
      'Could not read a valid total amount from this receipt image.'
    );
  }

  const merchant = extractMerchantFromOcrText(lines);
  const date = extractDateFromOcrText(parsedText);
  const category = inferCategoryFromOcrText(parsedText);
  const notes = extractNotesFromOcrText(lines, merchant);

  return {
    amount: Math.round(amount * 100) / 100,
    merchant,
    category,
    date,
    notes,
  };
}

export async function scanReceiptWithGemini(
  base64Image: string,
  _mimeType: string = 'image/jpeg'
): Promise<ReceiptOcrResult> {
  const rawBase64 = String(base64Image || '').trim();
  const base64MarkerIndex = rawBase64.startsWith('data:')
    ? rawBase64.indexOf('base64,')
    : -1;
  const cleanBase64 =
    base64MarkerIndex !== -1
      ? rawBase64.slice(base64MarkerIndex + 7).trim()
      : rawBase64;
  if (!cleanBase64) {
    throw new ReceiptOcrError('INVALID_IMAGE', 'No image data was provided for receipt scanning.');
  }

  // Plan A: Gemini Vision API (7s timeout)
  const geminiResult = await tryGeminiPrimary(cleanBase64);
  if (geminiResult) {
    return geminiResult;
  }

  // Plan B: Automatic OCR.space Free API backup
  return await scanWithOcrSpaceBackup(cleanBase64);
}
