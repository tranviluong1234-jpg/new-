import { VIETNAMESE_BANKS } from '../data/banks';
import {
  BankAccountSaved,
  Customer,
  InventoryItem,
  NotificationItem,
  ParsedTransferAlert,
  PaymentMethod,
  RemainingMethod,
  VoiceOrderDraft,
} from '../types/app';

function normText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

const VIET_NAME_DIACRITIC_MAP: Record<string, string> = {
  nguyen: 'Nguyễn',
  tran: 'Trần',
  le: 'Lê',
  pham: 'Phạm',
  hoang: 'Hoàng',
  huynh: 'Huỳnh',
  phan: 'Phan',
  vu: 'Vũ',
  vo: 'Võ',
  dang: 'Đặng',
  bui: 'Bùi',
  do: 'Đỗ',
  ho: 'Hồ',
  ngo: 'Ngô',
  duong: 'Dương',
  ly: 'Lý',
  van: 'Văn',
  thi: 'Thị',
  minh: 'Minh',
  duc: 'Đức',
  quoc: 'Quốc',
  hoai: 'Hoài',
  tuan: 'Tuấn',
  son: 'Sơn',
  hung: 'Hùng',
  dung: 'Dũng',
  thanh: 'Thành',
  thang: 'Thắng',
  lan: 'Lan',
  huong: 'Hương',
  linh: 'Linh',
  tue: 'Tuệ',
  luong: 'Lương',
  vi: 'Vĩ',
  phat: 'Phát',
  tai: 'Tài',
  loc: 'Lộc',
  nam: 'Nam',
  hai: 'Hải',
  phong: 'Phong',
  cuong: 'Cường',
  hoa: 'Hòa',
  mai: 'Mai',
  anh: 'Anh',
  chi: 'Chị',
};

export function toVietnameseProperName(raw: string): string {
  const words = raw.trim().split(/\s+/).filter(Boolean);
  return words
    .map((w) => {
      const lower = w.toLowerCase();
      if (VIET_NAME_DIACRITIC_MAP[lower]) return VIET_NAME_DIACRITIC_MAP[lower];
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

export function matchCustomerDetails(
  rawName: string,
  customers: Customer[]
): { name: string; phone: string; address: string } {
  const cleaned = rawName.trim();
  const qNorm = normText(cleaned).replace(/^(anh|chi|chu|bac|em|co)\s+/i, '');
  if (!qNorm) return { name: cleaned, phone: '', address: '' };

  for (const c of customers) {
    const cNorm = normText(c.name);
    const cCore = cNorm.replace(/^(anh|chi|chu|bac|em|co)\s+/i, '');
    if (
      cNorm === normText(cleaned) ||
      cNorm.includes(qNorm) ||
      qNorm.includes(cCore) ||
      cCore.split(/\s+/).some((tok) => tok.length >= 2 && tok === qNorm)
    ) {
      return { name: c.name, phone: c.phone, address: c.address };
    }
  }

  return { name: toVietnameseProperName(cleaned), phone: '', address: '' };
}

/**
 * Parses Vietnamese money strings into integer VND:
 * "5 triệu" -> 5000000
 * "1 triệu 500" / "1 triệu 500k" / "1tr5" -> 1500000
 * "2 triệu rưỡi" -> 2500000
 * "500k" / "500 ngàn" / "500 nghìn" -> 500000
 * "5.000.000" / "5000000" -> 5000000
 */
export function parseVietnameseMoneyPhrase(input: string): number {
  const text = normText(input).replace(/,/g, '.');
  if (!text) return 0;

  // "2 trieu ruoi" / "2tr ruoi"
  const ruoiMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:trieu|tr)\s*ruoi/);
  if (ruoiMatch) {
    return Math.round((parseFloat(ruoiMatch[1]) + 0.5) * 1000000);
  }

  // "1 trieu 500" / "1 trieu 500k" / "1 trieu 500 ngan" / "1tr5"
  const trAndSub = text.match(
    /(\d+)\s*(?:trieu|tr)\s*(\d+)(?:\s*(?:k|ngan|nghin|tram))?/
  );
  if (trAndSub) {
    const millions = parseInt(trAndSub[1], 10) * 1000000;
    const subRaw = trAndSub[2];
    const subNum = parseInt(subRaw, 10);
    if (subRaw.length === 1) return millions + subNum * 100000;
    if (subRaw.length === 2) return millions + subNum * 10000;
    if (subRaw.length === 3) return millions + subNum * 1000;
    return millions + subNum;
  }

  // "5 trieu" / "5.5 trieu" / "5tr"
  const trOnly = text.match(/(\d+(?:\.\d+)?)\s*(?:trieu|tr)\b/);
  if (trOnly) {
    return Math.round(parseFloat(trOnly[1]) * 1000000);
  }

  // "500k" / "500 ngan" / "500 nghin"
  const kMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:k|ngan|nghin)\b/);
  if (kMatch) {
    return Math.round(parseFloat(kMatch[1]) * 1000);
  }

  // Formatted VND digits: 5.000.000 / 1.500.000 / 5000000
  const dotNumber = input.match(/\b\d{1,3}(?:[.,]\d{3})+\b/);
  if (dotNumber) {
    return parseInt(dotNumber[0].replace(/[^\d]/g, ''), 10) || 0;
  }

  const plainDigits = input.match(/\b(\d{4,10})\b/);
  if (plainDigits) {
    return parseInt(plainDigits[1], 10) || 0;
  }

  return 0;
}

