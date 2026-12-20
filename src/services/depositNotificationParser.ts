export interface DepositNotificationInput {
  id?: string;
  profileId?: string;
  packageName?: string;
  appName?: string;
  sender?: string;
  message?: string;
  timestamp?: string;
  depositDetected?: boolean;
  depositAmount?: number;
  depositDedupKey?: string;
}

export interface DepositNotificationResult {
  amount: number;
  explicitDepositKeyword: boolean;
  incomingSignal: boolean;
  hasTransferKeyword: boolean;
  normalizedText: string;
  dedupKey: string;
}

export function normalizeDepositText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function parseVietnameseNumber(token: string): number | undefined {
  const compact = token.replace(/\s/g, '');
  if (!compact) return undefined;
  // 1.234.567 / 1,234,567 are grouping; 5,5 / 5.5 are decimals.
  const grouped = /^\d{1,3}(?:[.,]\d{3})+$/.test(compact);
  const normalized = grouped ? compact.replace(/[.,]/g, '') : compact.replace(',', '.');
  const value = Number(normalized);
  return Number.isFinite(value) && value > 0 ? value : undefined;
}

export function extractDepositAmount(rawMessage: string): number | undefined {
  const safe = String(rawMessage || '').replace(
    /(?:số\s*tài\s*khoản|so\s*tai\s*khoan|\bstk\b|\btk\b|tài\s*khoản|tai\s*khoan|account(?:\s*no)?)\s*[:：#-]?\s*\d{5,24}/gi,
    ' '
  );
  const re = /(?<![\w])([+-]?)\s*(\d{1,3}(?:[.,\s]\d{3})+|\d+(?:[.,]\d+)?)\s*(vnd|vnđ|đồng|dong|triệu|trieu|tr|củ|cu|nghìn|nghin|ngàn|ngan|k)?(?![a-z0-9_])/giu;
  let bestAmount = 0;
  let bestScore = -1;
  for (const match of safe.matchAll(re)) {
    if (match[1] === '-') continue;
    const unit = normalizeDepositText(match[3] || '');
    const parsed = parseVietnameseNumber(match[2]);
    if (!parsed) continue;
    let amount = parsed;
    if (['trieu', 'tr', 'cu'].includes(unit)) amount *= 1_000_000;
    else if (['nghin', 'ngan', 'k'].includes(unit)) amount *= 1_000;
    else if (!unit && !/^\d{1,3}(?:[.,\s]\d{3})+$/.test(match[2].replace(/\s/g, '')) && amount < 10_000) continue;
    if (amount < 10_000 || amount > 1_000_000_000_000) continue;

    const prefix = normalizeDepositText(safe.slice(Math.max(0, (match.index || 0) - 44), match.index || 0));
    // Do not mistake the post-transaction balance or available balance for the transfer amount.
    if (/(so du|balance|so du kha dung|so du moi|\bsd)\s*[:=：-]?\s*$/.test(prefix)) continue;
    const hasAmountContext = /(so tien|nhan tien|da nhan|ghi co|bao co|tien vao|chuyen khoan|chuyen tien|dat coc|tien coc|coc may|\bck\b|credit|incoming|received)[^.!?]*$/.test(prefix);
    const score = (match[1] === '+' ? 8 : 0) + (unit ? 3 : 0) + (hasAmountContext ? 2 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestAmount = Math.round(amount);
    }
  }
  return bestAmount > 0 ? bestAmount : undefined;
}

function fnv1a(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function isSupportedSource(item: DepositNotificationInput): boolean {
  const source = normalizeDepositText(`${item.packageName || ''} ${item.appName || ''}`);
  return /zalo|messenger|facebook|tin nhan|messages|sms|acb|vietcombank|vietinbank|bidv|techcombank|mbbank|mbmobile|tpbank|vpbank|agribank|sacombank|myvib|\bvib\b|hdbank|seabank|ocb|\bmsb\b|\bshb\b|momo|zalopay|viettelpay|\bbank\b|ngan hang/.test(source);
}

export function buildDepositDedupKey(item: DepositNotificationInput, amount: number): string {
  const source = normalizeDepositText(item.packageName || item.appName || 'unknown');
  const sender = normalizeDepositText(item.sender || '');
  const message = normalizeDepositText(item.message || '');
  const profileId = String(item.profileId || 'current');
  const date = item.timestamp ? new Date(item.timestamp) : new Date();
  const timestampMs = date.getTime();
  const day = Number.isNaN(timestampMs) ? 'unknown-date' : date.toISOString().slice(0, 10);
  const timeBucket = Number.isNaN(timestampMs) ? 'unknown-time' : String(Math.floor(timestampMs / (2 * 60 * 1000)));
  const reference = normalizeDepositText(item.message || '').match(/(?:ma gd|giao dich|transaction|ref(?:erence)?)\s*[:#-]?\s*([a-z0-9-]{5,30})/i)?.[1] || '';
  return `deposit:${profileId}:${fnv1a([source, sender, String(amount), day, timeBucket, reference || message].join('|'))}`;
}

export function detectDepositNotification(item: DepositNotificationInput): DepositNotificationResult | null {
  const message = String(item.message || '').trim();
  const normalizedText = normalizeDepositText(`${item.sender || ''} ${message}`);
  if (normalizedText.length < 4 || !isSupportedSource(item)) return null;

  const explicitDepositKeyword = /\b(coc|dat coc|tien coc|chuyen coc|nhan coc|gui coc)\b/.test(normalizedText);
  const incomingSignal = /\b(nhan tien|da nhan|bao co|ghi co|tien vao|chuyen khoan thanh cong|incoming|received|credit)\b|\+\s*\d/.test(normalizedText);
  const hasTransferKeyword = /\b(ck|chuyen khoan|chuyen tien|nhan tien|da nhan|bao co|ghi co|tien vao|credit|incoming|received)\b/.test(normalizedText);
  const outgoing = /\b(rut tien|rut atm|tru tien|ghi no|chuyen di|da gui|phi dich vu|hoan tien|hoan coc|tra lai coc|refund|withdraw|debit|payment sent)\b/.test(normalizedText);
  if (/\b(hoan tien|hoan coc|tra lai coc|refund)\b/.test(normalizedText)) return null;
  if (outgoing && !explicitDepositKeyword && !incomingSignal) return null;

  const amount = item.depositDetected && Number(item.depositAmount) > 0
    ? Math.round(Number(item.depositAmount))
    : (extractDepositAmount(message) ?? extractDepositAmount(normalizedText));
  if (!amount) return null;
  if (!item.depositDetected && !explicitDepositKeyword && !(incomingSignal || hasTransferKeyword)) return null;
  if (/(^|\s)-\s*\d/.test(normalizedText) && !explicitDepositKeyword) return null;

  return {
    amount,
    explicitDepositKeyword,
    incomingSignal,
    hasTransferKeyword,
    normalizedText,
    dedupKey: item.depositDedupKey || buildDepositDedupKey(item, amount),
  };
}
