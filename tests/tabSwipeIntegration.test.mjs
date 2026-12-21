import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const native = readFileSync(new URL('../android/app/src/main/java/com/viluong/ai/business/EmbeddedBrowserManager.java', import.meta.url), 'utf8');
const browser = readFileSync(new URL('../src/components/AssistantMiniBrowser.tsx', import.meta.url), 'utf8');

test('all nine bottom tabs stay visible during ordinary Web scrolling', () => {
  assert.doesNotMatch(app, /handleWebContentScroll|webNavIdleTimerRef|setWebNavHidden\(true\)/);
  assert.match(app, /keyboardOffset > 100 \|\| tabSwipeNavHidden/);
  assert.match(app, /bottomNavHidden=\{false\}/);
});

test('bottom navigation is hidden only for a committed native Web tab transition and restored', () => {
  assert.match(app, /setTabSwipeNavHidden\(true\)/);
  assert.match(app, /setTabSwipeNavHidden\(false\)/);
  assert.match(app, /tabSwipeNavTimerRef\.current = window\.setTimeout/);
});

test('native WebView does not asynchronously overwrite the touch target at ACTION_DOWN', () => {
  const downHandler = native.slice(native.indexOf('if (action == MotionEvent.ACTION_DOWN)'), native.indexOf('} else if (action == MotionEvent.ACTION_MOVE'));
  assert.doesNotMatch(downHandler, /evaluateJavascript\(/);
  assert.match(native, /document\.addEventListener\('touchstart',function\(e\)/);
});

test('embedded browser allows tab swipes over links while protecting controls and horizontal scrollers', () => {
  assert.match(native, /input,textarea,select,\[type=range\]/);
  assert.doesNotMatch(native, /closest\('a,button,input/);
  assert.match(native, /video,audio,iframe/);
  assert.match(native, /overflowX==='auto'\|\|st\.overflowX==='scroll'/);
  assert.doesNotMatch(browser, /<section[\s\S]{0,180}data-no-tab-swipe="true"/);
  assert.match(native, /if \(absDx > absDy \* 1\.25f\)/);
  assert.match(native, /document\.addEventListener\('touchmove',[\s\S]*?passive:false/);
});