export function parseVietnameseDeliveryDate(rawText: string): {
  isoDate: string;
  spokenLabel: string;
} | null {
  const lower = normText(rawText);
  const now = new Date();
  const toIso = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  if (lower.includes('hom nay') || lower.includes('ngay hom nay')) {
    return { isoDate: toIso(now), spokenLabel: 'Hôm nay' };
  }
  if (lower.includes('ngay mai') || /\bmai\b/.test(lower)) {
    const d = new Date(now.getTime() + 86400000);
    return { isoDate: toIso(d), spokenLabel: 'Ngày mai' };
  }
  if (lower.includes('ngay mot') || /\bmot\b/.test(lower)) {
    const d = new Date(now.getTime() + 2 * 86400000);
    return { isoDate: toIso(d), spokenLabel: 'Ngày mốt' };
  }

  // "thu 2" .. "thu 7" / "chu nhat"
  const thuMatch = lower.match(/\bthu\s*([2-7])\b/);
  if (thuMatch) {
    const targetDow = Number(thuMatch[1]) - 1; // Mon=1 .. Sat=6
    const currentDow = now.getDay() === 0 ? 7 : now.getDay();
    let delta = targetDow - currentDow;
    if (delta < 0) delta += 7;
    const d = new Date(now.getTime() + delta * 86400000);
    return { isoDate: toIso(d), spokenLabel: `Thứ ${thuMatch[1]}` };
  }
  if (lower.includes('chu nhat')) {
    const currentDow = now.getDay();
    const delta = currentDow === 0 ? 0 : 7 - currentDow;
    const d = new Date(now.getTime() + delta * 86400000);
    return { isoDate: toIso(d), spokenLabel: 'Chủ nhật' };
  }

  const slashMatch = rawText.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  if (slashMatch) {
    const day = String(Math.min(31, Number(slashMatch[1]))).padStart(2, '0');
    const month = String(Math.min(12, Number(slashMatch[2]))).padStart(2, '0');
    const year = slashMatch[3]
      ? slashMatch[3].length === 2
        ? `20${slashMatch[3]}`
        : slashMatch[3]
      : String(now.getFullYear());
    return { isoDate: `${year}-${month}-${day}`, spokenLabel: `${day}/${month}/${year}` };
  }

  return null;
}

function detectBankFromText(text: string): { bankName: string; bankId: string } | null {
  const lower = normText(text);
  for (const bank of VIETNAMESE_BANKS) {
    if (
      lower.includes(normText(bank.shortName)) ||
      lower.includes(normText(bank.fullName)) ||
      lower.includes(bank.code.toLowerCase())
    ) {
      return { bankName: bank.shortName, bankId: bank.id };
    }
  }
  if (lower.includes('vcb')) return { bankName: 'Vietcombank', bankId: 'vcb' };
  if (lower.includes('tcb')) return { bankName: 'Techcombank', bankId: 'tcb' };
  if (lower.includes('mb')) return { bankName: 'MB Bank', bankId: 'mb' };
  return null;
}

