import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const audio = readFileSync(new URL('../android/app/src/main/java/com/viluong/ai/business/AudioCoordinator.java', import.meta.url), 'utf8');

test('command microphone waits while native or JS TTS is still speaking', () => {
  assert.match(audio, /if \(nativeTtsSpeaking \|\| jsTtsSpeaking\)/);
  assert.match(audio, /mic_handoff_wait_tts/);
});

test('command microphone waits for the post-TTS echo cooldown before SpeechRecognizer starts', () => {
  assert.match(audio, /long remainingTtsCooldown = POST_TTS_ECHO_COOLDOWN_MS - elapsedSinceTtsEnd/);
  assert.match(audio, /mic_handoff_wait_echo_cooldown/);
  const start = audio.indexOf('activeRecognizer.startListening(recIntent)');
  const gate = audio.indexOf('long remainingTtsCooldown');
  assert.ok(gate >= 0 && start > gate, 'TTS handoff gate must run before SpeechRecognizer.startListening');
});

test('microphone handoff no longer force-stops an active acknowledgement', () => {
  const start = audio.indexOf('private void startCommandRecognitionInternal(');
  const end = audio.indexOf('public void stopCommandRecognition()', start);
  const block = audio.slice(start, end);
  assert.doesNotMatch(block, /stopCurrentUtteranceOnlyOnMain\(\)/);
  assert.match(block, /tts_handoff_ready/);
});


test('native assistant TTS uses the known-audible Android output route and app-level volume', () => {
  assert.match(audio, /\.setUsage\(AudioAttributes\.USAGE_MEDIA\)/);
  assert.match(audio, /params\.putInt\(TextToSpeech\.Engine\.KEY_PARAM_STREAM, AudioManager\.STREAM_MUSIC\)/);
  assert.match(audio, /params\.putFloat\(TextToSpeech\.Engine\.KEY_PARAM_VOLUME, liveVol01\)/);
  assert.doesNotMatch(audio, /AudioManager\.STREAM_ACCESSIBILITY/);
  assert.doesNotMatch(audio, /AudioAttributes\.USAGE_ASSISTANT/);
});
