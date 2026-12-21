import { AppSettings, Customer, InventoryItem, NotificationItem } from '../types/app';
import { detectDepositNotification } from './depositNotificationParser';

export type ProactiveNotifGroup =
  | 'bank_transfer'
  | 'deposit_debt'
  | 'customer_inquiry'
  | 'delivery_warranty';

export type ProactiveNotifStatus =
  | 'pending'
  | 'deferred'
  | 'ordered'
  | 'reminded'
  | 'dismissed';

export interface ProactiveNotifExtracted {
  customerName?: string;
  phone?: string;
  amount?: number;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountOwner?: string;
  address?: string;
  productName?: string;
  deliveryDate?: string;
  notes: string;
}

export interface ProactiveNotifSuggestion {
  id: string;
  notificationId: string;
  fingerprint: string;
  group: ProactiveNotifGroup;
  appName: string;
  packageName: string;
  sender: string;
  rawMessage: string;
  receivedAt: string;
  timestampMs: number;
  speechPrompt: string;
  shortSummary: string;
  status: ProactiveNotifStatus;
  /** Local-only deposit draft metadata; no AI/API provider is needed. */
  kind?: 'deposit_received';
  dedupKey?: string;
  draftStatus?: 'awaiting_confirmation';
  requiresCustomerMatch?: boolean;
  requiresProductMatch?: boolean;
  profileId?: string;
  deferReason?: string;
  spokenAt?: string;
  extracted: ProactiveNotifExtracted;
  possibleDuplicate?: { previousSuggestionId: string; previousSummary: string; previousTimestampMs: number };
}

export const PROACTIVE_NOTIF_STORAGE_KEY = 'vl_proactive_notifs_v1';
const MAX_PROACTIVE_ITEMS = 120;

export const PROACTIVE_GROUP_LABELS: Record<ProactiveNotifGroup, string> = {
  bank_transfer: 'Ngân hàng & Chuyển khoản',
  deposit_debt: 'Đặt cọc & Công nợ',
  customer_inquiry: 'Khách hỏi mua & Báo giá',
  delivery_warranty: 'Giao máy & Sửa chữa / Bảo hành',
};

