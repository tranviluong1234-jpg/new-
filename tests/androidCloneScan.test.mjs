import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();
const javaRoot = path.join(root, 'android/app/src/main/java/com/viluong/ai/business');
const read = (name) => fs.readFileSync(path.join(javaRoot, name), 'utf8');
const helper = read('AndroidUserProfileCompat.java');
const bridge = read('ViLuongBridgePlugin.java');
const reader = read('NotificationReaderService.java');
const iconCache = read('MonitoredAppIconCache.java');

test('profile identity uses stable UserManager serial, never UserHandle hashCode', () => {
  assert.match(helper, /getSerialNumberForUser\(user\)/);
  assert.match(helper, /getCurrentProfileId\(Context context\)/);
  assert.match(helper, /user\.equals\(Process\.myUserHandle\(\)\)/);
  assert.match(helper, /return -2L - userId/);
  assert.doesNotMatch(helper, /user\.hashCode\(\)/);
  assert.doesNotMatch(helper, /\.getIdentifier\(/);
});

test('scanner merges LauncherApps and UserManager associated profiles', () => {
  assert.match(bridge, /userManager\.getUserProfiles\(\)/);
  assert.match(bridge, /launcherApps\.getProfiles\(\)/);
  assert.match(bridge, /profileSet\.addAll\(associated\)/);
  assert.match(bridge, /profileSet\.addAll\(launcherProfiles\)/);
  assert.match(bridge, /AndroidUserProfileCompat\.getProfileId\(ctx, profile, currentProfileId\)/);
});

test('scanner falls back to profile-bound PackageManager and preserves profile identity', () => {
  assert.match(helper, /createContextAsUser\(Context context, UserHandle user\)/);
  assert.match(bridge, /AndroidUserProfileCompat\.createContextAsUser\(ctx, profile\)/);
  assert.match(bridge, /profilePm\.getInstalledApplications\(PackageManager\.GET_META_DATA\)/);
  assert.match(bridge, /Map<String, PackageManager> profilePackageManagerMap/);
  assert.match(bridge, /appPm\.getApplicationLabel\(appInfo\)/);
  assert.match(bridge, /profileId \+ ":" \+ profileApp\.packageName/);
});

test('notification listener learns clone source before read filters and uses stable profile identity', () => {
  assert.match(reader, /AndroidUserProfileCompat\.getProfileId\(this, sbn\.getUser\(\)/);
  assert.match(reader, /learnNotificationSourceApp\(sbn, pkg\)/);
  assert.match(reader, /long profileId = AndroidUserProfileCompat\.getProfileId\(this, user, currentProfileId\)/);
  assert.match(reader, /learned\.put\("profileId", profileId\)/);
  assert.match(reader, /long notificationProfileId/);
});

test('icon cache keys distinguish profile serials using long IDs', () => {
  assert.match(iconCache, /long profileId/);
  assert.match(iconCache, /sha256\(profileId \+ "\|" \+ packageName/);
});

test('native app scan exposes profile coverage and does not claim hidden App Twin was scanned', () => {
  assert.ok(bridge.includes('LauncherApps trả về ') && bridge.includes('ứng dụng có biểu tượng khởi chạy'));
  assert.match(bridge, /App Twin bị ROM ẩn chỉ xuất hiện sau khi phát sinh thông báo/);
});
