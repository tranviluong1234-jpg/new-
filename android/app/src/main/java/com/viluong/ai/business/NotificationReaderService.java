package com.viluong.ai.business;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.NotificationChannel;
import android.app.PendingIntent;
import android.app.Person;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Parcelable;
import android.os.UserHandle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

public class NotificationReaderService extends NotificationListenerService {
    private static final String TAG = "NotificationReader";
    public static final String PREFS_NAME = "vl_bridge_prefs";
    public static final String KEY_MONITORED_PACKAGES = "monitored_packages";
    public static final String KEY_MONITORED_PROFILE_PACKAGES = "monitored_profile_packages";
    public static final String KEY_DISABLED_PACKAGES = "disabled_packages";
    public static final String KEY_LAST_NOTIFICATION_SPOKEN = "last_notification_spoken";
    public static final String KEY_RECENT_NOTIF_JSON = "recent_notifications_json";
    public static final String KEY_LEARNED_NOTIFICATION_APPS = "vl_learned_notification_apps_json";
    public static final String KEY_TTS_ENABLED = "notif_tts_enabled";
    public static final String KEY_QS_NOTIFICATION_READER_ENABLED = "pref_notification_reader_enabled";
    public static final String KEY_TTS_VOLUME = "notif_tts_volume";
    public static final String KEY_TTS_PERSONA = "notif_tts_persona";
    public static final String KEY_TTS_SPEECH_RATE = "tts_speech_rate";
    public static final String KEY_TTS_SHARE_RATE_NOTIF = "tts_share_rate_notif";
    public static final String KEY_TTS_CUSTOM_PITCH = "tts_custom_pitch";
    public static final String KEY_TTS_NATIVE_VOICE = "tts_native_voice_name";
    public static final String KEY_TTS_ENGINE = "tts_engine_package";
    public static final String KEY_READ_DURING_DND = "read_during_dnd";
    public static final String KEY_READ_MODE = "notif_read_mode";
    public static final String KEY_PROACTIVE_ASSISTANT_ENABLED = "proactive_notif_assistant_enabled";
    public static final String KEY_PROACTIVE_VOICE_ENABLED = "proactive_notif_voice_enabled";
    public static final String KEY_PROACTIVE_QUIET_ENABLED = "proactive_notif_quiet_enabled";
    public static final String KEY_PROACTIVE_QUIET_START_HOUR = "proactive_notif_quiet_start_hour";
    public static final String KEY_PROACTIVE_QUIET_END_HOUR = "proactive_notif_quiet_end_hour";
    public static final String KEY_WORK_ASSISTANT_AUDIO_ACTIVE = "work_assistant_audio_active";
    public static final String KEY_WORK_ASSISTANT_PREV_NOTIFICATION_PAUSED = "work_assistant_prev_notification_paused";
    public static final String KEY_NOTIFICATION_INTAKE_DIAGNOSTICS = "notification_intake_diagnostics_json";
    public static final String KEY_NOTIFICATION_INTAKE_STATE = "notification_intake_diagnostics_state";
    public static final String KEY_PROCESSED_DEPOSIT_KEYS = "processed_deposit_dedup_keys_json";
    private static final String DEPOSIT_CHANNEL_ID = "vl_work_deposit_alerts";
    private static final long DEPOSIT_DEDUPE_RETENTION_MS = 48L * 60L * 60L * 1000L;

    private static final long DEDUPE_WINDOW_MS = 3000L;
    private static final int MAX_STORED_RECENT = 2000;

    private static final Set<String> DEFAULT_IMPORTANT_PACKAGES = new HashSet<>(Arrays.asList(
        "com.zing.zalo",
        "com.facebook.orca",
        "com.facebook.mlite",
        "com.facebook.katana",
        "org.telegram.messenger",
        "com.viber.voip",
        "com.whatsapp",
        "com.VCB",
        "com.mbmobile",
        "vn.com.techcombank.bb.app",
        "com.mservice.momotransfer",
        "vn.com.vng.zalopay",
        "com.vnpay.bidv",
        "com.tpb.mb.gprsandroid",
        "com.vietinbank.ipay",
        "mobile.acb.com.vn",
        "com.vnpay.vpbankonline",
        "com.vpbank.neo",
        "com.vnpay.Agribank3g",
        "com.agr.agribankplus",
        "com.sacombank.ewallet",
        "vn.com.sacombank.mbanking",
        "com.vib.myvib2",
        "com.vib.myvib",
        "com.viettel.viettelpay",
        "com.bplus.vtpay",
        "com.vnptpay.android",
        "vn.com.hdbank.hdbank",
        "com.seabank.mb1",
        "com.ocb.omni",
        "vn.com.msb.smartbank",
        "com.shb.mobile",
        "com.cake.app",
        "io.lifestyle.timo",
        "vn.timo.timo",
        "com.eximbank.edigi",
        "com.google.android.apps.messaging",
        "com.samsung.android.messaging",
        "com.android.mms"
    ));

    private static volatile NotificationReaderService activeInstance;
    private static volatile boolean listenerConnected = false;

    // Deduplication cache: key = notifId + "|" + text -> timestamp. Expired after 3 seconds.
    private final ConcurrentHashMap<String, Long> recentMessageCache = new ConcurrentHashMap<>();
    private Handler mainHandler;

    private static boolean isDiagnosticWorkSource(String packageName) {
        String pkg = packageName == null ? "" : packageName.toLowerCase(Locale.ROOT);
        String[] markers = {
            "zalo", "messenger", "facebook.orca", "facebook.katana", "telegram", "whatsapp",
            "com.vcb", "vietcombank", "vietinbank", "bidv", "techcombank", "mbmobile", "mbbank",
            "tpbank", "vpbank", "agribank", "sacombank", "myvib", "hdbank", "seabank", "ocb",
            "msb", "shb", "momo", "zalopay", "viettelpay", "cake.app", "timo", "bank",
            "bien dong so du", "ghi co", "nhan tien", "tien vao", "chuyen khoan", "dat coc", "tien coc"
        };
        for (String marker : markers) if (pkg.contains(marker)) return true;
        return false;
    }

    private static String safeText(CharSequence value, int maxChars) {
        if (value == null) return "";
        String text = value.toString().replaceAll("\\s+", " ").trim();
        return text.length() > maxChars ? text.substring(0, maxChars) : text;
    }

    private void recordNotificationListenerState(String state, String detail) {
        try {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONObject value = new JSONObject();
            value.put("state", state);
            value.put("detail", detail == null ? "" : detail);
            value.put("at", System.currentTimeMillis());
            value.put("permissionGranted", isNotificationAccessGranted(this));
            value.put("listenerConnected", listenerConnected);
            prefs.edit().putString(KEY_NOTIFICATION_INTAKE_STATE, value.toString()).apply();
            Log.i(TAG, "NOTIFICATION_LISTENER_STATE " + value);
        } catch (Throwable error) {
            Log.w(TAG, "Could not persist notification-listener state", error);
        }
    }

