package com.viluong.ai.business;

import android.Manifest;
import android.app.KeyguardManager;
import android.app.SearchManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;

public class MainActivity extends BridgeActivity {
    public static final String EXTRA_LOCK_SCREEN_WAKE = "vl_lock_screen_wake";
    public static final String EXTRA_WAKE_WORD_DETECTED = "vl_wake_word_detected";
    public static final String EXTRA_WAKE_REMAINDER = "vl_wake_remainder";
    public static final String EXTRA_ASSISTANT_TRIGGER = "vl_assistant_trigger";
    public static final String EXTRA_OPEN_ASSISTANT_VOICE = "open_assistant_voice";
    public static final String EXTRA_VOICE_LISTEN = "voice_listen";
    public static final String EXTRA_SKIP_AUTO_LISTEN = "vl_skip_auto_listen";
    public static final String EXTRA_PENDING_VOICE_COMMAND = "vl_pending_voice_command";
    public static final String EXTRA_WAKE_SESSION_ID = "vl_wake_session_id";

    private static final String PREFS_SYSTEM_BARS = "viluong_system_bars";
    private static final String KEY_STATUS_BAR_COLOR = "status_bar_color";
    private static final String KEY_NAV_BAR_COLOR = "nav_bar_color";
    private static final String KEY_DARK_ICONS = "dark_icons";
    private static final String DEFAULT_STATUS_BAR_HEX = "#EDE9FE";
    private static final String DEFAULT_NAV_BAR_HEX = "#F0F9FF";

    private Float originalVideoWindowBrightness = null;
    private Integer originalVideoDecorFlags = null;
    private Integer originalVideoCutoutMode = null;
    private Integer originalVideoStatusBarColor = null;
    private Integer originalVideoNavigationBarColor = null;
    private Drawable originalVideoDecorBackground = null;
    private boolean originalVideoDecorBackgroundCaptured = false;
    private volatile boolean immersiveVideoModeActive = false;

    private final Handler uiHandler = new Handler(Looper.getMainLooper());
    private final Runnable pendingStartServiceRunnable = this::startForegroundServiceOnlyIfMicGranted;