function computeMissingFields(draft: VoiceOrderDraft): VoiceOrderDraft['missingFields'] {
  const missing: VoiceOrderDraft['missingFields'] = [];
  if (!draft.customerName.trim()) missing.push('customerName');
  if (!draft.productName.trim()) missing.push('productName');
  if (draft.totalPrice <= 0) missing.push('totalPrice');
  if (draft.depositAmount <= 0 && !draft.depositExplicitNone) missing.push('depositAmount');
  return missing;
}

export function isVoiceOrderCreationCommand(rawText: string): boolean {
  const lower = normText(rawText.replace(/^ok\s*tro\s*ly[,.\s]*/i, ''));
  return (
    lower.includes('tao don') ||
    lower.includes('len don') ||
    lower.includes('dat don') ||
    lower.includes('chot don') ||
    (lower.includes('ban ') && (lower.includes('cho ') || lower.includes('may ')))
  );
}

export function parseVoiceOrderDraft(
  rawText: string,
  customers: Customer[],
  inventory: InventoryItem[],
  savedBank: BankAccountSaved,
  existingDraft?: VoiceOrderDraft | null
): VoiceOrderDraft | null {
  const text = rawText.replace(/^ok\s*trợ\s*lý[,.\s]*/i, '').trim();
  const lower = normText(text);

  if (!existingDraft && !isVoiceOrderCreationCommand(text)) {
    return null;
  }

  const base: VoiceOrderDraft = existingDraft
    ? { ...existingDraft }
    : {
        id: `draft-${Date.now()}`,
        customerName: '',
        phone: '',
        address: '',
        productName: '',
        totalPrice: 0,
        depositAmount: 0,
        depositExplicitNone: false,
        shippingFee: 0,
        deliveryDate: new Date().toISOString().slice(0, 10),
        missingFields: [],
      };

  // 1. Customer after "cho ..."
  const custMatch = text.match(
    /(?:tạo\s*đơn|lên\s*đơn|đặt\s*đơn|chốt\s*đơn|bán)?\s*(?:cho|khách)\s+([^,\n]+?)(?=(?:\s*,\s*|\s+(?:máy|sản phẩm|giá|cọc|chuyển khoản|tiền mặt|không cọc|giao|bảo hành)\b|$))/i
  );
  if (custMatch?.[1]) {
    const matched = matchCustomerDetails(custMatch[1].trim(), customers);
    base.customerName = matched.name;
    if (matched.phone) base.phone = matched.phone;
    if (matched.address) base.address = matched.address;
  }

  // Phone inside spoken text if any
  const phoneMatch = text.match(/\b(0\d{9,10})\b/);
  if (phoneMatch) {
    base.phone = phoneMatch[1];
  }

  // 2. Machine name after "máy ..."
  const machineMatch = text.match(
    /\bmáy\s+([^,\n]+?)(?=(?:\s*,\s*|\s+(?:giá|cọc|không cọc|chuyển khoản|tiền mặt|giao|còn lại|bảo hành)\b|$))/i
  );
  if (machineMatch?.[1]) {
    let rawMachine = machineMatch[1].trim();
    // Collapse accidental duplicate "máy máy chặt" -> "máy chặt"
    rawMachine = rawMachine.replace(/^máy\s+/i, '').trim();
    const fullMachine = `máy ${rawMachine}`;
    const invHit = inventory.find((item) =>
      normText(item.name).includes(normText(rawMachine)) ||
      normText(fullMachine).includes(normText(item.name))
    );
    base.productName = invHit ? invHit.name : fullMachine;
    if (invHit?.imageUrl) base.productImage = invHit.imageUrl;
    if (invHit && base.totalPrice <= 0 && !lower.includes('gia')) {
      base.totalPrice = invHit.price;
    }
  } else if (existingDraft && existingDraft.missingFields.includes('productName') && !lower.includes('gia') && !lower.includes('coc')) {
    const cleanedReply = text.replace(/^(?:là|lấy|mua)\s+/i, '').trim();
    if (cleanedReply && cleanedReply.length >= 3) {
      base.productName = cleanedReply;
    }
  }

  // 3. Price after "giá ..."
  const priceSegment = text.match(/\bgiá\s+(?:là|bán|khoảng)?\s*([^,\n]+?)(?=(?:\s*,\s*|\s+(?:cọc|không cọc|chuyển khoản|tiền mặt|giao|còn lại|bảo hành|ship)\b|$))/i);
  if (priceSegment?.[1]) {
    const p = parseVietnameseMoneyPhrase(priceSegment[1]);
    if (p > 0) base.totalPrice = p;
  } else if (existingDraft && existingDraft.totalPrice <= 0) {
    // Check if user answered missing price directly like "5 triệu" or "5 triệu, cọc 1 triệu"
    const firstChunk = text.split(',')[0] || text;
    if (!normText(firstChunk).startsWith('coc')) {
      const p = parseVietnameseMoneyPhrase(firstChunk);
      if (p > 0) base.totalPrice = p;
    }
  }

  // 4. Deposit / Không cọc
  if (lower.includes('khong coc') || lower.includes('chua coc')) {
    base.depositAmount = 0;
    base.depositExplicitNone = true;
  } else {
    const depositSegment = text.match(
      /(?:\bcọc(?:\s*trước)?|\bchuyển khoản(?:\s*cọc)?|\btiền mặt(?:\s*cọc)?)\s*([^,\n]+?)(?=(?:\s*,\s*|\s+(?:còn lại|giao|bảo hành|ship)\b|$))/i
    );
    if (depositSegment?.[1]) {
      const d = parseVietnameseMoneyPhrase(depositSegment[1]);
      if (d > 0) {
        base.depositAmount = d;
        base.depositExplicitNone = false;
      }
    } else if (existingDraft && existingDraft.missingFields.includes('depositAmount')) {
      const d = parseVietnameseMoneyPhrase(text);
      if (d > 0) {
        base.depositAmount = d;
        base.depositExplicitNone = false;
      }
    }
  }

  // 5. Deposit method vs Remaining method
  const hasRemainingClause = text.match(/\bcòn\s*lại\s*([^,\n]+)/i);
  if (hasRemainingClause?.[1]) {
    const remNorm = normText(hasRemainingClause[1]);
    if (remNorm.includes('chuyen khoan') || remNorm.includes('ck')) {
      base.remainingMethod = 'transfer';
    } else if (remNorm.includes('cod') || remNorm.includes('thu ho')) {
      base.remainingMethod = 'cod';
    } else if (remNorm.includes('tien mat')) {
      base.remainingMethod = 'cash';
    }
  }

  const beforeRemaining = hasRemainingClause ? text.slice(0, hasRemainingClause.index) : text;
  const beforeRemNorm = normText(beforeRemaining);
  if (
    beforeRemNorm.includes('chuyen khoan') ||
    beforeRemNorm.includes('ck ') ||
    beforeRemNorm.includes('vietcombank') ||
    beforeRemNorm.includes('techcombank') ||
    beforeRemNorm.includes('mb bank')
  ) {
    base.depositMethod = 'transfer';
  } else if (beforeRemNorm.includes('tien mat')) {
    base.depositMethod = 'cash';
  }

  const bankDetected = detectBankFromText(text);
  if (bankDetected) {
    base.bankName = bankDetected.bankName;
  }

  // 6. Delivery date
  const parsedDate = parseVietnameseDeliveryDate(text);
  if (parsedDate) {
    base.deliveryDate = parsedDate.isoDate;
  }

  // 7. Warranty if spoken ("bảo hành 12 tháng")
  const warrantyMatch = text.match(/bảo\s*hành\s*(\d+\s*(?:tháng|năm|ngày))/i);
  if (warrantyMatch?.[1]) {
    base.warranty = warrantyMatch[1].trim();
  }

  base.missingFields = computeMissingFields(base);
  return base;
}

