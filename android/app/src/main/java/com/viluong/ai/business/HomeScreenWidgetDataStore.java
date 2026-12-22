package com.viluong.ai.business;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

/** Stores only compact, display-ready aggregates for launcher widgets. */
public final class HomeScreenWidgetDataStore {
    private static final String PREFS = "vl_home_screen_widgets";
    private static final String KEY_SNAPSHOT = "snapshot_json";

    private HomeScreenWidgetDataStore() { }

    public static void save(Context context, JSONObject snapshot) {
        if (context == null || snapshot == null) return;
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_SNAPSHOT, snapshot.toString())
            .apply();
    }

    public static JSONObject read(Context context) {
        if (context == null) return new JSONObject();
        SharedPreferences preferences = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String raw = preferences.getString(KEY_SNAPSHOT, "{}");
        try {
            return new JSONObject(raw == null ? "{}" : raw);
        } catch (Exception ignored) {
            return new JSONObject();
        }
    }

    public static int refreshAll(Context context) {
        if (context == null) return 0;
        int count = 0;
        count += WeatherCalendarWidgetProvider.refreshAll(context);
        count += BusinessDashboardWidgetProvider.refreshAll(context);
        count += AssistantTodayWidgetProvider.refreshAll(context);
        return count;
    }

    static int widgetCount(Context context, Class<?> provider) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, provider));
        return ids == null ? 0 : ids.length;
    }
}
