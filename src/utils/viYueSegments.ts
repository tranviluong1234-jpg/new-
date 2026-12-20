export type ViYueSegment = { text: string; lang: 'vi-VN' | 'yue-HK' };

/** Han script is Cantonese; Vietnamese, digits, amounts and units stay vi-VN. */
export function splitViYue(rawText: string): ViYueSegment[] {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!text) return [];
  const out: ViYueSegment[] = [];
  const isHan = (ch: string) => /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u.test(ch);
  let current = '';
  let currentLang: ViYueSegment['lang'] | null = null;
  const flush = () => {
    const value = current.trim();
    if (value) {
      const last = out[out.length - 1];
      if (last && last.lang === currentLang) last.text += value;
      else out.push({ text: value, lang: currentLang || 'vi-VN' });
    }
    current = '';
  };
  for (const ch of Array.from(text)) {
    const lang: ViYueSegment['lang'] = isHan(ch) ? 'yue-HK' : 'vi-VN';
    if (currentLang !== null && lang !== currentLang) flush();
    currentLang = lang;
    current += ch;
  }
  flush();
  return out;
}