export function applyVoiceDraftEdit(
  rawText: string,
  draft: VoiceOrderDraft,
  customers: Customer[],
  inventory: InventoryItem[]
): { updated: VoiceOrderDraft; summary: string } | null {
  const lower = normText(rawText);
  if (
    !lower.includes('sua') &&
    !lower.includes('doi') &&
    !lower.includes('khong coc')
  ) {
    return null;
  }

  const next: VoiceOrderDraft = { ...draft };
  const changes: string[] = [];

  if (lower.includes('gia')) {
    const p = parseVietnameseMoneyPhrase(rawText);
    if (p > 0) {
      next.totalPrice = p;
      changes.push(`giá mới ${p.toLocaleString('vi-VN')} đ`);
    }
  }

  if (lower.includes('khong coc')) {
    next.depositAmount = 0;
    next.depositExplicitNone = true;
    changes.push('không cọc');
  } else if (lower.includes('coc')) {
    const d = parseVietnameseMoneyPhrase(rawText);
    if (d > 0) {
      next.depositAmount = d;
      next.depositExplicitNone = false;
      changes.push(`tiền cọc ${d.toLocaleString('vi-VN')} đ`);
    }
  }

  if (lower.includes('may ')) {
    const mMatch = rawText.match(/\bmáy\s+([^,\n]+)/i);
    if (mMatch?.[1]) {
      const mName = `máy ${mMatch[1].replace(/^máy\s+/i, '').trim()}`;
      const invHit = inventory.find((i) => normText(i.name).includes(normText(mMatch[1])));
      next.productName = invHit ? invHit.name : mName;
      if (invHit?.imageUrl) next.productImage = invHit.imageUrl;
      changes.push(`máy ${next.productName}`);
    }
  }

  if (lower.includes('khach') || lower.includes('ten')) {
    const kMatch = rawText.match(/(?:thành|là)\s+([^,\n]+)$/i);
    if (kMatch?.[1]) {
      const matched = matchCustomerDetails(kMatch[1], customers);
      next.customerName = matched.name;
      if (matched.phone) next.phone = matched.phone;
      if (matched.address) next.address = matched.address;
      changes.push(`khách ${next.customerName}`);
    }
  }

  const dateParsed = parseVietnameseDeliveryDate(rawText);
  if (dateParsed) {
    next.deliveryDate = dateParsed.isoDate;
    changes.push(`ngày giao ${dateParsed.spokenLabel}`);
  }

  if (lower.includes('con lai')) {
    const rm: RemainingMethod = lower.includes('chuyen khoan')
      ? 'transfer'
      : lower.includes('cod')
        ? 'cod'
        : 'cash';
    next.remainingMethod = rm;
    changes.push(`còn lại ${rm === 'transfer' ? 'chuyển khoản' : rm === 'cod' ? 'COD' : 'tiền mặt'}`);
  }

  if (changes.length === 0) return null;
  next.missingFields = computeMissingFields(next);
  return {
    updated: next,
    summary: `Đã cập nhật ${changes.join(', ')}`,
  };
}

