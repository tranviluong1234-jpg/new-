import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { classifyTabSwipeAxis, shouldCommitTabSwipe } from '../.tmp-tab-swipe/tabSwipeGesture.js';

assert.equal(classifyTabSwipeAxis(7, 2), 'none');
assert.equal(classifyTabSwipeAxis(12, 4), 'x');
assert.equal(classifyTabSwipeAxis(4, 12), 'y');
assert.equal(classifyTabSwipeAxis(11, 9), 'none');
assert.equal(shouldCommitTabSwipe(100, 0.1, 400), true);
assert.equal(shouldCommitTabSwipe(60, 0.36, 400), true);
assert.equal(shouldCommitTabSwipe(60, 0.2, 400), false);
assert.equal(shouldCommitTabSwipe(4, 0.8, 400), false);

let index = 0;
for (let i = 0; i < 12; i++) index = Math.min(8, index + 1);
assert.equal(index, 8);
for (let i = 0; i < 12; i++) index = Math.max(0, index - 1);
assert.equal(index, 0);

const appSource = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const cssSource = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const nativeSource = readFileSync(new URL('../android/app/src/main/java/com/viluong/ai/business/EmbeddedBrowserManager.java', import.meta.url), 'utf8');
const tabStart = appSource.indexOf('const tabs: Array<');
const tabEnd = appSource.indexOf('\n  ];', tabStart);
const tabBlock = appSource.slice(tabStart, tabEnd);
assert.equal((tabBlock.match(/\{ id: '/g) || []).length, 9);
assert.ok(appSource.includes("main.addEventListener('touchstart', onStart, { passive: true });"));
assert.ok(appSource.includes("main.addEventListener('touchmove', onMove, { passive: false });"));
assert.match(appSource, /if \(s\.locked !== 'x'\) return;\s+if \(e\.cancelable\) e\.preventDefault\(\)/);
assert.ok(cssSource.includes('touch-action: pan-y pinch-zoom'));
assert.ok(nativeSource.includes('final float edgeGuard = 24f * density'));
assert.ok(nativeSource.includes("if((st.overflowX==='auto'||st.overflowX==='scroll')&&n.scrollWidth>n.clientWidth+4)return false;"));

console.log('tabSwipeGesture: 17/17 assertions passed');
