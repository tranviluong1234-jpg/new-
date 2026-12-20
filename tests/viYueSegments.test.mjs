import assert from 'node:assert/strict';
import { splitViYue } from '../.tmp-vi-yue/viYueSegments.js';

const cases = [
  {
    input: 'Anh đã nhận cọc 5.500.000đ, 多謝晒！',
    expected: [
      { text: 'Anh đã nhận cọc 5.500.000đ,', lang: 'vi-VN' },
      { text: '多謝晒', lang: 'yue-HK' },
      { text: '！', lang: 'vi-VN' },
    ],
  },
  {
    input: 'Cọc 2,500,000 VND 你好 khách nhé',
    expected: [
      { text: 'Cọc 2,500,000 VND', lang: 'vi-VN' },
      { text: '你好', lang: 'yue-HK' },
      { text: 'khách nhé', lang: 'vi-VN' },
    ],
  },
  {
    input: '收到訂金 HKD 300',
    expected: [
      { text: '收到訂金', lang: 'yue-HK' },
      { text: 'HKD 300', lang: 'vi-VN' },
    ],
  },
];
for (const item of cases) assert.deepEqual(splitViYue(item.input), item.expected);
assert.deepEqual(splitViYue(''), []);
console.log('viYueSegments: 4/4 passed');
