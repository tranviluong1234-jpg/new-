package com.viluong.ai.business;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

public class SmartAssistantWidgetProvider extends AppWidgetProvider {
    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, SmartAssistantWidgetProvider.class));
        if (ids == null || ids.length == 0) return;
        SharedPreferences p = context.getSharedPreferences("vl_dashboard_widgets", Context.MODE_PRIVATE);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_smart_assistant);
            v.setTextViewText(R.id.widget_metric_1, "Thông báo mới: " + p.getInt("unread_notifications", 0));
            v.setTextViewText(R.id.widget_metric_2, "Việc cần xử lý: " + p.getInt("pending_actions", 0));
            String reminder = p.getString("reminder_text", "Chưa có việc cần nhắc");
            v.setTextViewText(R.id.widget_metric_3, "Nhắc việc: " + p.getInt("reminder_count", 0) + " · " + reminder);
            Intent mic = new Intent(context, WidgetActionReceiver.class).setAction(WeatherCalendarWidgetProvider.ACTION_MIC);
            v.setOnClickPendingIntent(R.id.widget_mic, PendingIntent.getBroadcast(context, 6100 + id, mic, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            Intent open = new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            v.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(context, 6200 + id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            manager.updateAppWidget(id, v);
        }
    }
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { refreshAll(c); }
}
