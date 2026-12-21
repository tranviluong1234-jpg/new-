package com.viluong.ai.business;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;

public class WidgetActionReceiver extends BroadcastReceiver {
    private static long lastUserPresent;

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent == null ? "" : intent.getAction();

        if (Intent.ACTION_DATE_CHANGED.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            WeatherCalendarWidgetProvider.refreshAll(context);
            return;
        }

        if (Intent.ACTION_USER_PRESENT.equals(action)) {
            long now = SystemClock.elapsedRealtime();
            synchronized (WidgetActionReceiver.class) {
                if (now - lastUserPresent < 5000) return;
                lastUserPresent = now;
            }
            WeatherCalendarWidgetProvider.refreshAll(context);
            return;
        }

        if (WeatherCalendarWidgetProvider.ACTION_REFRESH_WEATHER.equals(action)
                || WeatherCalendarWidgetProvider.ACTION_PERIODIC_WEATHER.equals(action)) {
            BroadcastReceiver.PendingResult pendingResult = goAsync();
            WeatherCalendarWidgetProvider.refreshWeather(context, pendingResult::finish);
            return;
        }

        if (WeatherCalendarWidgetProvider.ACTION_NEXT_STYLE.equals(action)) {
            android.content.SharedPreferences prefs = context.getSharedPreferences(
                    "vl_weather_calendar_widget", Context.MODE_PRIVATE);
            WeatherCalendarWidgetProvider.setStyle(context, (prefs.getInt("style", 0) + 1) % 5);
            return;
        }

        if (WeatherCalendarWidgetProvider.ACTION_MIC.equals(action)) {
            try {
                Intent wake = new Intent(context, FloatingBubbleService.class)
                        .setAction(FloatingBubbleService.ACTION_START_WAKE_SESSION)
                        .setData(android.net.Uri.parse("viluong://widget/mic/receiver"));
                wake.putExtra(FloatingBubbleService.EXTRA_TRIGGER, "widget_mic");
                wake.putExtra(FloatingBubbleService.EXTRA_REMAINDER, "");
                wake.putExtra(FloatingBubbleService.EXTRA_IS_LOCKED, false);
                wake.putExtra(FloatingBubbleService.EXTRA_START_LISTENING, true);
                context.startService(wake);
            } catch (Exception error) {
                android.util.Log.e("VLWidgetAction", "Không thể hiển thị bong bóng trợ lý từ widget microphone.", error);
            }
        }
    }
}
