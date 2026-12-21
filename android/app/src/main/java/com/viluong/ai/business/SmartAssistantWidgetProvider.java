package com.viluong.ai.business;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

/** 4x2 Liquid Glass assistant tasks and notification widget. */
public class SmartAssistantWidgetProvider extends AppWidgetProvider {
    public static final String PREFS = "vl_smart_assistant_home_widget";
    public static void refresh(Context c) {
        AppWidgetManager m=AppWidgetManager.getInstance(c);
        int[] ids=m.getAppWidgetIds(new ComponentName(c,SmartAssistantWidgetProvider.class));
        new SmartAssistantWidgetProvider().onUpdate(c,m,ids);
    }
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        SharedPreferences p=c.getSharedPreferences(PREFS,Context.MODE_PRIVATE);
        for(int id:ids){
            RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.widget_smart_assistant);
            v.setTextViewText(R.id.smart_widget_summary,p.getString("summary","Hôm nay có việc cần xử lý"));
            v.setTextViewText(R.id.smart_widget_task1,p.getString("task1","☑  Kiểm tra đơn hàng mới"));
            v.setTextViewText(R.id.smart_widget_task2,p.getString("task2","•  Nhắc công nợ khách hàng"));
            v.setTextViewText(R.id.smart_widget_footer,p.getString("footer","Chạm để xem lịch sử trợ lý"));
            Intent mic=new Intent(c,WidgetActionReceiver.class).setAction(WeatherCalendarWidgetProvider.ACTION_MIC).putExtra("widget_source","assistant");
            v.setOnClickPendingIntent(R.id.smart_widget_mic,PendingIntent.getBroadcast(c,6100+id,mic,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));
            Intent open=new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP);
            v.setOnClickPendingIntent(R.id.smart_widget_root,PendingIntent.getActivity(c,6200+id,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));
            m.updateAppWidget(id,v);
        }
    }
}
