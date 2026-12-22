package com.viluong.ai.business;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

/** Today's assistant tasks; only current, active app data is mirrored into this widget. */
public class AssistantTodayWidgetProvider extends AppWidgetProvider {
    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        render(context, manager, ids);
    }

    public static int refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, AssistantTodayWidgetProvider.class));
        render(context, manager, ids);
        return ids == null ? 0 : ids.length;
    }

    private static void render(Context context, AppWidgetManager manager, int[] ids) {
        if (ids == null || ids.length == 0) return;
        JSONObject data = HomeScreenWidgetDataStore.read(context);
        String today = java.time.LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toString();
        boolean snapshotIsToday = today.equals(data.optString("taskDate", ""));
        JSONArray tasks = snapshotIsToday ? data.optJSONArray("taskLines") : null;
        int taskCount = tasks == null ? 0 : tasks.length();
        String[] lines = new String[3];
        for (int i = 0; i < lines.length; i++) {
            String value = tasks != null && i < tasks.length() ? tasks.optString(i, "") : "";
            lines[i] = value == null || value.trim().isEmpty() ? "" : value.trim();
        }
        if (!snapshotIsToday) lines[0] = "Mở ứng dụng để đồng bộ việc hôm nay";
        else if (taskCount == 0) lines[0] = "Hôm nay chưa có việc cần xử lý";

        for (int id : ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_assistant_today);
            views.setTextViewText(R.id.assistant_widget_count, taskCount + " việc cần xử lý hôm nay");
            views.setTextViewText(R.id.assistant_widget_task1, lines[0]);
            views.setTextViewText(R.id.assistant_widget_task2, lines[1]);
            views.setTextViewText(R.id.assistant_widget_task3, lines[2]);

            Intent mic = new Intent(context, WidgetActionReceiver.class)
                .setAction(WeatherCalendarWidgetProvider.ACTION_MIC);
            views.setOnClickPendingIntent(R.id.assistant_widget_mic,
                PendingIntent.getBroadcast(context, 6100 + id, mic,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));

            Intent open = new Intent(context, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            views.setOnClickPendingIntent(R.id.assistant_widget_root,
                PendingIntent.getActivity(context, 6200 + id, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            manager.updateAppWidget(id, views);
        }
    }
}