/**
 * Parses incoming Bank or Zalo notification messages for automatic payment / order detection.
 */
export function parseIncomingTransferNotification(
  notif: NotificationItem,
  customers: Customer[]
): ParsedTransferAlert | null {
  const raw = `${notif.sender ? notif.sender + ' ' : ''}${notif.message}`.trim();
  const msgNorm = normText(raw);
  const pkgNorm = (notif.packageName || '').toLowerCase();
  const appNorm = normText(notif.appName || '');

  const isZalo = pkgNorm.includes('zalo') || appNorm.includes('zalo');
  const isMessenger = pkgNorm.includes('facebook.orca') || pkgNorm.includes('messenger') || appNorm.includes('messenger');
  const isBankApp =
    /(?:vcb|vietcombank|mbmobile|techcombank|acb|bidv|vietinbank|vpbank|agribank|tpbank|sacombank|hdbank|momo|zalopay|bank)/i.test(`${pkgNorm} ${appNorm}`) ||
    msgNorm.includes('bien dong so du') || msgNorm.includes('so du tai khoan');

  // Work Assistant only handles explicit deposit / machine-payment transfer intent.
  // Generic notification reading must never enter this parser.
  const hasDepositIntent = /\b(coc may|coc tien may|coc tien mua|coc mua|dat coc|chuyen coc)\b/.test(msgNorm) ||
    (msgNorm.includes('chuyen khoan') && /\b(may may|may chat|may lang|may ep|may go|tui xach|ba lo|giay dep|tien mua may|mua may|tien may)\b/.test(msgNorm));
  if (!hasDepositIntent || (!isZalo && !isMessenger && !isBankApp)) return null;

  let amount = 0;
  // Remove account-number spans first so an STK is never mistaken for the transfer amount.
  const rawWithoutAccount = raw.replace(/(?:so\s+tai\s+khoan|stk|tai\s+khoan)\s*[:#-]?\s*\d{5,20}/ig, ' ');
  const amountMatch = rawWithoutAccount.match(/(?:\+|nhan|cong|chuyen khoan|coc(?:\s+tien)?(?:\s+may|\s+mua)?|ck|tien(?:\s+coc)?(?:\s+(?:mua\s+)?may)?)\s*[:#-]?\s*(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)(?:\s*(vnd|vnđ|đ|dong|trieu|tr|cu|k|nghin|ngan))?/i);
  const moneyWithUnit = rawWithoutAccount.match(/(\d+(?:[.,]\d+)?)\s*(vnd|vnđ|đ|dong|trieu|tr|cu|k|nghin|ngan)\b/i);
  const groupedMoney = rawWithoutAccount.match(/\b\d{1,3}(?:[.,]\d{3})+\b/);
  const selectedMoney = amountMatch?.[1]
    ? `${amountMatch[1]} ${amountMatch[2] || ''}`.trim()
    : moneyWithUnit?.[0] || groupedMoney?.[0] || '';
  if (selectedMoney) amount = parseVietnameseMoneyPhrase(selectedMoney);
  if (amount < 10000) return null;

  let rawCustomer = '';
  const explicitSender = msgNorm.match(/(?:^|\b)(anh|chi|chu|co|ong|ba)\s+([a-z]+(?:\s+[a-z]+){0,3})\s+(?:vua\s+)?(?:chuyen khoan|chuyen tien|dat coc|coc)/i);
  const transferSender = msgNorm.match(/(?:^|\b)([a-z]{2,}(?:\s+[a-z]{2,}){1,3})\s+(?:vua\s+)?(?:chuyen khoan|chuyen tien|dat coc|coc)/i);
  const tuMatch = msgNorm.match(/tu\s+([^,.;\n]+?)(?=\s+(?:noi dung|nd|chuyen|luc|so tai khoan)|$)/i);
  const ndCustomer = msgNorm.match(/(?:nd|noi dung)[:\s]+((?:anh|chi|co|chu)?\s*[a-z]+(?:\s+[a-z]+){0,3})/i);
  rawCustomer = explicitSender?.[2] ? `${explicitSender[1]} ${explicitSender[2]}`.trim()
    : transferSender?.[1]?.trim() || tuMatch?.[1]?.trim() || ndCustomer?.[1]?.trim() || '';
  if (!rawCustomer && notif.sender && !/bien dong|thong bao|zalo|messenger/i.test(normText(notif.sender))) rawCustomer = notif.sender.trim();

  const matched = matchCustomerDetails(rawCustomer || 'Khách hàng', customers);
  const productHint = /\bmay may tru\b/.test(msgNorm) ? 'máy may trụ'
    : /\bmay may\b/.test(msgNorm) ? 'máy may'
    : /\bmay chat\b/.test(msgNorm) ? 'máy chặt'
    : /\bmay lang\b/.test(msgNorm) ? 'máy lạng'
    : /\bmay ep\b/.test(msgNorm) ? 'máy ép'
    : /\bmay go\b/.test(msgNorm) ? 'máy gò'
    : /\btui xach\b/.test(msgNorm) ? 'máy làm túi xách'
    : /\bba lo\b/.test(msgNorm) ? 'máy may ba lô'
    : undefined;
  const bankDetected = detectBankFromText(`${notif.appName} ${raw}`);
  const accountNumber = msgNorm.match(/(?:so\s+tai\s+khoan|stk|tai\s+khoan)\s*[:#-]?\s*(\d{5,20})/i)?.[1];
  const accountOwnerRaw = msgNorm.match(/(?:ten\s+tai\s+khoan|chu\s+tai\s+khoan|account\s+name)\s*[:#-]?\s*([a-z][a-z .'-]{1,48})/i)?.[1]?.trim().replace(/[.,;]+$/, '');
  const accountOwner = accountOwnerRaw ? toVietnameseProperName(accountOwnerRaw) : undefined;

  return {
    id: `tx-${notif.id}`,
    source: isZalo ? 'zalo' : isMessenger ? 'messenger' : 'bank',
    senderRaw: rawCustomer || notif.sender,
    customerName: matched.name || rawCustomer || 'Khách chuyển khoản',
    phone: matched.phone,
    address: matched.address,
    amount,
    bankName: bankDetected?.bankName || (isBankApp ? notif.appName : undefined),
    bankAccountNumber: accountNumber,
    bankAccountOwner: accountOwner,
    productHint,
    noteContent: notif.message,
    notificationId: notif.id,
  };
}
