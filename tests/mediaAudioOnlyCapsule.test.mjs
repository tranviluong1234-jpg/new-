import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const store = readFileSync(new URL('../src/services/mediaPlayerStore.ts', import.meta.url), 'utf8');
const capsule = readFileSync(new URL('../src/components/LiquidMediaPlayer.tsx', import.meta.url), 'utf8');
const web = readFileSync(new URL('../src/components/TabWeb.tsx', import.meta.url), 'utf8');

test('media store exposes a shared audio-only state without stopping playback', () => {
  assert.match(store, /audioOnlyMode: boolean/);
  assert.match(store, /export function setAudioOnlyMode\(enabled: boolean\)/);
  const setter = store.slice(store.indexOf('export function setAudioOnlyMode'), store.indexOf('export function toggleVideoExpanded'));
  assert.doesNotMatch(setter, /stopMusic|stopVideo|pauseMusic|pauseVideo/);
});

test('top media capsule offers headphone mode and remains visible on Web tab', () => {
  assert.match(capsule, /Headphones/);
  assert.match(capsule, /setAudioOnlyMode\(true\)/);
  assert.match(capsule, /const hideFloatingInWebTab = false/);
  assert.match(capsule, /Khôi phục trình phát media/);
  assert.match(capsule, /z-\[2147483647\]/);
  assert.match(capsule, /aria-label="Chỉ nghe âm thanh"/);
});

test('video audio-only mode keeps the iframe mounted off-screen instead of unmounting it', () => {
  assert.match(web, /playerState\.audioOnlyMode/);
  assert.match(web, /videoYtHostRef\.current/);
  assert.match(web, /section\.style\.left = '-10000px'/);
  assert.doesNotMatch(web, /audioOnlyMode[\s\S]{0,300}display\s*=\s*'none'/);
});
