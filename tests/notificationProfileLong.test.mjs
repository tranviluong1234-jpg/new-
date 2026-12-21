import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const pluginPath = path.join(root, "android/app/src/main/java/com/viluong/ai/business/ViLuongBridgePlugin.java");
const servicePath = path.join(root, "android/app/src/main/java/com/viluong/ai/business/NotificationReaderService.java");
const plugin = fs.readFileSync(pluginPath, "utf8");
const service = fs.readFileSync(servicePath, "utf8");

test("notification event bridge accepts long profile IDs", () => {
  assert.match(
    plugin,
    /boolean readerAllowed,\s*long profileId,\s*String notificationTag,\s*boolean depositDetected,\s*long depositAmount,\s*String depositDedupKey/
  );
});

test("notification reader passes the long profile ID without narrowing conversion", () => {
  assert.match(
    service,
    /emitNotificationEvent\([\s\S]{0,900}?depositDetected \|\| ttsEnabled,\s*notificationProfileId,\s*notificationTag,\s*depositDetected/
  );
  assert.match(service, /long notificationProfileId\s*=/);
});
