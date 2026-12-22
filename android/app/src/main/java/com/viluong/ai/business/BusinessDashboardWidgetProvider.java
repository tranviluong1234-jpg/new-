package com.viluong.ai.business;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.util.Locale;

public class BusinessDashboardWidgetProvider extends AppWidgetProvider {
    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, BusinessDashboardWidgetProvider.class));
        if (ids == null || ids.length == 0) return;
        SharedPreferences p = context.getSharedPreferences("vl_dashboard_widgets", Context.MODE_PRIVATE);
        for (int id : ids) {
            RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.widget_business_dashboard);
            v.setTextViewText(R.id.widget_metric_1, "Đơn hàng: " + p.getInt("order_count", 0));
            long debt = Math.max(0L, p.getLong("debt_total", 0L));
            v.setTextViewText(R.id.widget_metric_2, "Công nợ: " + NumberFormat.getNumberInstance(new Locale("vi","VN")).format(debt) + " đ");
            v.setTextViewText(R.id.widget_metric_3, "Tồn kho: " + p.getInt("inventory_count", 0));
            Intent mic = new Intent(context, WidgetActionReceiver.class).setAction(WeatherCalendarWidgetProvider.ACTION_MIC);
            v.setOnClickPendingIntent(R.id.widget_mic, PendingIntent.getBroadcast(context, 5100 + id, mic, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            Intent open = new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            v.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(context, 5200 + id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            manager.updateAppWidget(id, v);
        }
    }
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { refreshAll(c); }
}
