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
  assert.match(native, /if \(absDx >= 7f \* getResources\(\)\.getDisplayMetrics\(\)\.density && absDx > absDy \* 1\.18f\)/);
  assert.match(native, /document\.addEventListener\('touchmove',[\s\S]*?passive:false/);
});


test('tab swipe is available across all tabs including buttons and links', () => {
  const startBlock = app.slice(app.indexOf('const handleMainTouchStart'), app.indexOf('const handleMainTouchMove'));
  assert.doesNotMatch(startBlock, /input, textarea, select, button/);
  assert.match(app, /const verticalIntent = absY >= 18 && absY >= absX \* 1\.55/);
  assert.match(app, /const horizontalIntent = absX >= TAB_SWIPE_AXIS_DEADZONE_PX/);
  assert.match(app, /const SYSTEM_EDGE_GUARD_PX = 14/);
  assert.match(app, /const TAB_SWIPE_AXIS_SLOPE = 1\.18/);
});

test('native WebView uses matching lower swipe thresholds and diagonal hysteresis', () => {
  assert.match(native, /final float distanceThreshold = width \* 0\.16f/);
  assert.match(native, /velocity > 0\.24f/);
  assert.match(native, /final float edgeGuard = 14f \* density/);
  assert.match(native, /absDy > absDx \* 1\.55f/);
});
