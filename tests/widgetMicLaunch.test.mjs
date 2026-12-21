import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const provider = readFileSync(new URL('../android/app/src/main/java/com/viluong/ai/business/WeatherCalendarWidgetProvider.java', import.meta.url), 'utf8');
const receiver = readFileSync(new URL('../android/app/src/main/java/com/viluong/ai/business/WidgetActionReceiver.java', import.meta.url), 'utf8');
const service = readFileSync(new URL('../android/app/src/main/java/com/viluong/ai/business/FloatingBubbleService.java', import.meta.url), 'utf8');
const manifest = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');

test('widget microphone starts FloatingBubbleService directly, not MainActivity', () => {
  const micBlock = provider.slice(provider.indexOf('// Start the native floating assistant directly'), provider.indexOf('Intent nextStyle', provider.indexOf('// Start the native floating assistant directly')));
  assert.match(micBlock, /new Intent\(context, FloatingBubbleService\.class\)/);
  assert.match(micBlock, /PendingIntent\.getService\(/);
  assert.match(micBlock, /ACTION_START_WAKE_SESSION/);
  assert.doesNotMatch(micBlock, /MainActivity\.class|PendingIntent\.getActivity/);
});

test('native bubble service accepts widget trigger and begins listening without opening the app', () => {
  assert.match(service, /if \(ACTION_START_WAKE_SESSION\.equals\(action\)\)/);
  assert.match(service, /beginWakeSessionOnMain\(/);
  assert.match(service, /EXTRA_START_LISTENING/);
  assert.match(service, /intent\.getStringExtra\(EXTRA_TRIGGER\)/);
  assert.match(manifest, /android:name="\.FloatingBubbleService"[\s\S]*?android:exported="false"/);
});

test('legacy widget microphone broadcast also routes to the bubble service', () => {
  const micBlock = receiver.slice(receiver.indexOf('if (WeatherCalendarWidgetProvider.ACTION_MIC'), receiver.indexOf('\n        }', receiver.indexOf('if (WeatherCalendarWidgetProvider.ACTION_MIC')) + 10);
  assert.match(micBlock, /new Intent\(context, FloatingBubbleService\.class\)/);
  assert.doesNotMatch(micBlock, /MainActivity\.class|startActivity\(/);
});
