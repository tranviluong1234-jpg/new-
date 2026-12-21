import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');

test('Android backup writes real files into the ViLuongBUSINESS Backup folder', () => {
  const service = read('../src/services/googleDriveSync.ts');
  const bridge = read('../src/utils/capacitorBridge.ts');
  const java = read('../android/app/src/main/java/com/viluong/ai/business/ViLuongBridgePlugin.java');
  assert.match(service, /await downloadBackupEntryToDisk\(localRes\.entry\)/);
  assert.match(service, /relativePath = 'ViLuongBUSINESS\/Backup'/);
  assert.match(bridge, /relativePath\?: string/);
  assert.match(java, /String targetRelativePath = Environment\.DIRECTORY_DOWNLOADS \+ \"\/\" \+ relativeDirectory/);
});

test('Android JSON and CSV exports await native file save and report failures', () => {
  const service = read('../src/services/googleDriveSync.ts');
  const panel = read('../src/components/GoogleDriveSyncPanel.tsx');
  assert.match(service, /return await nativeSaveBinaryFileToDevice\(\{ fileName, base64, mimeType, relativePath \}\)/);
  assert.match(panel, /await downloadLocalExport\('json'\)/);
  assert.match(panel, /await downloadLocalExport\('csv'\)/);
  assert.match(panel, /Xuất JSON thất bại/);
});

test('Backup modal close button remains interactive and backdrop can dismiss it', () => {
  const panel = read('../src/components/GoogleDriveSyncPanel.tsx');
  const css = read('../src/index.css');
  assert.match(panel, /onClick=\{\(event\) => \{ event\.preventDefault\(\); event\.stopPropagation\(\); setShowFilesModal\(false\); \}\}/);
  assert.match(panel, /event\.target === event\.currentTarget/);
  assert.match(css, /body\.vl-video-portal-active > #root \{\s*pointer-events: auto !important;/);
  assert.match(css, /body\.vl-video-immersive > #root \{\s*pointer-events: auto !important;/);
});


test('large Android exports use asynchronous FileReader conversion so the WebView stays responsive', () => {
  const service = read('../src/services/googleDriveSync.ts');
  assert.match(service, /function blobToBase64Async\(blob: Blob\)/);
  assert.match(service, /reader\.readAsDataURL\(blob\)/);
  assert.match(service, /await blobToBase64Async\(new Blob\(\[content\]/);
  assert.doesNotMatch(service, /String\.fromCharCode\(\.\.\.bytes\.subarray/);
});

test('backup file list modal and Close control explicitly accept pointer/touch input', () => {
  const panel = read('../src/components/GoogleDriveSyncPanel.tsx');
  assert.match(panel, /z-\[2147483000\] pointer-events-auto/);
  assert.match(panel, /aria-label="Đóng danh sách file sao lưu"/);
  assert.match(panel, /touch-manipulation/);
});
