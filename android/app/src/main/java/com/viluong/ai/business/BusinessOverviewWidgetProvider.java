package com.viluong.ai.business;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

/** 4x2 Liquid Glass business snapshot. Values can be refreshed by the app through the named preferences. */
public class BusinessOverviewWidgetProvider extends AppWidgetProvider {
    public static final String PREFS = "vl_business_home_widget";
    public static void refresh(Context c) {
        AppWidgetManager m=AppWidgetManager.getInstance(c);
        int[] ids=m.getAppWidgetIds(new ComponentName(c,BusinessOverviewWidgetProvider.class));
        new BusinessOverviewWidgetProvider().onUpdate(c,m,ids);
    }
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        SharedPreferences p=c.getSharedPreferences(PREFS,Context.MODE_PRIVATE);
        for(int id:ids){
            RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.widget_business_overview);
            v.setTextViewText(R.id.business_orders,p.getString("orders","Mở ứng dụng"));
            v.setTextViewText(R.id.business_debt,p.getString("debt","Chưa đồng bộ"));
            v.setTextViewText(R.id.business_stock,p.getString("stock","Chưa đồng bộ"));
            v.setTextViewText(R.id.business_footer,p.getString("footer","Chạm để mở báo cáo kinh doanh"));
            Intent mic=new Intent(c,WidgetActionReceiver.class).setAction(WeatherCalendarWidgetProvider.ACTION_MIC).putExtra("widget_source","business");
            v.setOnClickPendingIntent(R.id.business_widget_mic,PendingIntent.getBroadcast(c,5100+id,mic,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));
            Intent open=new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP);
            v.setOnClickPendingIntent(R.id.business_widget_root,PendingIntent.getActivity(c,5200+id,open,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE));
            m.updateAppWidget(id,v);
        }
    }
}