function normalizeAsciiLower(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Work Assistant only consumes deposit/transfer records from History.
 * Keep this intentionally narrower than notification reading so ordinary
 * chats can never trigger an order prompt or microphone session.
 */
export function isWorkAssistantHistorySourceItem(
  item: Pick<NotificationItem, 'appName' | 'packageName' | 'message'>
): boolean {
  const pkg = normalizeAsciiLower(item.packageName || '');
  const app = normalizeAsciiLower(item.appName || '');
  const sourceText = `${pkg} ${app}`;
  const socialSource =
    pkg === 'com.zing.zalo' ||
    pkg === 'com.facebook.orca' ||
    pkg === 'com.facebook.mlite' ||
    pkg === 'com.facebook.katana' ||
    pkg === 'com.google.android.apps.messaging' ||
    pkg === 'com.android.mms' ||
    pkg === 'com.samsung.android.messaging' ||
    pkg.includes('zalo') ||
    app.includes('zalo') ||
    /\b(zalo|messenger|facebook|tin nhan|messages|sms)\b/.test(sourceText);
  const bankSource =
    /\b(acb|vietcombank|vietinbank|bidv|techcombank|mbbank|mb bank|mbmobile|tpbank|vpbank|agribank|sacombank|myvib|vib|hdbank|seabank|ocb|msb|shb|momo|zalopay|viettelpay|bank|ngan hang)\b/.test(sourceText);
  return (socialSource || bankSource) && normalizeAsciiLower(item.message || '').length >= 4;
}

export function isDepositWorkflowHistoryItem(
  item: Pick<NotificationItem, 'appName' | 'packageName' | 'message'>
): boolean {
  if (!isWorkAssistantHistorySourceItem(item)) return false;
  const normalizedMessage = normalizeAsciiLower(item.message || '');
  return /\b(coc may|coc tien may|coc tien mua|coc mua|dat coc|chuyen coc|chuyen khoan)\b/.test(normalizedMessage);
}

function extractBankAccountNumber(rawMessage: string): string | undefined {
  const match = (rawMessage || '').match(/(?:số\s*tài\s*khoản|so\s*tai\s*khoan|\bSTK\b|tài\s*khoản|tai\s*khoan)\s*[:：#-]?\s*(\d{4,20})/i);
  return match?.[1];
}

function extractBankAccountOwner(rawMessage: string): string | undefined {
  const match = (rawMessage || '').match(/(?:tên\s*tài\s*khoản|ten\s*tai\s*khoan|chủ\s*tài\s*khoản|chu\s*tai\s*khoan|tên\s*chủ\s*tk|ten\s*chu\s*tk)\s*[:：-]?\s*([^,;.!?\n]+)/i);
  const owner = match?.[1]?.replace(/\s+/g, ' ').trim();
  return owner ? owner.slice(0, 80) : undefined;
}

function extractCustomerAddress(rawMessage: string): string | undefined {
  const match = (rawMessage || '').match(/(?:địa\s*chỉ|dia\s*chi)\s*[:：-]?\s*([^;\n]+)/i);
  const address = match?.[1]?.replace(/\s+/g, ' ').trim();
  return address ? address.slice(0, 180) : undefined;
}

export function buildNotificationFingerprint(item: {
  packageName?: string;
  profileId?: string | number;
  appName?: string;
  sender?: string;
  message?: string;
}): string {
  const profile = String(item.profileId ?? 'current');
  const pkg = normalizeAsciiLower(item.packageName || item.appName || '');
  const sender = normalizeAsciiLower(item.sender || '');
  const msg = normalizeAsciiLower(item.message || '');
  return `${profile}|${pkg}|${sender}|${msg}`.slice(0, 280);
}

export function formatProactiveMoneySpeech(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '';
  if (amount >= 1_000_000) {
    const tr = Math.floor(amount / 1_000_000);
    const rem = Math.round((amount % 1_000_000) / 100_000);
    if (rem > 0) {
      return `${tr} triệu ${rem} trăm nghìn đồng`;
    }
    return `${tr} triệu đồng`;
  }
  if (amount >= 1_000) {
    return `${Math.round(amount / 1_000)} nghìn đồng`;
  }
  return `${Math.round(amount)} đồng`;
}

export function isWithinProactiveQuietHours(
  settings: Pick<
    AppSettings,
    'proactiveQuietHoursEnabled' | 'proactiveQuietStartHour' | 'proactiveQuietEndHour'
  >,
  nowDate: Date = new Date()
): boolean {
  if (!settings.proactiveQuietHoursEnabled) return false;
  const start =
    typeof settings.proactiveQuietStartHour === 'number'
      ? ((settings.proactiveQuietStartHour % 24) + 24) % 24
      : 22;
  const end =
    typeof settings.proactiveQuietEndHour === 'number'
      ? ((settings.proactiveQuietEndHour % 24) + 24) % 24
      : 7;
  if (start === end) return false;
  const hour = nowDate.getHours();
  if (start < end) {
    return hour >= start && hour < end;
  }
  return hour >= start || hour < end;
}

const KNOWN_PRODUCT_HINTS: Array<{ regex: RegExp; label: string }> = [
  { regex: /may may tru|may tru|cao boi/i, label: 'máy may trụ' },
  { regex: /may may/i, label: 'máy may' },
  { regex: /may vat so/i, label: 'máy vắt sổ' },
  { regex: /may chat da|may chat/i, label: 'máy chặt' },
  { regex: /may go mui|may go giay|may go/i, label: 'máy gò' },
  { regex: /may ep logo|may ep nhiet|may ep/i, label: 'máy ép' },
  { regex: /may lang da|may lang/i, label: 'máy lạng da' },
  { regex: /tui xach/i, label: 'máy làm túi xách' },
  { regex: /ba lo|balo/i, label: 'máy may ba lô' },
];

function extractProductHint(normText: string): string | undefined {
  for (const hint of KNOWN_PRODUCT_HINTS) {
    if (hint.regex.test(normText)) {
      return hint.label;
    }
  }
  return undefined;
}

function extractMoneyAmount(rawMessage: string): number | undefined {
  const cleaned = rawMessage || '';
  const mFull = cleaned.match(
    /(?:\+\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(?:vnd|vnđ|đ|đồng|dong|trieu|triệu|tr|củ|cu|k|nghin|nghìn|ngan|ngàn|tien|tiền)(?![a-z0-9_])/i
  );
  if (!mFull) return undefined;
  const numToken = mFull[1];
  const fullLower = normalizeAsciiLower(mFull[0]);

  if (/(trieu|tr\b|cu\b)/.test(fullLower)) {
    const val = Number.parseFloat(numToken.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(val) && val > 0 ? Math.round(val * 1_000_000) : undefined;
  }
  if (/(nghin|ngan|\bk\b)/.test(fullLower)) {
    const val = Number.parseFloat(numToken.replace(/\./g, '').replace(',', '.'));
    return Number.isFinite(val) && val > 0 ? Math.round(val * 1_000) : undefined;
  }
  const digits = numToken.replace(/[.,]/g, '');
  const parsed = Number.parseInt(digits, 10);
  if (Number.isFinite(parsed) && parsed >= 10_000) {
    return parsed;
  }
  return undefined;
}

function detectBankLabel(appName: string, packageName: string, normAll: string): string | undefined {
  const combined = `${normalizeAsciiLower(appName)} ${normalizeAsciiLower(packageName)} ${normAll}`;
  if (/\bacb\b|mobile\.acb/.test(combined)) return 'ACB';
  if (/\bvcb\b|vietcombank/.test(combined)) return 'Vietcombank';
  if (/\bmb\b|mbbank|mbmobile/.test(combined)) return 'MB Bank';
  if (/techcombank|\btcb\b/.test(combined)) return 'Techcombank';
  if (/\bbidv\b/.test(combined)) return 'BIDV';
  if (/vietinbank|\bctg\b/.test(combined)) return 'VietinBank';
  if (/\btpbank\b/.test(combined)) return 'TPBank';
  if (/\bvpbank\b/.test(combined)) return 'VPBank';
  if (/sacombank/.test(combined)) return 'Sacombank';
  if (/agribank/.test(combined)) return 'Agribank';
  if (/\bmomo\b/.test(combined)) return 'MoMo';
  if (/zalopay/.test(combined)) return 'ZaloPay';
  return undefined;
}

function isGenericSystemSender(sender: string): boolean {
  const s = normalizeAsciiLower(sender);
  if (!s) return true;
  return (
    /^(bien dong so du|thong bao giao dich|thong bao|ngan hang|acb|vcb|vietcombank|mb bank|mbbank|techcombank|bidv|vietinbank|tpbank|vpbank|momo|tin nhan|sms|he thong|system)$/.test(
      s
    ) || s.length < 2
  );
}

function containsNormalizedPhrase(haystack: string, phrase: string): boolean {
  const normalizeTokens = (value: string) => ` ${normalizeAsciiLower(value).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const needle = normalizeTokens(phrase);
  return needle.trim().length > 0 && normalizeTokens(haystack).includes(needle);
}

function extractCustomerNameCandidate(
  item: NotificationItem,
  customers: Customer[],
  normAll: string
): { name?: string; phone?: string; registered?: boolean } {
  const phoneMatch = item.message.match(/(?:\+?84|0)(?:3|5|7|8|9)\d{8}\b/);
  if (phoneMatch) {
    const digits = phoneMatch[0].replace(/\D/g, '');
    const phoneMatches = customers.filter((customer) => {
      const saved = (customer.phone || '').replace(/\D/g, '');
      return saved.length >= 8 && digits.length >= 8 && saved.slice(-8) === digits.slice(-8);
    });
    if (phoneMatches.length === 1) {
      return { name: phoneMatches[0].name, phone: phoneMatches[0].phone || phoneMatch[0], registered: true };
    }
  }

  // A full saved name must match as a phrase; short names such as "Anh" or
  // "Lan" must not be accepted from honorifics or arbitrary substrings.
  const nameMatches = customers.filter((customer) => {
    const name = normalizeAsciiLower(customer.name || '');
    return name.length >= 5 && containsNormalizedPhrase(normAll, name);
  });
  if (nameMatches.length === 1) {
    return { name: nameMatches[0].name, phone: nameMatches[0].phone || phoneMatch?.[0], registered: true };
  }

  // Preserve an unverified name candidate for the draft, but require manual matching.
  const inlineHonorific = item.message.match(
    /\b((?:Anh|Chị|Chi|Cô|Co|Chú|Chu|Bác|Bac|Em)\s+[A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯẠẢÂẤẦẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỶỸ][a-zà-ỹđ]{0,18}(?:\s+[A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝĂĐĨŨƠƯẠẢÂẤẦẪẬẮẰẲẴẶẸẺẼẾỀỂỄỆỈỊỌỎỐỒỔỖỘỚỜỞỠỢỤỦỨỪỬỮỰỲỶỸ][a-zà-ỹđ]{0,18})?)\b/
  );
  if (inlineHonorific?.[1]) {
    const candidate = inlineHonorific[1].trim();
    const candNorm = normalizeAsciiLower(candidate);
    if (
      candNorm !== 'anh luong' &&
      candNorm !== 'tran vi luong' &&
      !/(chuyen khoan|chuyen tien|dat coc|gui coc|lay may|nhan tin)/.test(candNorm)
    ) {
      return { name: candidate, phone: phoneMatch?.[0], registered: false };
    }
  }

  const cleanSender = (item.sender || '').trim();
  return { name: cleanSender && !isGenericSystemSender(cleanSender) ? cleanSender : undefined, phone: phoneMatch?.[0], registered: false };
}

function isIgnoredNonBusinessNotification(
  item: NotificationItem,
  normAll: string,
  normMsg: string
): boolean {
  // Ignore empty or very short noise
  if (normMsg.length < 4) return true;

  // Ignore OTP / security verification / ads / vouchers / system telemetry / battery alerts
  const noiseRegex =
    /\b(ma otp|otp\b|ma xac thuc|xac minh tai khoan|quang cao|khuyen mai|sieu sale|flash sale|san sale|voucher|ma giam gia|uu dai mo the|tin qc|quang cao|pin yeu|cap nhat phan mem|cap nhat he thong|bo nho day|sao luu hoan tat|thoi tiet hom nay)\b/;
  if (noiseRegex.test(normAll)) {
    return true;
  }

  // Ignore promotional tags in sender or message like [QC], (QC), Shopee Xu, Lazada Mall voucher
  if (/\[(qc|ad|promo)\]|\((qc|ad)\)/i.test(`${item.sender} ${item.message}`)) {
    return true;
  }

  // Ignore outgoing utility bills or card promo offers
  if (/(nap tien dien thoai|thanh toan hoa don dien|cuoc vien thong|gia han goi cuoc)/.test(normMsg)) {
    return true;
  }

  // Ignore trivial personal chat messages unless business signal exists
  if (/(ve an com|ngu ngon|chuc mung sinh nhat|happy birthday)/.test(normMsg)) {
    return true;
  }

  return false;
}

export function analyzeNotificationForProactivePrompt(
  item: NotificationItem,
  customers: Customer[],
  settings: Pick<
    AppSettings,
    | 'proactiveNotifAssistantEnabled'
    | 'proactiveNotifGroups'
  >,
  existingSuggestions: ProactiveNotifSuggestion[] = [],
  inventory: InventoryItem[] = []
): ProactiveNotifSuggestion | null {
  // Confirmed incoming-money/deposit drafts are a local deterministic workflow.
  // Do not gate them behind AI assistant, voice prompt, group toggles or Internet state.
  const deposit = detectDepositNotification(item);
  const fingerprint = buildNotificationFingerprint(item);
  if (
    existingSuggestions.some(
      (s) => s.notificationId === item.id ||
        (deposit?.dedupKey && s.dedupKey === deposit.dedupKey) ||
        (fingerprint.length > 8 && s.fingerprint === fingerprint)
    )
  ) {
    return null;
  }

  const normMsg = normalizeAsciiLower(item.message || '');
  const normSender = normalizeAsciiLower(item.sender || '');
  const normApp = normalizeAsciiLower(item.appName || '');
  const normPkg = normalizeAsciiLower(item.packageName || '');
  const normAll = `${normApp} ${normPkg} ${normSender} ${normMsg}`;

  if (!deposit && isIgnoredNonBusinessNotification(item, normAll, normMsg)) {
    return null;
  }

  if (deposit) {
    const bankLabel = detectBankLabel(item.appName, item.packageName, normAll);
    const appDisplay = (item.appName || '').trim() || bankLabel || 'Ứng dụng nhận tiền';
    const productHint = extractProductHint(normAll);
    const matchedInventoryItems = inventory.filter((candidate) => {
      const name = normalizeAsciiLower(candidate.name || '');
      return name.length >= 5 && containsNormalizedPhrase(normMsg, name);
    });
    const matchedInventory = matchedInventoryItems.length === 1 ? matchedInventoryItems[0] : undefined;
    const customerMatch = extractCustomerNameCandidate(item, customers, `${normSender} ${normMsg}`);
    const registeredCustomer = Boolean(customerMatch.registered);
    const notes = `[Tiền cọc từ ${appDisplay}${item.sender ? ` · ${item.sender}` : ''}] ${item.message}`.trim();
    const who = customerMatch.name || item.sender || 'Khách chưa xác định';
    const productText = productHint ? ` cho ${productHint}` : '';
    const speechPrompt = `Đã nhận thông báo tiền vào ${formatProactiveMoneySpeech(deposit.amount)} từ ${who}${productText}. Em đã tạo nháp chốt đơn, trạng thái chờ xác nhận.${registeredCustomer ? '' : ' Cần ghép khách.'}${matchedInventory ? '' : ' Cần ghép máy.'}`;
    return {
      id: `deposit-${deposit.dedupKey.replace(/[^a-z0-9-]/gi, '-')}`,
      notificationId: item.id,
      fingerprint,
      dedupKey: deposit.dedupKey,
      kind: 'deposit_received',
      draftStatus: 'awaiting_confirmation',
      requiresCustomerMatch: !registeredCustomer,
      requiresProductMatch: !matchedInventory,
      profileId: item.profileId,
      group: 'bank_transfer',
      appName: appDisplay,
      packageName: item.packageName || '',
      sender: item.sender || who,
      rawMessage: item.message,
      receivedAt: item.timestamp || new Date().toISOString(),
      timestampMs: item.timestamp ? Date.parse(item.timestamp) || Date.now() : Date.now(),
      speechPrompt,
      shortSummary: `${appDisplay}: ${who} nhận/chuyển ${deposit.amount.toLocaleString('vi-VN')}đ${productText} · Chờ xác nhận`,
      status: 'pending',
      extracted: {
        customerName: customerMatch.name,
        phone: customerMatch.phone,
        amount: deposit.amount,
        bankName: bankLabel || appDisplay,
        productName: matchedInventory?.name || (productHint ? productHint.charAt(0).toUpperCase() + productHint.slice(1) : undefined),
        notes,
      },
    };
  }

  if (settings.proactiveNotifAssistantEnabled === false) return null;

  const bankLabel = detectBankLabel(item.appName, item.packageName, normAll);
  const amount = extractMoneyAmount(item.message);
  const productHint = extractProductHint(normAll);
  const matchedInventoryItems = inventory.filter((candidate) => {
    const name = normalizeAsciiLower(candidate.name || '');
    return name.length >= 5 && containsNormalizedPhrase(normMsg, name);
  });
  const matchedInventory = matchedInventoryItems.length === 1 ? matchedInventoryItems[0] : undefined;
  const customerMatch = extractCustomerNameCandidate(item, customers, `${normSender} ${normMsg}`);
  const bankAccountNumber = extractBankAccountNumber(item.message);
  const bankAccountOwner = extractBankAccountOwner(item.message);
  const customerAddress = extractCustomerAddress(item.message);
  const possibleDuplicate = typeof amount === 'number'
    ? existingSuggestions.find((previous) => {
        if (previous.group !== 'bank_transfer' || previous.status === 'dismissed') return false;
        if (Date.now() - previous.timestampMs > 24 * 60 * 60 * 1000) return false;
        if (typeof previous.extracted.amount !== 'number') return false;
        const sameAmount = Math.abs(previous.extracted.amount - amount) <= Math.max(1000, amount * 0.01);
        const sameBank = Boolean(bankLabel && previous.extracted.bankName && normalizeAsciiLower(previous.extracted.bankName) === normalizeAsciiLower(bankLabel));
        const sameCustomer = Boolean(customerMatch.name && previous.extracted.customerName && normalizeAsciiLower(previous.extracted.customerName) === normalizeAsciiLower(customerMatch.name));
        const sameSender = Boolean(item.sender && previous.sender && normalizeAsciiLower(previous.sender) === normalizeAsciiLower(item.sender));
        const sameBankAndNearTime = sameBank && Date.now() - previous.timestampMs <= 60 * 60 * 1000;
        return sameAmount && (sameCustomer || sameSender || sameBankAndNearTime);
      })
    : undefined;
  const appDisplay = (item.appName || '').trim() || bankLabel || 'ứng dụng';
  const cleanNotes = `[${appDisplay}${item.sender ? ` - ${item.sender}` : ''} lúc ${new Date(
    item.timestamp || Date.now()
  ).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}] ${item.message}`.trim();

  // 1. Bank transfer / deposit detection
  const looksLikeBankTransfer =
    (Boolean(bankLabel) ||
      /(chuyen khoan|bien dong so du|ghi co|nhan duoc|tk\s*\d+|\+\s*\d)/.test(normAll)) &&
    typeof amount === 'number' &&
    amount >= 50_000 &&
    !/(-\s*\d|tru tien|rut tien atm|phi thuong nien|phi dich vu)/.test(normMsg);

  if (looksLikeBankTransfer) {
    const group: ProactiveNotifGroup = 'bank_transfer';
    if (settings.proactiveNotifGroups && settings.proactiveNotifGroups[group] === false) {
      return null;
    }

    const bankDisplay = bankLabel || appDisplay;
    const amountSpeech = formatProactiveMoneySpeech(amount);
    const hasDepositKeyword = /(dat coc|tien coc|coc may|coc tien may|coc tien mua|coc mua|chuyen coc|\bcoc\b)/.test(normMsg);
    const hasPaymentKeyword = /(thanh toan|tra not|tra no|chuyen tien mua)/.test(normMsg);

    const whoPart = customerMatch.name
      ? `${customerMatch.name} vừa chuyển`
      : 'Có giao dịch chuyển khoản';
    const contentHint = hasDepositKeyword
      ? `, nội dung có vẻ là tiền cọc${productHint ? ` ${productHint}` : ''}`
      : hasPaymentKeyword
        ? `, nội dung liên quan thanh toán${productHint ? ` ${productHint}` : ''}`
        : productHint
          ? `, có nhắc tới ${productHint}`
          : '';

    const speechPrompt = possibleDuplicate
      ? `Trợ lý AI Vĩ Lương Business vừa phát hiện ${appDisplay}${item.sender ? ` từ ${item.sender}` : ''}: ${item.message}. Giao dịch ${amountSpeech} từ ${bankDisplay} có thể trùng với giao dịch trước: ${possibleDuplicate.shortSummary}. Anh hãy nói “giao dịch mới” để tạo đơn, hoặc “không” để lưu lịch sử.`
      : `Trợ lý AI Vĩ Lương Business vừa phát hiện ${appDisplay}${item.sender ? ` từ ${item.sender}` : ''}: ${item.message}. ${whoPart} ${amountSpeech}${contentHint}. Anh có muốn em tạo đơn cho anh không?`;

    return {
      id: `pro-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      notificationId: item.id,
      fingerprint,
      group,
      appName: appDisplay,
      packageName: item.packageName || '',
      sender: item.sender || bankDisplay,
      rawMessage: item.message,
      receivedAt: item.timestamp || new Date().toISOString(),
      timestampMs: Date.now(),
      speechPrompt,
      shortSummary: `${possibleDuplicate ? 'Có thể trùng · ' : ''}${bankDisplay}: ${customerMatch.name || 'Khách'} chuyển ${amount.toLocaleString('vi-VN')}đ${productHint ? ` (${productHint})` : ''}`,
      status: 'pending',
      possibleDuplicate: possibleDuplicate ? { previousSuggestionId: possibleDuplicate.id, previousSummary: possibleDuplicate.shortSummary, previousTimestampMs: possibleDuplicate.timestampMs } : undefined,
      extracted: {
        customerName: customerMatch.name,
        phone: customerMatch.phone,
        amount,
        bankName: bankDisplay,
        bankAccountNumber,
        bankAccountOwner,
        address: customerAddress,
        productName: matchedInventory?.name || (productHint ? productHint.charAt(0).toUpperCase() + productHint.slice(1) : undefined),
        notes: cleanNotes,
      },
    };
  }

  // 2. Deposit promise / confirmed order / remaining debt payment
  const isDepositOrOrderConfirm =
    /(coc may|coc tien may|coc tien mua|coc mua|lay may|chot lay|chot don|dat may|dat hang|chuyen coc|dat coc|gui coc|mai anh chuyen|mai em chuyen|chieu chuyen|tra not|thanh toan not|cong no|con no)/.test(
      normMsg
    );
  if (isDepositOrOrderConfirm) {
    const group: ProactiveNotifGroup = 'deposit_debt';
    if (settings.proactiveNotifGroups && settings.proactiveNotifGroups[group] === false) {
      return null;
    }

    const isTomorrow = /(ngay mai|\bmai\b)/.test(normMsg);
    const isDebt = /(tra not|thanh toan not|cong no|con no)/.test(normMsg);
    const customerLabel = customerMatch.name ? ` ${customerMatch.name}` : '';
    const productPhrase = productHint || 'máy';

    const speechPrompt = `Trợ lý AI Vĩ Lương Business vừa phát hiện ${appDisplay}${item.sender ? ` từ ${item.sender}` : ''}: ${item.message}. ${isDebt
      ? `Nội dung liên quan thanh toán công nợ${customerLabel ? ` của${customerLabel}` : ''}. Anh có muốn em tạo đơn cho anh không?`
      : `Nội dung đặt cọc ${productPhrase}${isTomorrow ? ' vào ngày mai' : ''}${customerLabel ? ` từ${customerLabel}` : ''}. Anh có muốn em tạo đơn cho anh không?`}`;

    const tomorrowIso = isTomorrow
      ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
      : undefined;

    return {
      id: `pro-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      notificationId: item.id,
      fingerprint,
      group,
      appName: appDisplay,
      packageName: item.packageName || '',
      sender: item.sender || 'Khách hàng',
      rawMessage: item.message,
      receivedAt: item.timestamp || new Date().toISOString(),
      timestampMs: Date.now(),
      speechPrompt,
      shortSummary: `${appDisplay}: ${customerMatch.name || item.sender || 'Khách'} ${isDebt ? 'hẹn trả công nợ' : `hẹn cọc ${productPhrase}`}`,
      status: 'pending',
      extracted: {
        customerName: customerMatch.name,
        phone: customerMatch.phone,
        amount,
        bankName: bankLabel,
        bankAccountNumber,
        bankAccountOwner,
        address: customerAddress,
        productName: matchedInventory?.name || (productHint ? productHint.charAt(0).toUpperCase() + productHint.slice(1) : undefined),
        deliveryDate: tomorrowIso,
        notes: cleanNotes,
      },
    };
  }

  // 3. Delivery schedule / Repair & Warranty
  const isWarrantyOrRepair =
    /(bao hanh|sua chua|sua may|hu may|may hu|khong chay|keu to|bi loi|loi ky thuat|thay kim|canh may)/.test(
      normMsg
    );
  const isDeliverySchedule =
    /(giao may|lich giao|khi nao giao|bao gio giao|hen giao|nhan may|ship may|gui hang)/.test(
      normMsg
    );

  if (isWarrantyOrRepair || isDeliverySchedule) {
    const group: ProactiveNotifGroup = 'delivery_warranty';
    if (settings.proactiveNotifGroups && settings.proactiveNotifGroups[group] === false) {
      return null;
    }

    const whoLabel = customerMatch.name ? `${customerMatch.name} trên ${appDisplay}` : appDisplay;
    const topicLabel = isWarrantyOrRepair ? 'yêu cầu sửa chữa, bảo hành' : 'lịch giao máy';
    const speechPrompt = `Anh Lương ơi, có tin nhắn từ ${whoLabel} liên quan ${topicLabel}${productHint ? ` (${productHint})` : ''}. Anh có muốn lưu nhắc nhở theo dõi không ạ?`;

    return {
      id: `pro-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      notificationId: item.id,
      fingerprint,
      group,
      appName: appDisplay,
      packageName: item.packageName || '',
      sender: item.sender || 'Khách hàng',
      rawMessage: item.message,
      receivedAt: item.timestamp || new Date().toISOString(),
      timestampMs: Date.now(),
      speechPrompt,
      shortSummary: `${appDisplay}: ${customerMatch.name || item.sender || 'Khách'} — ${isWarrantyOrRepair ? 'Sửa chữa / Bảo hành' : 'Lịch giao máy'}`,
      status: 'pending',
      extracted: {
        customerName: customerMatch.name,
        phone: customerMatch.phone,
        productName: matchedInventory?.name || (productHint ? productHint.charAt(0).toUpperCase() + productHint.slice(1) : undefined),
        notes: cleanNotes,
      },
    };
  }

  // 4. Customer product / price inquiry
  const isInquiry =
    /(gia bao nhieu|bao nhieu tien|bao gia|hoi gia|hoi mua|muon mua|tu van|con hang|co ban|loai nao|ban may|may bao nhieu)/.test(
      normMsg
    ) && (Boolean(productHint) || /(may|hang|san pham|gia|mua|ban)/.test(normMsg));

  if (isInquiry) {
    const group: ProactiveNotifGroup = 'customer_inquiry';
    if (settings.proactiveNotifGroups && settings.proactiveNotifGroups[group] === false) {
      return null;
    }

    const customerPart = customerMatch.name ? ` (${customerMatch.name})` : '';
    const productPart = productHint || 'sản phẩm';
    const speechPrompt = `Anh Lương ơi, có khách${customerPart} nhắn trên ${appDisplay} hỏi giá ${productPart}. Anh có muốn mở thông báo gốc để báo giá hoặc tạo nhắc nhở chăm sóc khách không ạ?`;

    return {
      id: `pro-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      notificationId: item.id,
      fingerprint,
      group,
      appName: appDisplay,
      packageName: item.packageName || '',
      sender: item.sender || 'Khách hỏi mua',
      rawMessage: item.message,
      receivedAt: item.timestamp || new Date().toISOString(),
      timestampMs: Date.now(),
      speechPrompt,
      shortSummary: `${appDisplay}: ${customerMatch.name || item.sender || 'Khách'} hỏi mua ${productPart}`,
      status: 'pending',
      extracted: {
        customerName: customerMatch.name,
        phone: customerMatch.phone,
        productName: matchedInventory?.name || (productHint ? productHint.charAt(0).toUpperCase() + productHint.slice(1) : undefined),
        notes: cleanNotes,
      },
    };
  }

  return null;
}

export function loadProactiveSuggestions(): ProactiveNotifSuggestion[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(PROACTIVE_NOTIF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_PROACTIVE_ITEMS);
  } catch {
    return [];
  }
}

export function saveProactiveSuggestions(items: ProactiveNotifSuggestion[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      PROACTIVE_NOTIF_STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_PROACTIVE_ITEMS))
    );
  } catch {
    // Ignore storage quota failure
  }
}
