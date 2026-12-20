# VĨ LƯƠNG BUSINESS – Final source package audit

- applicationId / namespace: com.viluong.ai.business (preserved)
- Wake word default: "ok trợ lý" (preserved)
- AudioCoordinator / KWS: not edited in this final merge pass.
- Assistant independent volume: no change intended.

## Static checks performed
- Parsed all 34 Android resource/manifest XML files: PASS.
- Parsed .github/workflows/build-apk.yml as YAML: PASS.
- Confirmed package.json scripts and Capacitor Android dependency (^9.1.0).
- Confirmed Android build configuration targets Java 21, compileSdk 37, targetSdk 37, minSdk 26, Gradle wrapper 9.8.2, Android build-tools 36.0.0 in workflow.
- Confirmed android/app/google-services.json exists in this source tree; workflow validates package com.viluong.ai.business and requires a Web OAuth client.
- Confirmed key implementation markers for NOTIFY_READ_ONLY, WORK_ASSISTANT_CONFIRM, NativeMusicPlaybackService, Open-Meteo, Overpass and Contacts applyBatch.

## Important merge limitation
The three working branches were based on the same ZIP but have overlapping edits. A three-way merge was attempted. Non-conflicting changes from the map/widget/video branch were integrated. Three overlapping files retained the Work Assistant branch version pending manual reconciliation:
- android/app/src/main/java/com/viluong/ai/business/NotificationReaderService.java
- src/App.tsx
- src/components/FloatingAssistantBubble.tsx
This means this ZIP is a consolidated source candidate, not a fully verified merge of every branch's final edits. In particular, inspect those three files against the map/widget/video branch before treating the package as a release baseline.

## Build status
A full TypeScript build, Capacitor sync, Gradle assemble, manifest merge and APK build could not be run in this environment: Bun is unavailable, node_modules is absent, ANDROID_HOME/ANDROID_SDK_ROOT are unset, and no Android SDK is installed. Java 21 and Node 22 are present. Therefore GitHub Actions success is NOT verified. The workflow requires the real Firebase Android config and valid Firebase web configuration; Android release signing additionally depends on configured keystore secrets and matching certificate fingerprint.

## Not device-tested
No live HONOR/MagicOS tests were run for microphone 10-second window, TTS arbitration, music continuity, widgets, app-clone profiles, contact writes, live weather, map network, or fullscreen video.
