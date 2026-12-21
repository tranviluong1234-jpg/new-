import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/components/TabWeb.tsx', import.meta.url), 'utf8');

test('YouTube iframe API is configured for external JavaScript controls', () => {
  assert.match(source, /enablejsapi:\s*1/);
  assert.match(source, /controls:\s*0/);
  assert.match(source, /seekVideoTo\(Number\(event\.target\.value\)\)/);
});

test('video position and duration are refreshed from the IFrame API', () => {
  assert.match(source, /getCurrentTime\(\)/);
  assert.match(source, /getDuration\(\)/);
  assert.match(source, /},\s*450\)/);
  assert.match(source, /currentTimeSec:\s*cur/);
  assert.match(source, /durationSec:\s*Number\.isFinite\(dur\)/);
});

test('fullscreen player has an external seek timeline above the gesture shield', () => {
  assert.match(source, /data-vl-video-seek="true"/);
  assert.match(source, /z-\[2147483004\]/);
  assert.match(source, /onPointerDown=\{\(event\)\s*=>\s*\{\s*event\.stopPropagation\(\)/);
  assert.match(source, /aria-label="Tua tiến trình video toàn màn hình"/);
});

test('previous and next controls are disabled at playlist boundaries', () => {
  assert.match(source, /disabled=\{!hasMultipleVideo \|\| video\.currentIndex <= 0\}/);
  assert.match(source, /disabled=\{!hasMultipleVideo \|\| video\.currentIndex >= video\.queue\.length - 1\}/);
  assert.match(source, /data-vl-video-action="previous"/);
  assert.match(source, /data-vl-video-action="next"/);
});

test('fullscreen controls are not interactive while hidden', () => {
  assert.match(source, /videoControlsVisible \? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'/);
});

test('nullable YouTube duration is normalized before range input arithmetic', () => {
  assert.match(source, /const videoDurationSec = video\.durationSec \?\? 0/);
  assert.match(source, /value=\{videoDurationSec > 0[\s\S]*?videoDurationSec\)/);
  assert.match(source, /disabled=\{videoDurationSec <= 0\}/);
  assert.doesNotMatch(source, /value=\{video\.durationSec > 0/);
});