    /** Store raw bank/social notification fields before parser and user-filter decisions. */
    private void recordRawNotificationIntake(StatusBarNotification sbn) {
        if (sbn == null || sbn.getNotification() == null) return;
        String pkg = sbn.getPackageName() == null ? "" : sbn.getPackageName();
        try {
            Notification notification = sbn.getNotification();
            Bundle extras = notification.extras;
            String title = extras == null ? "" : safeText(extras.getCharSequence(Notification.EXTRA_TITLE), 240);
            String body = extras == null ? "" : safeText(extras.getCharSequence(Notification.EXTRA_BIG_TEXT), 1200);
            if (body.isEmpty() && extras != null) body = safeText(extras.getCharSequence(Notification.EXTRA_TEXT), 1200);
            if (!isDiagnosticWorkSource(pkg + " " + title + " " + body)) return;
            JSONObject raw = new JSONObject();
            raw.put("packageName", pkg);
            raw.put("profileId", sbn.getUser() != null ? sbn.getUser().getIdentifier() : Math.max(0, android.os.Process.myUid() / 100000));
            raw.put("notificationTag", sbn.getTag() == null ? "" : sbn.getTag());
            raw.put("notifId", sbn.getId());
            raw.put("postTime", sbn.getPostTime());
            raw.put("receivedAt", System.currentTimeMillis());
            raw.put("flags", notification.flags);
            raw.put("title", title);
            raw.put("text", extras == null ? "" : safeText(extras.getCharSequence(Notification.EXTRA_TEXT), 1200));
            raw.put("bigText", body.isEmpty() ? (extras == null ? "" : safeText(extras.getCharSequence(Notification.EXTRA_BIG_TEXT), 1800)) : body);
            raw.put("subText", extras == null ? "" : safeText(extras.getCharSequence(Notification.EXTRA_SUB_TEXT), 500));
            raw.put("ticker", safeText(notification.tickerText, 500));
            JSONArray lines = new JSONArray();
            JSONArray messagingRows = new JSONArray();
            if (extras != null) {
                Parcelable[] messaging = extras.getParcelableArray(Notification.EXTRA_MESSAGES);
                if (messaging != null) {
                    for (int i = Math.max(0, messaging.length - 8); i < messaging.length; i++) {
                        if (!(messaging[i] instanceof Bundle)) continue;
                        Bundle messageBundle = (Bundle) messaging[i];
                        JSONObject messageRow = new JSONObject();
                        messageRow.put("text", safeText(messageBundle.getCharSequence("text"), 1200));
                        messageRow.put("sender", safeText(messageBundle.getCharSequence("sender"), 240));
                        messageRow.put("time", messageBundle.getLong("time", 0L));
                        messagingRows.put(messageRow);
                    }
                }
                CharSequence[] textLines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
                if (textLines != null) {
                    for (int i = 0; i < textLines.length && i < 8; i++) lines.put(safeText(textLines[i], 800));
                }
                JSONArray keys = new JSONArray();
                for (String key : extras.keySet()) keys.put(key);
                raw.put("extrasKeys", keys);
            }
            raw.put("textLines", lines);
            raw.put("messagingStyle", messagingRows);
            raw.put("parserOutcome", "raw_received_not_parsed");

            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONArray old;
            try { old = new JSONArray(prefs.getString(KEY_NOTIFICATION_INTAKE_DIAGNOSTICS, "[]")); }
            catch (Throwable malformed) { old = new JSONArray(); }
            JSONArray next = new JSONArray();
            next.put(raw);
            long cutoff = System.currentTimeMillis() - 7L * 24L * 60L * 60L * 1000L;
            for (int i = 0; i < old.length() && next.length() < 100; i++) {
                JSONObject row = old.optJSONObject(i);
                if (row != null && row.optLong("receivedAt", 0L) >= cutoff) next.put(row);
            }
            prefs.edit()
                .putString(KEY_NOTIFICATION_INTAKE_DIAGNOSTICS, next.toString())
                .putLong("notification_intake_last_raw_at", raw.optLong("receivedAt"))
                .putString("notification_intake_last_raw_package", pkg)
                .apply();
            Log.i(TAG, "RAW_NOTIFICATION_INTAKE package=" + pkg
                + " profile=" + raw.optInt("profileId", -1)
                + " id=" + raw.optInt("notifId", 0)
                + " tag=" + raw.optString("notificationTag", "")
                + " titleChars=" + title.length()
                + " bodyChars=" + body.length()
                + " extras=" + (extras == null ? 0 : extras.size()));
        } catch (Throwable error) {
            Log.w(TAG, "RAW_NOTIFICATION_INTAKE_FAILED", error);
        }
    }

    private void recordParserOutcome(int profileId, String packageName, String outcome, long amount, String dedupKey) {
        try {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            long parserAt = System.currentTimeMillis();
            JSONArray oldRows;
            try { oldRows = new JSONArray(prefs.getString(KEY_NOTIFICATION_INTAKE_DIAGNOSTICS, "[]")); }
            catch (Throwable malformed) { oldRows = new JSONArray(); }
            JSONArray updatedRows = new JSONArray();
            boolean attachedToRaw = false;
            for (int i = 0; i < oldRows.length(); i++) {
                JSONObject row = oldRows.optJSONObject(i);
                if (row == null) continue;
                JSONObject copy = new JSONObject(row.toString());
                if (!attachedToRaw
                        && profileId == row.optInt("profileId", profileId)
                        && String.valueOf(packageName == null ? "" : packageName).equals(row.optString("packageName", ""))
                        && row.optString("parserOutcome", "raw_received_not_parsed").equals("raw_received_not_parsed")) {
                    copy.put("parserOutcome", outcome == null ? "" : outcome);
                    copy.put("parserAt", parserAt);
                    copy.put("parserAmount", amount);
                    copy.put("parserDedupKey", dedupKey == null ? "" : dedupKey);
                    attachedToRaw = true;
                }
                updatedRows.put(copy);
            }
            prefs.edit()
                .putString(KEY_NOTIFICATION_INTAKE_DIAGNOSTICS, updatedRows.toString())
                .putLong("notification_intake_last_parser_at", parserAt)
                .putString("notification_intake_last_parser_package", packageName == null ? "" : packageName)
                .putString("notification_intake_last_parser_outcome", outcome == null ? "" : outcome)
                .putLong("notification_intake_last_deposit_amount", amount)
                .putString("notification_intake_last_deposit_key", dedupKey == null ? "" : dedupKey)
                .apply();
            Log.i(TAG, "DEPOSIT_PARSER_RESULT profile=" + profileId + " package=" + packageName + " outcome=" + outcome + " amount=" + amount + " key=" + (dedupKey == null ? "" : dedupKey));
        } catch (Throwable error) {
            Log.w(TAG, "Could not persist parser result", error);
        }
    }

    private boolean markDepositDedupKeyIfNew(String dedupKey, long now) {
        if (dedupKey == null || dedupKey.isEmpty()) return false;
        synchronized (NotificationReaderService.class) {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONArray old;
            try { old = new JSONArray(prefs.getString(KEY_PROCESSED_DEPOSIT_KEYS, "[]")); }
            catch (Throwable malformed) { old = new JSONArray(); }
            JSONArray next = new JSONArray();
            boolean found = false;
            for (int i = 0; i < old.length() && next.length() < 500; i++) {
                JSONObject row = old.optJSONObject(i);
                if (row == null) continue;
                long at = row.optLong("at", 0L);
                if (at <= 0 || now - at > DEPOSIT_DEDUPE_RETENTION_MS) continue;
                String key = row.optString("key", "");
                if (dedupKey.equals(key)) found = true;
                next.put(row);
            }
            if (!found) {
                JSONObject added = new JSONObject();
                try { added.put("key", dedupKey); added.put("at", now); next.put(added); }
                catch (Exception ignored) { }
            }
            prefs.edit().putString(KEY_PROCESSED_DEPOSIT_KEYS, next.toString()).apply();
            return !found;
        }
    }

    private String buildDepositDedupKey(int profileId, String packageName, String sender, String message, long amount, long postTime) {
        try {
            String date = new SimpleDateFormat("yyyyMMdd", Locale.ROOT).format(new Date(postTime > 0 ? postTime : System.currentTimeMillis()));
            long eventTime = postTime > 0 ? postTime : System.currentTimeMillis();
            long twoMinuteBucket = eventTime / (2L * 60L * 1000L);
            String normalized = DepositNotificationDetector.normalize(
                profileId + "|" + packageName + "|" + sender + "|" + amount + "|" + date + "|" + twoMinuteBucket + "|" + message);
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(normalized.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte value : digest) hex.append(String.format(Locale.ROOT, "%02x", value & 0xff));
            return "deposit:" + hex.toString();
        } catch (Throwable error) {
            String fallback = profileId + "|" + packageName + "|" + sender + "|" + amount + "|" + message;
            return "deposit:" + Integer.toHexString(fallback.hashCode());
        }
    }

