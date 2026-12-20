import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDepositDedupKey,
  detectDepositNotification,
  extractDepositAmount,
  normalizeDepositText,
} from '../src/services/depositNotificationParser.ts';

const fixedTime = '2026-12-21T03:00:00+07:00';

test('normalizes Vietnamese accents without changing amount punctuation', () => {
  assert.equal(normalizeDepositText('Đã nhận tiền đặt cọc'), 'da nhan tien dat coc');
  assert.equal(extractDepositAmount('Số tiền +5.500.000 VND'), 5_500_000);
});

test('detects bank credit with dot thousands grouping', () => {
  const result = detectDepositNotification({
    profileId: '0', packageName: 'com.sacombank.ewallet', appName: 'Sacombank Pay',
    sender: 'Biến động số dư', message: 'TK 123456789 +5.500.000 VND. Nội dung: CỌC MÁY MAY', timestamp: fixedTime,
  });
  assert.ok(result);
  assert.equal(result.amount, 5_500_000);
  assert.equal(result.explicitDepositKeyword, true);
});

test('detects Zalo deposit using decimal comma and million suffix', () => {
  const result = detectDepositNotification({
    profileId: '0', packageName: 'com.zing.zalo', appName: 'Zalo', sender: 'Anh Minh',
    message: 'Em đã nhận 5,5 triệu, tiền cọc máy may', timestamp: fixedTime,
  });
  assert.ok(result);
  assert.equal(result.amount, 5_500_000);
});

test('detects Messenger CK deposit with tr suffix', () => {
  const result = detectDepositNotification({
    packageName: 'com.facebook.orca', appName: 'Messenger', sender: 'Chị Lan',
    message: 'CK cọc máy chặt 2tr', timestamp: fixedTime,
  });
  assert.ok(result);
  assert.equal(result.amount, 2_000_000);
});

test('detects Zalo Clone deposit with k suffix', () => {
  const result = detectDepositNotification({
    profileId: '10', packageName: 'com.zing.zalo.clone', appName: 'Zalo Clone', sender: 'Anh Tuấn',
    message: 'Anh CK 750k để cọc máy ép', timestamp: fixedTime,
  });
  assert.ok(result);
  assert.equal(result.amount, 750_000);
});

test('detects comma grouped bank credit', () => {
  const result = detectDepositNotification({
    packageName: 'com.vpbank.neo', appName: 'VPBank NEO', sender: 'Biến động số dư',
    message: 'Ghi có +1,200,000 VND', timestamp: fixedTime,
  });
  assert.ok(result);
  assert.equal(result.amount, 1_200_000);
});

test('chooses transaction amount, not larger available balance', () => {
  const result = detectDepositNotification({
    packageName: 'com.sacombank.ewallet', appName: 'Sacombank Pay', sender: 'Biến động số dư',
    message: 'TK 123456789. Ghi có +5.500.000 VND. Số dư khả dụng: 8.500.000 VND', timestamp: fixedTime,
  });
  assert.ok(result);
  assert.equal(result.amount, 5_500_000);
});

test('rejects outgoing ATM withdrawal without deposit intent', () => {
  const result = detectDepositNotification({
    packageName: 'com.sacombank.ewallet', appName: 'Sacombank Pay', sender: 'Thông báo',
    message: 'Rút tiền ATM 5.500.000 VND', timestamp: fixedTime,
  });
  assert.equal(result, null);
});

test('rejects ordinary chat containing a price but no transfer/deposit signal', () => {
  const result = detectDepositNotification({
    packageName: 'com.zing.zalo', appName: 'Zalo', sender: 'Anh Minh',
    message: 'Cái máy này giá 5.500.000đ nhé', timestamp: fixedTime,
  });
  assert.equal(result, null);
});

test('dedup key stable for same profile and message, but independent across cloned profiles', () => {
  const base = { packageName: 'com.zing.zalo', sender: 'Anh Minh', message: 'Em đã nhận 5,5 triệu tiền cọc máy', timestamp: fixedTime };
  assert.equal(buildDepositDedupKey({ ...base, profileId: '0' }, 5_500_000), buildDepositDedupKey({ ...base, profileId: '0' }, 5_500_000));
  assert.notEqual(buildDepositDedupKey({ ...base, profileId: '0' }, 5_500_000), buildDepositDedupKey({ ...base, profileId: '10' }, 5_500_000));
});


test('dedup key separates identical deposit notifications outside the two-minute update window', () => {
  const base = {
    packageName: 'com.sacombank.ewallet', appName: 'Sacombank Pay', sender: 'Biến động số dư',
    message: 'Ghi có +1.000.000 VND, nội dung cọc máy may', timestamp: fixedTime,
  };
  const first = detectDepositNotification(base);
  const sameEvent = detectDepositNotification({ ...base, id: 'updated-notification' });
  const laterEvent = detectDepositNotification({ ...base, timestamp: '2026-12-21T04:00:00+07:00' });
  assert.ok(first && sameEvent && laterEvent);
  assert.equal(first.dedupKey, sameEvent.dedupKey);
  assert.notEqual(first.dedupKey, laterEvent.dedupKey);
});

test('detects generic incoming money phrase from bank notification', () => {
  const result = detectDepositNotification({
    packageName: 'com.vietcombank', appName: 'VCB Digibank', sender: 'Thông báo',
    message: 'Bạn vừa nhận tiền 3.000.000đ. Nội dung: chuyển khoản cọc máy may', timestamp: fixedTime,
  });
  assert.ok(result);
  assert.equal(result.amount, 3_000_000);
});

test('detects standalone đặt cọc wording with decimal comma', () => {
  const result = detectDepositNotification({
    packageName: 'com.zing.zalo', appName: 'Zalo', sender: 'Chị Hạnh',
    message: 'Em gửi đặt cọc 2,5 triệu cho máy may 2 kim', timestamp: fixedTime,
  });
  assert.ok(result);
  assert.equal(result.amount, 2_500_000);
});

test('does not take account number or available balance as deposit amount', () => {
  const result = detectDepositNotification({
    packageName: 'com.sacombank.ewallet', appName: 'Sacombank Pay', sender: 'Biến động số dư',
    message: 'STK: 012345678901. Nhận tiền +850.000 VND. Số dư mới: 12.500.000 VND', timestamp: fixedTime,
  });
  assert.ok(result);
  assert.equal(result.amount, 850_000);
});


test('does not mistake abbreviated SD balance for transaction amount', () => {
  const result = detectDepositNotification({
    packageName: 'com.sacombank.ewallet', appName: 'Sacombank Pay', sender: 'Biến động số dư',
    message: 'GD: +550.000 VND; Nội dung: CK cọc máy may; SD: 15.500.000 VND', timestamp: fixedTime,
  });
  assert.ok(result);
  assert.equal(result.amount, 550_000);
});

test('rejects refund of an earlier deposit instead of creating a new deposit draft', () => {
  const result = detectDepositNotification({
    packageName: 'com.sacombank.ewallet', appName: 'Sacombank Pay', sender: 'Thông báo',
    message: 'Hoàn tiền cọc +2.000.000 VND', timestamp: fixedTime,
  });
  assert.equal(result, null);
});
