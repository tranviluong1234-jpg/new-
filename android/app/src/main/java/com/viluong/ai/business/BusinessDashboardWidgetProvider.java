package com.viluong.ai.business;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.text.NumberFormat;
import java.util.Locale;

/** Live business KPI launcher widget. Data is pushed from the app's current SQLite/local state. */
public class BusinessDashboardWidgetProvider extends AppWidgetProvider {
    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        render(context, manager, ids);
    }

    public static int refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, BusinessDashboardWidgetProvider.class));
        render(context, manager, ids);
        return ids == null ? 0 : ids.length;
    }

    private static void render(Context context, AppWidgetManager manager, int[] ids) {
        if (ids == null || ids.length == 0) return;
        JSONObject data = HomeScreenWidgetDataStore.read(context);
        String orders = Integer.toString(Math.max(0, data.optInt("ordersCount", 0)));
        String debt = compactMoney(Math.max(0L, data.optLong("debtTotal", 0L)));
        String stock = NumberFormat.getIntegerInstance(new Locale("vi", "VN"))
            .format(Math.max(0, data.optInt("inventoryUnits", 0)));

        for (int id : ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_business_dashboard);
            views.setTextViewText(R.id.business_widget_orders, orders);
            views.setTextViewText(R.id.business_widget_debt, debt);
            views.setTextViewText(R.id.business_widget_inventory, stock);
            views.setTextViewText(R.id.business_widget_updated,
                data.optString("updatedLabel", "Đồng bộ theo dữ liệu ứng dụng"));

            Intent mic = new Intent(context, WidgetActionReceiver.class)
                .setAction(WeatherCalendarWidgetProvider.ACTION_MIC);
            views.setOnClickPendingIntent(R.id.business_widget_mic,
                PendingIntent.getBroadcast(context, 5100 + id, mic,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));

            Intent open = new Intent(context, MainActivity.class)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            views.setOnClickPendingIntent(R.id.business_widget_root,
                PendingIntent.getActivity(context, 5200 + id, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            manager.updateAppWidget(id, views);
        }
    }

    private static String compactMoney(long value) {
        if (value >= 1_000_000_000L) return String.format(Locale.US, "%.1f tỷ", value / 1_000_000_000d);
        if (value >= 1_000_000L) return String.format(Locale.US, "%.1f tr", value / 1_000_000d);
        return NumberFormat.getIntegerInstance(new Locale("vi", "VN")).format(value) + " đ";
    }
}