    private void showDepositSystemNotification(String dedupKey, String appName, String sender, long amount, String summary) {
        try {
            NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            boolean postPermission = Build.VERSION.SDK_INT < 33
                || checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED;
            if (!postPermission) {
                Log.w(TAG, "DEPOSIT_SYSTEM_NOTIFICATION_BLOCKED reason=missing_POST_NOTIFICATIONS_permission");
                return;
            }
            if (manager == null || !manager.areNotificationsEnabled()) {
                Log.w(TAG, "DEPOSIT_SYSTEM_NOTIFICATION_BLOCKED reason=app_notifications_disabled");
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(
                    DEPOSIT_CHANNEL_ID, "Thông báo tiền cọc", NotificationManager.IMPORTANCE_HIGH);
                channel.setDescription("Thông báo nhận tiền cọc/chuyển khoản từ ngân hàng và Zalo");
                manager.createNotificationChannel(channel);
                NotificationChannel activeChannel = manager.getNotificationChannel(DEPOSIT_CHANNEL_ID);
                if (activeChannel != null && activeChannel.getImportance() == NotificationManager.IMPORTANCE_NONE) {
                    Log.w(TAG, "DEPOSIT_SYSTEM_NOTIFICATION_BLOCKED reason=deposit_channel_disabled");
                    return;
                }
            }
            Intent open = new Intent(this, MainActivity.class)
                .setAction("com.viluong.ai.business.OPEN_DEPOSIT_DRAFT")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            open.putExtra("open_work_assistant_deposit", true);
            open.putExtra("deposit_dedup_key", dedupKey);
            int requestCode = dedupKey.hashCode() & 0x7fffffff;
            PendingIntent contentIntent = PendingIntent.getActivity(
                this, requestCode, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            int icon = getApplicationInfo().icon;
            if (icon == 0) icon = android.R.drawable.ic_dialog_info;
            Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, DEPOSIT_CHANNEL_ID)
                : new Notification.Builder(this);
            builder.setSmallIcon(icon)
                .setContentTitle("VĨ LƯƠNG BUSINESS · Nhận tiền cọc")
                .setContentText(appName + (sender == null || sender.trim().isEmpty() ? "" : " · " + sender) + " · " + DepositNotificationDetector.formatSpeechAmount(amount))
                .setStyle(new Notification.BigTextStyle().bigText(summary))
                .setContentIntent(contentIntent)
                .setAutoCancel(true)
                .setCategory(Notification.CATEGORY_MESSAGE)
                .setPriority(Notification.PRIORITY_HIGH)
                .setWhen(System.currentTimeMillis());
            manager.notify(requestCode, builder.build());
            Log.i(TAG, "DEPOSIT_SYSTEM_NOTIFICATION_SHOWN key=" + dedupKey);
        } catch (Throwable error) {
            Log.w(TAG, "DEPOSIT_SYSTEM_NOTIFICATION_FAILED", error);
        }
    }