    public void setImmersiveVideoMode(boolean enabled) {
        runOnUiThread(() -> {
            try {
                Window window = getWindow();
                if (window == null) return;
                View decor = window.getDecorView();
                WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decor);
                if (enabled) {
                    immersiveVideoModeActive = true;
                    View contentView = findViewById(android.R.id.content);
                    if (contentView != null) {
                        contentView.setPadding(0, 0, 0, 0);
                        ViewCompat.requestApplyInsets(contentView);
                    }
                    if (originalVideoDecorFlags == null) originalVideoDecorFlags = decor.getSystemUiVisibility();
                    if (originalVideoStatusBarColor == null) originalVideoStatusBarColor = window.getStatusBarColor();
                    if (originalVideoNavigationBarColor == null) originalVideoNavigationBarColor = window.getNavigationBarColor();
                    if (!originalVideoDecorBackgroundCaptured) { originalVideoDecorBackground = decor.getBackground(); originalVideoDecorBackgroundCaptured = true; }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && originalVideoCutoutMode == null) {
                        originalVideoCutoutMode = window.getAttributes().layoutInDisplayCutoutMode;
                    }
                    WindowCompat.setDecorFitsSystemWindows(window, false);
                    window.setStatusBarColor(Color.BLACK);
                    window.setNavigationBarColor(Color.BLACK);
                    decor.setBackgroundColor(Color.BLACK);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        WindowManager.LayoutParams params = window.getAttributes();
                        params.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                        window.setAttributes(params);
                    }
                    decor.setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    );
                    if (controller != null) {
                        controller.hide(WindowInsetsCompat.Type.statusBars() | WindowInsetsCompat.Type.navigationBars());
                        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                    }
                } else {
                    if (controller != null) controller.show(WindowInsetsCompat.Type.statusBars() | WindowInsetsCompat.Type.navigationBars());
                    decor.setSystemUiVisibility(originalVideoDecorFlags != null ? originalVideoDecorFlags : View.SYSTEM_UI_FLAG_VISIBLE);
                    // MainActivity uses edge-to-edge layout outside fullscreen too.
                    WindowCompat.setDecorFitsSystemWindows(window, false);
                    if (originalVideoStatusBarColor != null) window.setStatusBarColor(originalVideoStatusBarColor);
                    if (originalVideoNavigationBarColor != null) window.setNavigationBarColor(originalVideoNavigationBarColor);
                    if (originalVideoDecorBackgroundCaptured) decor.setBackground(originalVideoDecorBackground);
                    immersiveVideoModeActive = false;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && originalVideoCutoutMode != null) {
                        WindowManager.LayoutParams params = window.getAttributes();
                        params.layoutInDisplayCutoutMode = originalVideoCutoutMode;
                        window.setAttributes(params);
                    }
                    originalVideoDecorFlags = null;
                    originalVideoCutoutMode = null;
                    originalVideoStatusBarColor = null;
                    originalVideoNavigationBarColor = null;
                    originalVideoDecorBackground = null;
                    originalVideoDecorBackgroundCaptured = false;
                    View contentView = findViewById(android.R.id.content);
                    if (contentView != null) ViewCompat.requestApplyInsets(contentView);
                }
            } catch (Throwable error) {
                android.util.Log.w("ViLuongVideo", "Could not update immersive video mode", error);
            }
        });
    }

    /** Lock landscape for the in-app fullscreen video controls, or restore sensor orientation. */
    public void setVideoOrientationMode(String mode) {
        runOnUiThread(() -> {
            try {
                setRequestedOrientation("landscape".equalsIgnoreCase(mode)
                    ? ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
                    : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
            } catch (Throwable ignored) {
            }
        });
    }

    public int getVideoScreenBrightnessPercent() {
        try {
            Window window = getWindow();
            if (window != null) {
                float value = window.getAttributes().screenBrightness;
                if (value >= 0f) return Math.max(1, Math.min(100, Math.round(value * 100f)));
            }
            int systemValue = android.provider.Settings.System.getInt(
                getContentResolver(), android.provider.Settings.System.SCREEN_BRIGHTNESS, 255
            );
            return Math.max(1, Math.min(100, Math.round(systemValue * 100f / 255f)));
        } catch (Throwable ignored) { return 100; }
    }

    public void setVideoScreenBrightnessPercent(int percent) {
        runOnUiThread(() -> {
            try {
                Window window = getWindow();
                if (window == null) return;
                WindowManager.LayoutParams params = window.getAttributes();
                if (originalVideoWindowBrightness == null) originalVideoWindowBrightness = params.screenBrightness;
                params.screenBrightness = Math.max(1, Math.min(100, percent)) / 100f;
                window.setAttributes(params);
            } catch (Throwable ignored) { }
        });
    }

    public void restoreVideoScreenBrightness() {
        runOnUiThread(() -> {
            try {
                Window window = getWindow();
                if (window == null || originalVideoWindowBrightness == null) return;
                WindowManager.LayoutParams params = window.getAttributes();
                params.screenBrightness = originalVideoWindowBrightness;
                window.setAttributes(params);
                originalVideoWindowBrightness = null;
            } catch (Throwable ignored) { }
        });
    }

    public void setLockScreenOverlayActive(boolean active) {
        runOnUiThread(() -> {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                    setShowWhenLocked(active);
                    setTurnScreenOn(active);
                } else {
                    Window w = getWindow();
                    if (w != null) {
                        if (active) {
                            w.addFlags(
                                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                            );
                        } else {
                            w.clearFlags(
                                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                            );
                        }
                    }
                }
            } catch (Exception ignored) {
            }
        });
    }

    private int parseSafeColor(String hex, String fallbackHex) {
        try {
            if (hex != null && !hex.trim().isEmpty()) {
                return Color.parseColor(hex.trim());
            }
        } catch (Exception ignored) {
        }
        return Color.parseColor(fallbackHex);
    }

    public void applySystemBarAppearance(
        String statusBarHex,
        String navBarHex,
        boolean darkIcons,
        boolean persist
    ) {
        if (persist) {
            try {
                SharedPreferences prefs = getSharedPreferences(PREFS_SYSTEM_BARS, MODE_PRIVATE);
                prefs.edit()
                    .putString(KEY_STATUS_BAR_COLOR, statusBarHex != null ? statusBarHex : DEFAULT_STATUS_BAR_HEX)
                    .putString(KEY_NAV_BAR_COLOR, navBarHex != null ? navBarHex : DEFAULT_NAV_BAR_HEX)
                    .putBoolean(KEY_DARK_ICONS, darkIcons)
                    .apply();
            } catch (Exception ignored) {
            }
        }

        final int statusColor = parseSafeColor(statusBarHex, DEFAULT_STATUS_BAR_HEX);
        final int navColor = parseSafeColor(navBarHex, DEFAULT_NAV_BAR_HEX);

        runOnUiThread(() -> {
            try {
                Window window = getWindow();
                if (window == null) return;
                WindowCompat.setDecorFitsSystemWindows(window, false);
                window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
                window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
                window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
                window.setStatusBarColor(statusColor);
                window.setNavigationBarColor(navColor);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    window.setStatusBarContrastEnforced(false);
                    window.setNavigationBarContrastEnforced(false);
                }

                View decorView = window.getDecorView();
                GradientDrawable bgDrawable = new GradientDrawable(
                    GradientDrawable.Orientation.TOP_BOTTOM,
                    new int[] { statusColor, navColor }
                );
                decorView.setBackground(bgDrawable);

                WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
                if (controller != null) {
                    controller.setAppearanceLightStatusBars(darkIcons);
                    controller.setAppearanceLightNavigationBars(darkIcons);
                }

                View contentView = findViewById(android.R.id.content);
                if (contentView != null) {
                    contentView.setBackgroundColor(Color.TRANSPARENT);
                }
            } catch (Exception ignored) {
            }
        });
    }

    private void reapplySavedSystemBarAppearance() {
        try {
            SharedPreferences prefs = getSharedPreferences(PREFS_SYSTEM_BARS, MODE_PRIVATE);
            String statusHex = prefs.getString(KEY_STATUS_BAR_COLOR, DEFAULT_STATUS_BAR_HEX);
            String navHex = prefs.getString(KEY_NAV_BAR_COLOR, DEFAULT_NAV_BAR_HEX);
            boolean darkIcons = prefs.getBoolean(KEY_DARK_ICONS, true);
            applySystemBarAppearance(statusHex, navHex, darkIcons, false);
        } catch (Exception ignored) {
        }
    }

    private void configureRealSystemBars() {
        try {
            Window window = getWindow();
            if (window == null) return;
            WindowCompat.setDecorFitsSystemWindows(window, false);
            reapplySavedSystemBarAppearance();
            View contentView = findViewById(android.R.id.content);
            if (contentView != null) {
                contentView.setBackgroundColor(Color.TRANSPARENT);
                ViewCompat.setOnApplyWindowInsetsListener(contentView, (view, windowInsets) -> {
                    if (immersiveVideoModeActive) {
                        view.setPadding(0, 0, 0, 0);
                        return WindowInsetsCompat.CONSUMED;
                    }
                    Insets sysInsets = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                    );
                    Insets imeInsets = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                    int bottom = Math.max(sysInsets.bottom, imeInsets.bottom);
                    view.setPadding(sysInsets.left, sysInsets.top, sysInsets.right, bottom);
                    return WindowInsetsCompat.CONSUMED;
                });
                ViewCompat.requestApplyInsets(contentView);
            }
        } catch (Exception ignored) {
        }
    }

    private boolean isKeyguardCurrentlyLocked() {
        try {
            KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            return km != null && km.isKeyguardLocked();
        } catch (Exception ignored) {
            return false;
        }
    }

    private void handleWakeIntent(Intent intent) {
        try {
            String action = intent != null ? intent.getAction() : null;
            boolean isSystemAssistAction = Intent.ACTION_ASSIST.equals(action)
                || Intent.ACTION_VOICE_COMMAND.equals(action);
            boolean hasLockWakeExtra = intent != null && intent.getBooleanExtra(EXTRA_LOCK_SCREEN_WAKE, false);
            boolean voiceDeepLink = false;
            if (intent != null && intent.getData() != null) {
                android.net.Uri data = intent.getData();
                voiceDeepLink = "viluong".equalsIgnoreCase(data.getScheme())
                        && "assistant".equalsIgnoreCase(data.getHost())
                        && "voice".equalsIgnoreCase(data.getPath() != null
                                ? data.getPath().replaceFirst("^/", "") : "")
                        && "1".equals(data.getQueryParameter("voice_listen"));
            }
            boolean isWidgetVoice = intent != null && (
                    intent.getBooleanExtra(EXTRA_OPEN_ASSISTANT_VOICE, false)
                    || intent.getBooleanExtra(EXTRA_VOICE_LISTEN, false)
                    || voiceDeepLink
                ) && ("widget_mic".equals(intent.getStringExtra("trigger_source"))
                    || (intent.getData() != null
                        && "widget_mic".equals(intent.getData().getQueryParameter("source"))));
            boolean isLocked = isKeyguardCurrentlyLocked();

            if (hasLockWakeExtra || isSystemAssistAction || isWidgetVoice) {
                String triggerSource = intent.getStringExtra(EXTRA_ASSISTANT_TRIGGER);
                if (triggerSource == null || triggerSource.trim().isEmpty()) {
                    if (Intent.ACTION_ASSIST.equals(action)) {
                        triggerSource = "system_assist";
                    } else if (Intent.ACTION_VOICE_COMMAND.equals(action)) {
                        triggerSource = "voice_command";
                    } else {
                        triggerSource = "wake_word";
                    }
                }

                if (isLocked && (!AiForegroundService.assistantMasterEnabled || !AiForegroundService.lockScreenAssistantEnabled)) {
                    setLockScreenOverlayActive(false);
                    ViLuongBridgePlugin.emitLockScreenWakeEvent(true, false, "", triggerSource);
                    return;
                }

                String pendingVoiceCmd = intent.getStringExtra(EXTRA_PENDING_VOICE_COMMAND);
                long wakeSessionId = intent.getLongExtra(EXTRA_WAKE_SESSION_ID, 0L);
                boolean skipAutoListen = !isWidgetVoice && (intent.getBooleanExtra(EXTRA_SKIP_AUTO_LISTEN, false)
                    || AudioCoordinator.getInstance(this).isBackgroundBubbleMicOwned());

                setLockScreenOverlayActive(isLocked);

                if (pendingVoiceCmd != null && !pendingVoiceCmd.trim().isEmpty()) {
                    ViLuongBridgePlugin.emitDeviceLockStateChanged(isLocked);
                    ViLuongBridgePlugin.emitNativeVoiceCommand(
                        wakeSessionId,
                        pendingVoiceCmd.trim(),
                        isLocked,
                        triggerSource
                    );
                    return;
                }

                // A direct tap on the widget mic is an explicit user action, not a
                // passive wake-word event; it must work even when background wake is off.
                boolean wakeDetected = isWidgetVoice || (!skipAutoListen && (
                    isSystemAssistAction || intent.getBooleanExtra(EXTRA_WAKE_WORD_DETECTED, false)
                ));
                if (isWidgetVoice && checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                        != PackageManager.PERMISSION_GRANTED) {
                    wakeDetected = false;
                    android.widget.Toast.makeText(this,
                            "Vui lòng cấp quyền micro để dùng trợ lý giọng nói.",
                            android.widget.Toast.LENGTH_LONG).show();
                }
                String wakeRemainder = intent.getStringExtra(EXTRA_WAKE_REMAINDER);
                if (wakeRemainder == null || wakeRemainder.trim().isEmpty()) {
                    wakeRemainder = intent.getStringExtra(SearchManager.QUERY);
                }
                if (wakeRemainder == null || wakeRemainder.trim().isEmpty()) {
                    wakeRemainder = intent.getStringExtra(Intent.EXTRA_TEXT);
                }

                ViLuongBridgePlugin.emitLockScreenWakeEvent(isLocked, wakeDetected, wakeRemainder, triggerSource);
                if ("quick_tile_enable_bg".equals(triggerSource) || "quick_tile_need_mic".equals(triggerSource)) {
                    QuickAssistantTileService.requestTileSync(this);
                    ViLuongBridgePlugin.emitAssistantBackgroundStateChanged(this, triggerSource);
                }
            } else {
                setLockScreenOverlayActive(false);
                ViLuongBridgePlugin.emitDeviceLockStateChanged(isLocked);
            }
        } catch (Exception ignored) {
        }
    }

    private void startForegroundServiceOnlyIfMicGranted() {
        try {
            if (isFinishing() || isDestroyed()) return;
            AiForegroundService.loadConfig(this);
            boolean needService = AiForegroundService.shouldRunForegroundServiceOnBoot(this);
            if (!needService) {
                QuickAssistantTileService.requestTileSync(this);
                ViLuongBridgePlugin.emitAssistantBackgroundStateChanged(this, "activity_resume");
                return;
            }
            boolean hasMic = checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
            if (!hasMic && !NotificationReaderService.isNotificationAccessGranted(this)) {
                QuickAssistantTileService.requestTileSync(this);
                ViLuongBridgePlugin.emitAssistantBackgroundStateChanged(this, "activity_resume");
                return;
            }
            Intent serviceIntent = new Intent(this, AiForegroundService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(serviceIntent);
            } else {
                startService(serviceIntent);
            }
            QuickAssistantTileService.requestTileSync(this);
            ViLuongBridgePlugin.emitAssistantBackgroundStateChanged(this, "activity_resume");
        } catch (Exception ignored) {
        }
    }

    private void registerOptionalPluginByName(String className) {
        try {
            Class<?> cls = Class.forName(className);
            registerPlugin(cls.asSubclass(Plugin.class));
            android.util.Log.i("ViLuongMainActivity", "Registered optional Capacitor plugin: " + className);
        } catch (Throwable error) {
            android.util.Log.e(
                "ViLuongMainActivity",
                "Could not register optional Capacitor plugin: " + className,
                error
            );
        }
    }

    private boolean ensureFirebaseInitializedSafely() {
        try {
            Class<?> firebaseAppCls = Class.forName("com.google.firebase.FirebaseApp");
            Object apps = firebaseAppCls.getMethod("getApps", android.content.Context.class).invoke(null, this);
            if (apps instanceof java.util.List && !((java.util.List<?>) apps).isEmpty()) {
                return true;
            }
            Object initialized = firebaseAppCls
                .getMethod("initializeApp", android.content.Context.class)
                .invoke(null, this);
            if (initialized != null) {
                return true;
            }
            SharedPreferences capPrefs = getSharedPreferences("CapacitorStorage", MODE_PRIVATE);
            String rawWebCfg = capPrefs.getString("vl_firebase_web_config_v1", null);
            String apiKey = "";
            String appId = "";
            String projectId = "";
            if (rawWebCfg != null && !rawWebCfg.trim().isEmpty()) {
                try {
                    org.json.JSONObject obj = new org.json.JSONObject(rawWebCfg);
                    apiKey = obj.optString("apiKey", "").trim();
                    appId = obj.optString("appId", "").trim();
                    projectId = obj.optString("projectId", "").trim();
                } catch (Exception ignored) {
                }
            }
            if (apiKey.isEmpty()) apiKey = getString(R.string.vl_fallback_firebase_api_key);
            if (appId.isEmpty()) appId = getString(R.string.vl_fallback_firebase_app_id);
            if (projectId.isEmpty()) projectId = getString(R.string.vl_fallback_firebase_project_id);
            if (!apiKey.isEmpty() && !appId.isEmpty() && !projectId.isEmpty()) {
                Class<?> builderCls = Class.forName("com.google.firebase.FirebaseOptions$Builder");
                Object builder = builderCls.getDeclaredConstructor().newInstance();
                builderCls.getMethod("setApiKey", String.class).invoke(builder, apiKey);
                builderCls.getMethod("setApplicationId", String.class).invoke(builder, appId);
                builderCls.getMethod("setProjectId", String.class).invoke(builder, projectId);
                Object opts = builderCls.getMethod("build").invoke(builder);
                Class<?> optsCls = Class.forName("com.google.firebase.FirebaseOptions");
                Object optInit = firebaseAppCls
                    .getMethod("initializeApp", android.content.Context.class, optsCls)
                    .invoke(null, this, opts);
                return optInit != null;
            }
            return false;
        } catch (Throwable ignored) {
            return false;
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        try {
            AiForegroundService.loadConfig(this);
        } catch (Exception ignored) {
        }
        try {
            boolean firebaseReady = ensureFirebaseInitializedSafely();
            registerPlugin(ViLuongBridgePlugin.class);
            registerOptionalPluginByName("com.capacitorjs.plugins.filesystem.FilesystemPlugin");
            registerOptionalPluginByName("io.capawesome.capacitorjs.plugins.firebase.authentication.FirebaseAuthenticationPlugin");
            android.util.Log.i(
                "ViLuongMainActivity",
                "FirebaseApp initialized: " + firebaseReady + " (package=" + getPackageName() + ")"
            );
        } catch (Exception e) {
            android.util.Log.w("ViLuongMainActivity", "Plugin init warning: " + e.getMessage());
        }
        super.onCreate(savedInstanceState);
        try {
            configurePreferredRefreshRate();
        } catch (Exception e) {
            android.util.Log.d("ViLuongMainActivity", "Refresh-rate preference unavailable: " + e.getMessage());
        }
        try {
            configureRealSystemBars();
        } catch (Exception ignored) {
        }
        try {
            handleWakeIntent(getIntent());
        } catch (Exception ignored) {
        }
    }

    /**
     * Prefer a high refresh rate for gesture/transition smoothness without forcing
     * a display mode or resolution. Android/MagicOS may ignore this hint; in that
     * case the system-selected refresh rate remains in control.
     */
    private void configurePreferredRefreshRate() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return;
        try {
            Window window = getWindow();
            if (window == null) return;
            android.view.Display display = getWindowManager().getDefaultDisplay();
            if (display == null) return;

            float maxSupported = 0f;
            android.view.Display.Mode[] modes = display.getSupportedModes();
            if (modes != null) {
                for (android.view.Display.Mode mode : modes) {
                    float rate = mode.getRefreshRate();
                    if (rate > maxSupported && rate <= 120.5f) {
                        maxSupported = rate;
                    }
                }
            }
            if (maxSupported <= 0f) {
                maxSupported = Math.min(120f, display.getRefreshRate());
            }

            WindowManager.LayoutParams attributes = window.getAttributes();
            attributes.preferredRefreshRate = maxSupported;
            window.setAttributes(attributes);
            android.util.Log.i(
                "ViLuongMainActivity",
                "Preferred refresh rate requested: " + maxSupported
                    + " Hz (system may apply its own MagicOS policy)"
            );
        } catch (Throwable error) {
            android.util.Log.w(
                "ViLuongMainActivity",
                "Could not request preferred refresh rate; using system default",
                error
            );
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        try {
            WeatherCalendarWidgetProvider.refreshWeather(this);
        } catch (Exception error) {
            android.util.Log.d("ViLuongMainActivity", "Widget weather refresh deferred: " + error.getMessage());
        }
        try {
            configurePreferredRefreshRate();
        } catch (Exception e) {
            android.util.Log.d("ViLuongMainActivity", "Refresh-rate preference unavailable: " + e.getMessage());
        }
        reapplySavedSystemBarAppearance();
        ViLuongBridgePlugin.setAppInForeground(true);
        boolean lockedNow = isKeyguardCurrentlyLocked();
        if (!lockedNow) {
            setLockScreenOverlayActive(false);
        }
        ViLuongBridgePlugin.emitDeviceLockStateChanged(lockedNow);
        ViLuongBridgePlugin.emitPermissionsMayHaveChanged();
        if (!lockedNow) {
            // A YouTube command received while keyguard was active is resumed from this
            // foreground Activity, avoiding a background startActivity that OEMs may drop.
            uiHandler.postDelayed(() -> ViLuongBridgePlugin.launchPendingYouTubeMediaIfUnlocked(this), 300L);
        }
        try {
            AudioCoordinator.getInstance(this).setAppInForeground(true);
        } catch (Exception ignored) {
        }
        try {
            NotificationReaderService.ensureRebindIfPermitted(this);
        } catch (Exception ignored) {
        }
        try {
            uiHandler.removeCallbacks(pendingStartServiceRunnable);
            uiHandler.postDelayed(pendingStartServiceRunnable, 350L);
        } catch (Exception ignored) {
        }
        try {
            EmbeddedBrowserManager.getInstance().onActivityResume();
        } catch (Exception ignored) {
        }
    }

    /**
     * Notify the in-app YouTube player before the Activity is backgrounded.
     * This is earlier than appStateChange/onStop and gives the JS player a chance
     * to pause its iframe before handing playback to the official YouTube app.
     */
    @Override
    public void onUserLeaveHint() {
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().evaluateJavascript(
                    "window.dispatchEvent(new Event('vlAppUserLeaveHint'));",
                    null
                );
            }
        } catch (Exception ignored) {
        }
        super.onUserLeaveHint();
    }

    @Override
    public void onPause() {
        uiHandler.removeCallbacks(pendingStartServiceRunnable);
        try {
            EmbeddedBrowserManager.getInstance().onActivityPause();
        } catch (Exception ignored) {
        }
        ViLuongBridgePlugin.setAppInForeground(false);
        try {
            AudioCoordinator.getInstance(this).setAppInForeground(false);
        } catch (Exception ignored) {
        }
        super.onPause();
    }

    @Override
    public void onDestroy() {
        uiHandler.removeCallbacksAndMessages(null);
        try {
            AudioCoordinator.getInstance(this).onMainActivityDestroy();
        } catch (Exception ignored) {
        }
        try {
            EmbeddedBrowserManager.getInstance().destroy();
        } catch (Exception ignored) {
        }
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            reapplySavedSystemBarAppearance();
            if (!isKeyguardCurrentlyLocked()) {
                // Some OEM lock-screen dismissals return focus without a fresh onResume.
                // Pending preference is cleared before launch, so this is safe alongside onResume.
                uiHandler.postDelayed(() -> ViLuongBridgePlugin.launchPendingYouTubeMediaIfUnlocked(this), 300L);
            }
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleWakeIntent(intent);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        try {
            if (EmbeddedBrowserManager.getInstance().exitFullscreenIfActive()) {
                return;
            }
        } catch (Exception ignored) {
        }
        super.onBackPressed();
    }
}