    public static JSONObject getNotificationIntakeDiagnostics(Context context) {
        JSONObject result = new JSONObject();
        if (context == null) return result;
        try {
            Context app = context.getApplicationContext();
            SharedPreferences prefs = app.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            boolean permission = isNotificationAccessGranted(app);
            boolean connected = isListenerConnected();
            boolean postPermission = Build.VERSION.SDK_INT < 33
                || app.checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED;
            NotificationManager systemNotificationManager = (NotificationManager) app.getSystemService(Context.NOTIFICATION_SERVICE);
            boolean systemNotificationsEnabled = systemNotificationManager != null && systemNotificationManager.areNotificationsEnabled();
            boolean depositChannelEnabled = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && systemNotificationManager != null) {
                NotificationChannel depositChannel = systemNotificationManager.getNotificationChannel(DEPOSIT_CHANNEL_ID);
                depositChannelEnabled = depositChannel == null || depositChannel.getImportance() != NotificationManager.IMPORTANCE_NONE;
            }
            JSONObject state;
            try { state = new JSONObject(prefs.getString(KEY_NOTIFICATION_INTAKE_STATE, "{}")); }
            catch (Throwable malformed) { state = new JSONObject(); }
            result.put("notificationAccessGranted", permission);
            result.put("listenerConnected", connected);
            result.put("readerEnabled", isReaderEnabled(app));
            result.put("permissionStatus", permission ? "granted" : "missing_permission");
            result.put("postNotificationsPermissionGranted", postPermission);
            result.put("systemNotificationsEnabled", systemNotificationsEnabled);
            result.put("depositChannelEnabled", depositChannelEnabled);
            result.put("systemNotificationStatus", !postPermission ? "missing_post_notifications_permission"
                : !systemNotificationsEnabled ? "notifications_disabled_in_system_settings"
                : !depositChannelEnabled ? "deposit_channel_disabled" : "enabled");
            long lastStateAt = state.optLong("at", 0L);
            long stateAgeMs = lastStateAt > 0L ? Math.max(0L, System.currentTimeMillis() - lastStateAt) : -1L;
            String listenerStatus = connected ? "connected"
                : !permission ? "blocked_by_missing_permission"
                : stateAgeMs > 120_000L ? "service_not_alive_or_oem_stopped"
                : "disconnected_or_rebinding";
            result.put("listenerStatus", listenerStatus);
            result.put("lastServiceStateAgeMs", stateAgeMs);
            result.put("lastServiceState", state);
            result.put("lastRawAt", prefs.getLong("notification_intake_last_raw_at", 0L));
            result.put("lastRawPackage", prefs.getString("notification_intake_last_raw_package", ""));
            result.put("lastParserAt", prefs.getLong("notification_intake_last_parser_at", 0L));
            result.put("lastParserPackage", prefs.getString("notification_intake_last_parser_package", ""));
            result.put("lastParserOutcome", prefs.getString("notification_intake_last_parser_outcome", ""));
            result.put("lastDepositAmount", prefs.getLong("notification_intake_last_deposit_amount", 0L));
            result.put("lastDepositKey", prefs.getString("notification_intake_last_deposit_key", ""));
            try { result.put("rawNotifications", new JSONArray(prefs.getString(KEY_NOTIFICATION_INTAKE_DIAGNOSTICS, "[]"))); }
            catch (Throwable malformed) { result.put("rawNotifications", new JSONArray()); }
        } catch (Throwable error) {
            try { result.put("diagnosticsError", error.toString()); } catch (Exception ignored) { }
        }
        return result;
    }

    public static boolean isListenerConnected() {
        return listenerConnected && activeInstance != null;
    }

    public static boolean isReaderEnabled(Context context) {
        if (context == null) return false;
        try {
            SharedPreferences prefs = context.getApplicationContext()
                .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            boolean legacyEnabled = prefs.getBoolean(KEY_TTS_ENABLED, true);
            return prefs.getBoolean(KEY_QS_NOTIFICATION_READER_ENABLED, legacyEnabled);
        } catch (Exception ignored) {
            return false;
        }
    }

    /** One authoritative notification-reader switch shared by app settings and Quick Settings. */
    public static void setReaderEnabled(Context context, boolean enabled, String reason) {
        if (context == null) return;
        Context app = context.getApplicationContext();
        app.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putBoolean(KEY_QS_NOTIFICATION_READER_ENABLED, enabled)
            .putBoolean(KEY_TTS_ENABLED, enabled)
            .commit();

        AudioCoordinator coordinator = AudioCoordinator.getInstance(app);
        coordinator.refreshTtsConfigFromPrefs();
        if (enabled) {
            ensureRebindIfPermitted(app);
        } else {
            coordinator.stopNotificationTtsOnly();
        }
        QuickAssistantTileService.requestTileSync(app);
        NotificationReaderTileService.requestTileSync(app);
        AiForegroundService.reconcileBackgroundService(app, reason != null ? reason : "notification_reader_toggle");
    }

    public static boolean isNotificationAccessGranted(Context context) {
        if (context == null) return false;
        try {
            String flat = android.provider.Settings.Secure.getString(
                context.getContentResolver(),
                "enabled_notification_listeners"
            );
            ComponentName cn = new ComponentName(context, NotificationReaderService.class);
            return flat != null && flat.contains(cn.flattenToString());
        } catch (Exception ignored) {
            return false;
        }
    }

    public static void ensureRebindIfPermitted(Context context) {
        if (context == null || !isReaderEnabled(context)) return;
        try {
            String flat = android.provider.Settings.Secure.getString(
                context.getContentResolver(),
                "enabled_notification_listeners"
            );
            ComponentName cn = new ComponentName(context, NotificationReaderService.class);
            if (flat != null && flat.contains(cn.flattenToString()) && !isListenerConnected()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    requestRebind(cn);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private static void ensureForegroundServiceAlive(Context context) {
        if (context == null || !isReaderEnabled(context)) return;
        if (AiForegroundService.isServiceRunning()) {
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !ViLuongBridgePlugin.isAppInForeground()) {
            // NotificationListenerService is already system-bound; forcing startForegroundService from background on Android 12+ throws ForegroundServiceStartNotAllowedException.
            return;
        }
        try {
            Intent svc = new Intent(context, AiForegroundService.class);
            svc.setAction(AiForegroundService.ACTION_KEEP_NOTIF_ALIVE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(svc);
            } else {
                context.startService(svc);
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        activeInstance = this;
        mainHandler = new Handler(Looper.getMainLooper());
        recordNotificationListenerState("service_created", "NotificationListenerService onCreate");
        AudioCoordinator coordinator = AudioCoordinator.getInstance(this);
        coordinator.refreshTtsConfigFromPrefs();
        coordinator.scheduleDrainSpeechQueue();
        ensureForegroundServiceAlive(this);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        activeInstance = this;
        recordNotificationListenerState("service_start_command", "startId=" + startId);
        AudioCoordinator coordinator = AudioCoordinator.getInstance(this);
        coordinator.refreshTtsConfigFromPrefs();
        coordinator.scheduleDrainSpeechQueue();
        ensureForegroundServiceAlive(this);
        return START_STICKY;
    }

    @Override
    public void onListenerConnected() {
        super.onListenerConnected();
        activeInstance = this;
        listenerConnected = true;
        Log.i(TAG, "NotificationListenerService connected");
        recordNotificationListenerState("listener_connected", "system_bound_callback_connected");
        NotificationReaderTileService.requestTileSync(this);
        ViLuongBridgePlugin.emitQuickSettingsFeatureStateChanged(this, "notification_listener_connected");
        ensureForegroundServiceAlive(this);
        AudioCoordinator coordinator = AudioCoordinator.getInstance(this);
        coordinator.refreshTtsConfigFromPrefs();
        coordinator.scheduleDrainSpeechQueue();
    }

    @Override
    public void onListenerDisconnected() {
        listenerConnected = false;
        recordNotificationListenerState("listener_disconnected", "system_disconnected_callback");
        NotificationReaderTileService.requestTileSync(this);
        boolean readerEnabled = isReaderEnabled(this);
        Log.w(TAG, "NotificationListenerService disconnected - readerEnabled=" + readerEnabled);
        if (readerEnabled && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            try {
                requestRebind(new ComponentName(this, NotificationReaderService.class));
            } catch (Exception ignored) {
            }
        }
        if (readerEnabled && mainHandler != null) {
            mainHandler.postDelayed(() -> ensureRebindIfPermitted(getApplicationContext()), 2000L);
        }
        super.onListenerDisconnected();
    }

    public static void enqueueNotificationSpeech(Context context, String text, boolean interruptReplayBatch) {
        if (context == null || !isReaderEnabled(context) || text == null || text.trim().isEmpty()) return;
        AudioCoordinator.getInstance(context).enqueueNotificationSpeech(text.trim(), interruptReplayBatch);
    }

    public static void replayLastNotificationTenTimes(Context context, String fallbackText) {
        if (context == null || !isReaderEnabled(context)) return;
        Context appCtx = context.getApplicationContext();
        SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String target = prefs.getString(KEY_LAST_NOTIFICATION_SPOKEN, "");
        if (target == null || target.trim().isEmpty()) {
            target = (fallbackText != null && !fallbackText.trim().isEmpty())
                ? fallbackText.trim()
                : "Thông báo từ Zalo. Khách hàng: Tin nhắn kiểm tra đọc thông báo.";
        }
        AudioCoordinator.getInstance(appCtx).replayNotificationBatchTenTimes(target.trim());
    }

    public static void saveTtsConfig(Context context, boolean enabled, int volume, String persona) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        float existingRate = prefs.getFloat(KEY_TTS_SPEECH_RATE, 1.0f);
        boolean existingShare = prefs.getBoolean(KEY_TTS_SHARE_RATE_NOTIF, true);
        boolean existingDnd = prefs.getBoolean(KEY_READ_DURING_DND, false);
        saveTtsConfig(context, enabled, volume, persona, existingRate, existingShare, existingDnd);
    }

    public static void saveTtsConfig(
        Context context,
        boolean enabled,
        int volume,
        String persona,
        float speechRate,
        boolean shareRateWithNotifications,
        boolean readDuringDnd
    ) {
        SharedPreferences prefs = context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String existingMode = prefs.getString(KEY_READ_MODE, "selected");
        saveTtsConfig(context, enabled, volume, persona, speechRate, shareRateWithNotifications, readDuringDnd, existingMode);
    }

    public static void saveTtsConfig(
        Context context,
        boolean enabled,
        int volume,
        String persona,
        float speechRate,
        boolean shareRateWithNotifications,
        boolean readDuringDnd,
        String readMode
    ) {
        if (context == null) return;
        SharedPreferences prefs = context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        float existingPitch = prefs.getFloat(KEY_TTS_CUSTOM_PITCH, 0f);
        String existingVoice = prefs.getString(KEY_TTS_NATIVE_VOICE, "");
        String existingEngine = prefs.getString(KEY_TTS_ENGINE, "");
        saveTtsConfig(
            context,
            enabled,
            volume,
            persona,
            speechRate,
            shareRateWithNotifications,
            readDuringDnd,
            readMode,
            existingPitch,
            existingVoice,
            existingEngine
        );
    }

    public static void saveTtsConfig(
        Context context,
        boolean enabled,
        int volume,
        String persona,
        float speechRate,
        boolean shareRateWithNotifications,
        boolean readDuringDnd,
        String readMode,
        float customPitch,
        String nativeVoiceName,
        String ttsEngine
    ) {
        if (context == null) return;
        Context appCtx = context.getApplicationContext();
        int clampedVol = Math.max(0, Math.min(100, volume));
        float clampedRate = Math.max(0.6f, Math.min(1.6f, speechRate));
        float clampedPitch = customPitch > 0.1f ? Math.max(0.6f, Math.min(1.6f, customPitch)) : 0f;
        String safePersona = (persona != null && !persona.trim().isEmpty()) ? persona.trim() : "gentle_girl";
        String safeMode = ("all".equals(readMode) || "important".equals(readMode) || "off".equals(readMode) || "selected".equals(readMode))
            ? readMode
            : "selected";
        String safeVoice = nativeVoiceName != null ? nativeVoiceName.trim() : "";
        String safeEngine = ttsEngine != null ? ttsEngine.trim() : "";

        SharedPreferences prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putBoolean(KEY_TTS_ENABLED, enabled)
            .putBoolean(KEY_QS_NOTIFICATION_READER_ENABLED, enabled)
            .putInt(KEY_TTS_VOLUME, clampedVol)
            .putString(KEY_TTS_PERSONA, safePersona)
            .putFloat(KEY_TTS_SPEECH_RATE, clampedRate)
            .putBoolean(KEY_TTS_SHARE_RATE_NOTIF, shareRateWithNotifications)
            .putBoolean(KEY_READ_DURING_DND, readDuringDnd)
            .putString(KEY_READ_MODE, safeMode)
            .putFloat(KEY_TTS_CUSTOM_PITCH, clampedPitch)
            .putString(KEY_TTS_NATIVE_VOICE, safeVoice)
            .putString(KEY_TTS_ENGINE, safeEngine)
            .commit();

        QuickAssistantTileService.requestTileSync(appCtx);
        NotificationReaderTileService.requestTileSync(appCtx);
        ViLuongBridgePlugin.emitQuickSettingsFeatureStateChanged(appCtx, "notification_reader_config_synced");

        AudioCoordinator coordinator = AudioCoordinator.getInstance(appCtx);
        coordinator.updateLiveTtsConfig(
            enabled,
            clampedVol,
            safePersona,
            clampedRate,
            shareRateWithNotifications,
            clampedPitch,
            safeVoice,
            safeEngine
        );
        if (!enabled) coordinator.stopNotificationTtsOnly();
        AiForegroundService.reconcileBackgroundService(appCtx, "notification_reader_config_synced");
    }

    public static boolean isDeviceInDoNotDisturb(Context context) {
        if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return false;
        }
        try {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return false;
            int filter = nm.getCurrentInterruptionFilter();
            return filter == NotificationManager.INTERRUPTION_FILTER_PRIORITY
                || filter == NotificationManager.INTERRUPTION_FILTER_NONE
                || filter == NotificationManager.INTERRUPTION_FILTER_ALARMS;
        } catch (Exception ignored) {
            return false;
        }
    }

    public static boolean shouldSuppressSpeechForDnd(Context context) {
        if (context == null) return false;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean allowDuringDnd = prefs.getBoolean(KEY_READ_DURING_DND, false);
        if (allowDuringDnd) return false;
        return isDeviceInDoNotDisturb(context);
    }

    public static void saveMonitoredPackages(Context context, Set<String> packages, Set<String> disabledPackages) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor editor = prefs.edit()
            .putStringSet(KEY_MONITORED_PACKAGES, new HashSet<>(packages));
        if (disabledPackages != null) {
            editor.putStringSet(KEY_DISABLED_PACKAGES, new HashSet<>(disabledPackages));
        }
        editor.apply();
    }

    public static void saveMonitoredPackages(Context context, Set<String> packages) {
        saveMonitoredPackages(context, packages, null);
    }

    public static void saveMonitoredProfilePackages(Context context, Set<String> profilePackages) {
        if (context == null) return;
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putStringSet(KEY_MONITORED_PROFILE_PACKAGES, new HashSet<>(profilePackages))
            .apply();
    }

    private Set<String> loadMonitoredPackages() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (prefs.contains(KEY_MONITORED_PACKAGES)) {
            Set<String> saved = prefs.getStringSet(KEY_MONITORED_PACKAGES, new HashSet<>());
            return saved != null ? saved : new HashSet<>();
        }
        return DEFAULT_IMPORTANT_PACKAGES;
    }

    private Set<String> loadDisabledPackages() {
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        Set<String> disabled = prefs.getStringSet(KEY_DISABLED_PACKAGES, null);
        return disabled != null ? disabled : new HashSet<>();
    }

    private boolean isImportantPackageOrMessage(String pkg, String appName, String sender, String message) {
        if (DEFAULT_IMPORTANT_PACKAGES.contains(pkg)) {
            return true;
        }
        String combined = stripAccentsLower((pkg + " " + appName + " " + sender + " " + message));
        return combined.contains("zalo")
            || combined.contains("messenger")
            || combined.contains("facebook.orca")
            || combined.contains("telegram")
            || combined.contains("bank")
            || combined.contains("vcb")
            || combined.contains("vietcombank")
            || combined.contains("mbmobile")
            || combined.contains("techcombank")
            || combined.contains("momo")
            || combined.contains("zalopay")
            || combined.contains("viettelpay")
            || combined.contains("viettel money")
            || combined.contains("bidv")
            || combined.contains("acb")
            || combined.contains("tpbank")
            || combined.contains("vpbank")
            || combined.contains("agribank")
            || combined.contains("sacombank")
            || combined.contains("myvib")
            || combined.contains("hdbank")
            || combined.contains("seabank")
            || combined.contains("ocb")
            || combined.contains("msb")
            || combined.contains("shb")
            || combined.contains("timo")
            || combined.contains("cake")
            || combined.contains("vietin")
            || combined.contains("chuyen khoan")
            || combined.contains("bien dong so du")
            || combined.contains("nhan duoc")
            || combined.contains("cong tien")
            || combined.contains("so du")
            || combined.contains("giao dich")
            || combined.contains("vnd")
            || combined.contains("cuoc goi nho")
            || combined.contains("missed call")
            || combined.contains("com.android.mms")
            || combined.contains("messaging")
            || combined.contains("dialer")
            || combined.contains("incallui");
    }

    private static String stripAccentsLower(String input) {
        if (input == null) return "";
        String normalized = java.text.Normalizer.normalize(input, java.text.Normalizer.Form.NFD);
        return normalized
            .replaceAll("[\\p{InCombiningDiacriticalMarks}]", "")
            .replace('đ', 'd')
            .replace('Đ', 'D')
            .toLowerCase(Locale.ROOT)
            .trim();
    }

    private boolean isPackageMonitored(String pkg, int profileId, Set<String> monitored, Set<String> disabled) {
        if (disabled.contains(pkg)) return false;
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (prefs.contains(KEY_MONITORED_PROFILE_PACKAGES)) {
            Set<String> profilePackages = prefs.getStringSet(KEY_MONITORED_PROFILE_PACKAGES, new HashSet<>());
            return profilePackages != null && profilePackages.contains(profileId + ":" + pkg);
        }
        if (monitored.contains(pkg)) return true;
        if (prefs.contains(KEY_MONITORED_PACKAGES)) {
            return false;
        }
        if (DEFAULT_IMPORTANT_PACKAGES.contains(pkg)) return true;
        String lower = pkg.toLowerCase(Locale.ROOT);
        return lower.contains("zalo")
            || lower.contains("facebook.orca")
            || lower.contains("facebook.mlite")
            || lower.contains("messenger")
            || lower.contains("telegram")
            || lower.contains("vcb")
            || lower.contains("vietcombank")
            || lower.contains("mbmobile")
            || lower.contains("techcombank")
            || lower.contains("momo")
            || lower.contains("zalopay")
            || lower.contains("viettelpay")
            || lower.contains("vtpay")
            || lower.contains("bidv")
            || lower.contains("acb")
            || lower.contains("tpb")
            || lower.contains("vpbank")
            || lower.contains("agribank")
            || lower.contains("sacombank")
            || lower.contains("myvib")
            || lower.contains("hdbank")
            || lower.contains("seabank")
            || lower.contains("ocb")
            || lower.contains("smartbank")
            || lower.contains("shb")
            || lower.contains("timo")
            || lower.contains("cake")
            || lower.contains("vietinbank")
            || lower.equals("com.android.mms")
            || lower.equals("com.samsung.android.messaging")
            || lower.equals("com.google.android.apps.messaging");
    }

    private void purgeExpiredDedupeEntries(long now) {
        Iterator<Map.Entry<String, Long>> it = recentMessageCache.entrySet().iterator();
        while (it.hasNext()) {
            Map.Entry<String, Long> entry = it.next();
            if (entry.getValue() == null || (now - entry.getValue()) >= DEDUPE_WINDOW_MS) {
                it.remove();
            }
        }
    }

    private static class ExtractedContent {
        String sender;
        String message;
        boolean hasConcreteMessage;
    }

    private ExtractedContent extractNotificationContent(Notification notification) {
        ExtractedContent out = new ExtractedContent();
        out.sender = "Thông báo";
        out.message = "";
        out.hasConcreteMessage = false;

        Bundle extras = notification.extras;
        if (extras == null) {
            if (notification.tickerText != null && !notification.tickerText.toString().trim().isEmpty()) {
                out.message = notification.tickerText.toString().trim();
                out.hasConcreteMessage = true;
            }
            return out;
        }

        CharSequence titleSeq = extras.getCharSequence(Notification.EXTRA_TITLE);
        if (titleSeq == null) {
            titleSeq = extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE);
        }
        if (titleSeq != null && !titleSeq.toString().trim().isEmpty()) {
            out.sender = titleSeq.toString().trim();
        }

        // 1. Check MessagingStyle messages (Messenger & Zalo use this for multi-message threads)
        try {
            Parcelable[] messages = extras.getParcelableArray(Notification.EXTRA_MESSAGES);
            if (messages != null && messages.length > 0) {
                for (int i = messages.length - 1; i >= 0; i--) {
                    if (messages[i] instanceof Bundle) {
                        Bundle msgBundle = (Bundle) messages[i];
                        CharSequence msgText = msgBundle.getCharSequence("text");
                        if (msgText != null && !msgText.toString().trim().isEmpty()) {
                            out.message = msgText.toString().trim();
                            out.hasConcreteMessage = true;
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                                Person person = msgBundle.getParcelable("sender_person");
                                if (person != null && person.getName() != null && !person.getName().toString().trim().isEmpty()) {
                                    out.sender = person.getName().toString().trim();
                                }
                            }
                            if ("Thông báo".equals(out.sender)) {
                                CharSequence senderSeq = msgBundle.getCharSequence("sender");
                                if (senderSeq != null && !senderSeq.toString().trim().isEmpty()) {
                                    out.sender = senderSeq.toString().trim();
                                }
                            }
                            break;
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }

        // 2. Fallback to EXTRA_BIG_TEXT / EXTRA_TEXT / EXTRA_TEXT_LINES / EXTRA_SUB_TEXT / tickerText
        if (out.message.isEmpty()) {
            CharSequence bigTextSeq = extras.getCharSequence(Notification.EXTRA_BIG_TEXT);
            CharSequence textSeq = extras.getCharSequence(Notification.EXTRA_TEXT);
            CharSequence[] textLines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES);
            CharSequence subSeq = extras.getCharSequence(Notification.EXTRA_SUB_TEXT);

            if (textLines != null && textLines.length > 0) {
                for (int i = textLines.length - 1; i >= 0; i--) {
                    if (textLines[i] != null && !textLines[i].toString().trim().isEmpty()) {
                        out.message = textLines[i].toString().trim();
                        out.hasConcreteMessage = true;
                        break;
                    }
                }
            }
            if (out.message.isEmpty() && bigTextSeq != null && !bigTextSeq.toString().trim().isEmpty()) {
                out.message = bigTextSeq.toString().trim();
                out.hasConcreteMessage = true;
            } else if (out.message.isEmpty() && textSeq != null && !textSeq.toString().trim().isEmpty()) {
                out.message = textSeq.toString().trim();
                out.hasConcreteMessage = true;
            } else if (out.message.isEmpty() && subSeq != null && !subSeq.toString().trim().isEmpty()) {
                out.message = subSeq.toString().trim();
            } else if (out.message.isEmpty() && notification.tickerText != null && !notification.tickerText.toString().trim().isEmpty()) {
                out.message = notification.tickerText.toString().trim();
                out.hasConcreteMessage = true;
            }
        }

        return out;
    }

    private void recordRecentNotification(
        String uniqueKey,
        int notifId,
        long postTime,
        String pkg,
        String appName,
        String sender,
        String message,
        String logLine,
        String spokenText,
        boolean depositDetected,
        long depositAmount,
        String depositDedupKey,
        int profileId,
        String notificationTag
    ) {
        try {
            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String existing = prefs.getString(KEY_RECENT_NOTIF_JSON, "[]");
            JSONArray arr = new JSONArray(existing);
            JSONArray next = new JSONArray();

            JSONObject item = new JSONObject();
            item.put("uniqueKey", uniqueKey);
            item.put("notifId", notifId);
            item.put("postTime", postTime);
            item.put("packageName", pkg);
            item.put("appName", appName);
            item.put("sender", sender);
            item.put("message", message);
            item.put("logLine", logLine);
            item.put("timestamp", postTime > 0 ? postTime : System.currentTimeMillis());
            item.put("depositDetected", depositDetected);
            item.put("depositAmount", depositAmount);
            item.put("depositDedupKey", depositDedupKey == null ? "" : depositDedupKey);
            item.put("profileId", profileId);
            item.put("notificationTag", notificationTag == null ? "" : notificationTag);
            next.put(item);

            for (int i = 0; i < arr.length() && next.length() < MAX_STORED_RECENT; i++) {
                JSONObject prev = arr.optJSONObject(i);
                if (prev != null && !uniqueKey.equals(prev.optString("uniqueKey"))) {
                    next.put(prev);
                }
            }

            prefs.edit()
                .putString(KEY_LAST_NOTIFICATION_SPOKEN, spokenText)
                .putString(KEY_RECENT_NOTIF_JSON, next.toString())
                .apply();
        } catch (Exception ignored) {
        }
    }

    public static void setProactiveAssistantEnabled(Context context, boolean enabled, boolean voiceEnabled, boolean quietEnabled, int quietStartHour, int quietEndHour) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit()
            .putBoolean(KEY_PROACTIVE_ASSISTANT_ENABLED, enabled)
            .putBoolean(KEY_PROACTIVE_VOICE_ENABLED, voiceEnabled)
            .putBoolean(KEY_PROACTIVE_QUIET_ENABLED, quietEnabled)
            .putInt(KEY_PROACTIVE_QUIET_START_HOUR, Math.max(0, Math.min(23, quietStartHour)))
            .putInt(KEY_PROACTIVE_QUIET_END_HOUR, Math.max(0, Math.min(23, quietEndHour)))
            .apply();
    }

    private boolean isInProactiveQuietHours(SharedPreferences prefs) {
        if (!prefs.getBoolean(KEY_PROACTIVE_QUIET_ENABLED, false)) return false;
        java.util.Calendar now = java.util.Calendar.getInstance();
        int hour = now.get(java.util.Calendar.HOUR_OF_DAY);
        int start = Math.max(0, Math.min(23, prefs.getInt(KEY_PROACTIVE_QUIET_START_HOUR, 22)));
        int end = Math.max(0, Math.min(23, prefs.getInt(KEY_PROACTIVE_QUIET_END_HOUR, 7)));
        if (start == end) return false;
        return start < end ? hour >= start && hour < end : hour >= start || hour < end;
    }

    public static List<JSONObject> getStoredRecentNotifications(Context context) {
        List<JSONObject> list = new ArrayList<>();
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_RECENT_NOTIF_JSON, "[]");
            JSONArray arr = new JSONArray(raw);
            for (int i = 0; i < arr.length(); i++) {
                JSONObject obj = arr.optJSONObject(i);
                if (obj != null) list.add(obj);
            }
        } catch (Exception ignored) {
        }
        return list;
    }

    /**
     * Work Assistant is a separate consumer of History records. The notification
     * listener only persists/emits messages from supported work channels; it
     * never analyzes deposits, displays order prompts, or starts the microphone.
     */
    private boolean isWorkAssistantSourcePackage(String packageName, String appName) {
        String pkg = packageName == null ? "" : packageName.toLowerCase(Locale.ROOT);
        String label = appName == null ? "" : appName.toLowerCase(Locale.ROOT);
        if (pkg.contains("zalo") || pkg.contains("messenger") || label.contains("zalo") || label.contains("messenger")) {
            return true;
        }
        if (pkg.equals("com.zing.zalo")
            || pkg.equals("com.facebook.orca")
            || pkg.equals("com.facebook.mlite")
            || pkg.equals("com.facebook.katana")
            || pkg.equals("com.google.android.apps.messaging")
            || pkg.equals("com.android.mms")
            || pkg.equals("com.samsung.android.messaging")) {
            return true;
        }
        String bankMarkers = "acb vietcombank vietinbank bidv techcombank mbmobile mbbank tpbank vpbank agribank sacombank myvib vib hdbank seabank ocb msb shb momo zalopay viettelpay";
        String combined = pkg + " " + label;
        for (String marker : bankMarkers.split(" ")) {
            if (combined.contains(marker)) return true;
        }
        return false;
    }

    /**
     * Learns package/profile metadata as soon as Android delivers a notification.
     * This is intentionally independent of the user's read-aloud filters: an OEM may
     * hide a Dual Apps profile from LauncherApps while still forwarding its SBN here.
     */
    private void learnNotificationSourceApp(StatusBarNotification sbn, String packageName) {
        if (sbn == null || packageName == null || packageName.trim().isEmpty()) return;
        try {
            UserHandle user = sbn.getUser();
            int currentProfileId = Math.max(0, android.os.Process.myUid() / 100000);
            int profileId = user != null ? user.getIdentifier() : currentProfileId;
            if (profileId < 0) profileId = currentProfileId;
            Context profileContext = this;
            if (user != null && profileId != currentProfileId) {
                try {
                    // Resolve this optional Android API reflectively so the bridge remains
                    // compatible with SDK stubs/OEM builds that hide it from app compilation.
                    Method createAsUser = Context.class.getMethod("createContextAsUser", UserHandle.class, int.class);
                    Object value = createAsUser.invoke(this, user, 0);
                    if (value instanceof Context) profileContext = (Context) value;
                } catch (Throwable inaccessibleProfile) {
                    // Keep the notification-derived record even when cross-user package
                    // resources are blocked by MagicOS; the notification's own Icon may load.
                    profileContext = this;
                }
            }

            String displayName = packageName;
            boolean isSystem = false;
            Drawable appDrawable = null;
            try {
                PackageManager profilePm = profileContext.getPackageManager();
                android.content.pm.ApplicationInfo appInfo = profilePm.getApplicationInfo(packageName, 0);
                CharSequence label = profilePm.getApplicationLabel(appInfo);
                if (label != null && label.length() > 0) displayName = label.toString();
                isSystem = (appInfo.flags & android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0;
                appDrawable = profilePm.getApplicationIcon(appInfo);
            } catch (Throwable packageLookupFailed) {
                try {
                    PackageManager currentPm = getPackageManager();
                    android.content.pm.ApplicationInfo appInfo = currentPm.getApplicationInfo(packageName, 0);
                    CharSequence label = currentPm.getApplicationLabel(appInfo);
                    if (label != null && label.length() > 0) displayName = label.toString();
                    isSystem = (appInfo.flags & android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0;
                    appDrawable = currentPm.getApplicationIcon(appInfo);
                } catch (Throwable ignored) { }
            }

            String cachedIcon = MonitoredAppIconCache.getCachedNotificationIcon(
                getApplicationContext(), profileId, packageName);
            if (cachedIcon.isEmpty()) {
                if (appDrawable == null) {
                    try {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                                && sbn.getNotification().getLargeIcon() != null) {
                            appDrawable = sbn.getNotification().getLargeIcon().loadDrawable(profileContext);
                        }
                    } catch (Throwable ignored) { }
                }
                if (appDrawable == null) {
                    try {
                        if (sbn.getNotification().getSmallIcon() != null) {
                            appDrawable = sbn.getNotification().getSmallIcon().loadDrawable(profileContext);
                        }
                    } catch (Throwable ignored) { }
                }
                if (appDrawable != null) {
                    MonitoredAppIconCache.cacheNotificationIcon(
                        getApplicationContext(), profileId, packageName, appDrawable);
                }
            }

            long now = System.currentTimeMillis();
            String tag = sbn.getTag() == null ? "" : sbn.getTag();
            String identity = profileId + ":" + packageName;
            JSONObject learned = new JSONObject();
            learned.put("appKey", profileId + ":" + packageName + ":" + packageName);
            learned.put("userHandleKey", identity);
            learned.put("profileId", profileId);
            learned.put("profileLabel", profileId == currentProfileId
                ? "Hồ sơ hiện tại" : "Ứng dụng kép · hồ sơ " + profileId);
            learned.put("packageName", packageName);
            learned.put("tag", tag);
            learned.put("name", displayName);
            learned.put("isSystem", isSystem);
            learned.put("lastSeenAt", now);

            SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            JSONArray oldRows;
            try {
                oldRows = new JSONArray(prefs.getString(KEY_LEARNED_NOTIFICATION_APPS, "[]"));
            } catch (Throwable malformedCache) {
                oldRows = new JSONArray();
            }
            JSONArray nextRows = new JSONArray();
            nextRows.put(learned);
            Set<String> copied = new HashSet<>();
            copied.add(identity);
            final int maxLearnedRows = 300;
            for (int i = 0; i < oldRows.length() && nextRows.length() < maxLearnedRows; i++) {
                JSONObject old = oldRows.optJSONObject(i);
                if (old == null) continue;
                String oldPkg = old.optString("packageName", "");
                int oldUser = old.optInt("profileId", currentProfileId);
                String oldIdentity = oldUser + ":" + oldPkg;
                if (oldPkg.isEmpty() || copied.contains(oldIdentity)) continue;
                copied.add(oldIdentity);
                nextRows.put(old);
            }
            prefs.edit().putString(KEY_LEARNED_NOTIFICATION_APPS, nextRows.toString()).apply();
        } catch (Throwable error) {
            Log.w(TAG, "Could not learn notification source app " + packageName, error);
        }
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null || sbn.getNotification() == null) return;
        String pkg = sbn.getPackageName();
        if (pkg == null || pkg.trim().isEmpty() || pkg.equals(getPackageName())) return;

        // RAW intake is deliberately recorded before read-mode, package-selection,
        // work-assistant, group-summary and parser decisions. This distinguishes
        // "Android never delivered it" from "parser did not understand it".
        recordRawNotificationIntake(sbn);

        int currentProfileId = Math.max(0, android.os.Process.myUid() / 100000);
        int notificationProfileId = sbn.getUser() != null
            ? sbn.getUser().getIdentifier() : currentProfileId;
        if (notificationProfileId < 0) notificationProfileId = currentProfileId;
        String notificationTag = sbn.getTag() == null ? "" : sbn.getTag();
        Notification notification = sbn.getNotification();

        if ((notification.flags & Notification.FLAG_ONGOING_EVENT) != 0
                || (notification.flags & Notification.FLAG_FOREGROUND_SERVICE) != 0) {
            recordParserOutcome(notificationProfileId, pkg, "ignored_ongoing_notification", 0L, "");
            return;
        }

        learnNotificationSourceApp(sbn, pkg);
        ExtractedContent content = extractNotificationContent(notification);
        String message = content.message == null ? "" : content.message.trim();
        String sender = content.sender == null ? "" : content.sender.trim();
        // Some banking ROM notifications put the transaction sentence in EXTRA_TITLE
        // and leave EXTRA_TEXT empty. Parse that title as body only when it is the
        // only available text; generic app titles will still fail the amount detector.
        if (message.isEmpty() && !sender.isEmpty() && !"Thông báo".equals(sender)) {
            message = sender;
            sender = "Thông báo";
        }
        if (message.isEmpty()) {
            recordParserOutcome(notificationProfileId, pkg, "raw_received_but_no_message_text", 0L, "");
            return;
        }
        if ((notification.flags & Notification.FLAG_GROUP_SUMMARY) != 0 && !content.hasConcreteMessage) {
            recordParserOutcome(notificationProfileId, pkg, "ignored_group_summary_without_message", 0L, "");
            return;
        }

        String appName = pkg;
        try {
            PackageManager pm = getPackageManager();
            appName = pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString();
        } catch (Exception ignored) { }

        DepositNotificationDetector.Result deposit = DepositNotificationDetector.detect(pkg, appName, sender, message);
        boolean depositDetected = deposit != null;
        long depositAmount = depositDetected ? deposit.amount : 0L;
        long now = System.currentTimeMillis();
        int notifId = sbn.getId();
        long postTime = sbn.getPostTime() > 0 ? sbn.getPostTime() : now;
        String depositDedupKey = depositDetected
            ? buildDepositDedupKey(notificationProfileId, pkg, sender, message, depositAmount, postTime)
            : "";
        recordParserOutcome(notificationProfileId, pkg, depositDetected ? "deposit_detected" : "no_deposit_pattern", depositAmount, depositDedupKey);

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        boolean readerEnabled = isReaderEnabled(this);
        boolean workAssistantEnabled = prefs.getBoolean(KEY_PROACTIVE_ASSISTANT_ENABLED, true);
        if (!readerEnabled && !workAssistantEnabled && !depositDetected) return;

        Set<String> monitored = loadMonitoredPackages();
        Set<String> disabled = loadDisabledPackages();
        String readMode = prefs.getString(KEY_READ_MODE, "selected");
        boolean matchesMode;
        if ("all".equals(readMode)) {
            matchesMode = true;
        } else if ("important".equals(readMode)) {
            matchesMode = isImportantPackageOrMessage(pkg, appName, sender, message);
        } else if ("off".equals(readMode)) {
            matchesMode = isPackageMonitored(pkg, notificationProfileId, monitored, disabled)
                || isImportantPackageOrMessage(pkg, appName, sender, message);
        } else {
            matchesMode = isPackageMonitored(pkg, notificationProfileId, monitored, disabled);
        }
        boolean supportedWorkSource = isWorkAssistantSourcePackage(pkg, appName);
        boolean workHistorySource = workAssistantEnabled && supportedWorkSource;
        boolean readerEligible = readerEnabled && matchesMode && !disabled.contains(pkg)
            && !"off".equals(readMode);

        // A locally parsed deposit always proceeds, regardless of notification-reader
        // selection, proactive-AI toggle, API connectivity, or customer-match outcome.
        if (!readerEligible && !workHistorySource && !depositDetected) return;

        purgeExpiredDedupeEntries(now);
        String recentKey = notificationProfileId + "|" + pkg + "|" + notificationTag + "|" + notifId + "|" + message;
        Long prevTs = recentMessageCache.get(recentKey);
        if (prevTs != null && (now - prevTs) < DEDUPE_WINDOW_MS) {
            Log.i(TAG, "NOTIFICATION_DEDUPED_3S package=" + pkg + " profile=" + notificationProfileId);
            return;
        }
        recentMessageCache.put(recentKey, now);
        if (mainHandler != null) {
            mainHandler.postDelayed(() -> recentMessageCache.remove(recentKey, now), DEDUPE_WINDOW_MS);
        }
        if (readerEnabled) ensureForegroundServiceAlive(this);

        String uniqueKey = notificationProfileId + "|" + pkg + "|" + notificationTag + "|" + notifId + "|" + postTime + "|" + message;
        String displayContent = (!sender.isEmpty() && !"Thông báo".equals(sender) && !sender.equals(appName))
            ? (sender + ": " + message) : message;
        String timeStr = new SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(new Date(postTime));
        String logLine = "Đã nhận thông báo: " + appName + " - " + displayContent + " - " + timeStr;
        Log.i(TAG, logLine);

        String cleanApp = appName.trim().isEmpty() ? pkg : appName.trim();
        String cleanSender = sender.trim();
        String cleanMsg = message.replaceAll("\\s+", " ").trim();
        String ordinarySpoken = (!cleanSender.isEmpty() && !"Thông báo".equals(cleanSender) && !cleanSender.equalsIgnoreCase(cleanApp))
            ? ("Thông báo từ " + cleanApp + ". " + cleanSender + ": " + cleanMsg)
            : ("Thông báo từ " + cleanApp + ". " + cleanMsg);

        boolean newDeposit = false;
        String depositSpeech = "";
        if (depositDetected) {
            String from = cleanSender.isEmpty() || "Thông báo".equals(cleanSender) ? "khách chưa xác định" : cleanSender;
            depositSpeech = "Vĩ Lương Business vừa nhận thông báo có khoản tiền vào "
                + DepositNotificationDetector.formatSpeechAmount(depositAmount)
                + " từ " + cleanApp + ", người gửi " + from
                + ". Đã lưu bản ghi giao dịch để tạo nháp chốt đơn chờ xác nhận. Cần ghép khách và máy nếu chưa nhận diện được.";
            // Persist the recoverable notification BEFORE committing the dedupe marker.
            // If Android kills this service between these writes, the next app launch
            // can still rebuild the pending draft from KEY_RECENT_NOTIF_JSON.
            recordRecentNotification(
                uniqueKey, notifId, postTime, pkg, cleanApp, cleanSender, cleanMsg, logLine,
                depositSpeech, true, depositAmount, depositDedupKey, notificationProfileId, notificationTag
            );
            newDeposit = markDepositDedupKeyIfNew(depositDedupKey, now);
            if (newDeposit) {
                showDepositSystemNotification(depositDedupKey, cleanApp, cleanSender, depositAmount, depositSpeech);
                // Assistant TTS is a local system-TTS queue, not an AI/API operation and
                // is independent of the notification-reader TTS and Work Assistant gate.
                AudioCoordinator.getInstance(this).enqueueAssistantSpeech(
                    depositSpeech, false, "WORK_DEPOSIT:" + depositDedupKey, null);
                Log.i(TAG, "DEPOSIT_NOTIFICATION_QUEUED_FOR_DRAFT key=" + depositDedupKey + " amount=" + depositAmount);
            } else {
                Log.i(TAG, "DEPOSIT_DUPLICATE_SUPPRESSED key=" + depositDedupKey);
            }
        } else {
            recordRecentNotification(
                uniqueKey, notifId, postTime, pkg, cleanApp, cleanSender, cleanMsg, logLine,
                ordinarySpoken, false, 0L, "", notificationProfileId, notificationTag
            );
        }

        boolean ttsEnabled = readerEligible
            && prefs.getBoolean(KEY_TTS_ENABLED, true)
            && !shouldSuppressSpeechForDnd(this);
        boolean workAssistantAudioActive = prefs.getBoolean(KEY_WORK_ASSISTANT_AUDIO_ACTIVE, false);
        boolean willSpeakNative = !depositDetected && ttsEnabled && !workAssistantAudioActive;
        Log.i(TAG, "NOTIFICATION_ROUTE: readerEnabled=" + readerEnabled
            + ", readerEligible=" + readerEligible
            + ", workHistorySource=" + workHistorySource
            + ", depositDetected=" + depositDetected
            + ", depositNew=" + newDeposit
            + ", ordinaryTts=" + willSpeakNative);

        ViLuongBridgePlugin.emitNotificationEvent(
            uniqueKey,
            notifId,
            postTime,
            pkg,
            cleanApp,
            cleanSender,
            cleanMsg,
            logLine,
            depositDetected || willSpeakNative,
            depositDetected || ttsEnabled,
            notificationProfileId,
            notificationTag,
            depositDetected,
            depositAmount,
            depositDedupKey
        );

        if (willSpeakNative) {
            final String utteranceId = "NOTIFY_READ_ONLY:" + uniqueKey;
            AudioCoordinator.getInstance(this).enqueueNotificationSpeech(ordinarySpoken, false, () ->
                Log.i(TAG, utteranceId + " completed; read-only notification speech only.")
            );
        }
    }

    @Override
    public void onDestroy() {
        recordNotificationListenerState("service_destroyed", "NotificationListenerService onDestroy");
        listenerConnected = false;
        activeInstance = null;
        super.onDestroy();
    }
}
