package com.ian.shiftplan;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** 桌面小工具：下一個鬧鐘、前 4 個鬧鐘分類開關、睡眠模式 */
public class AlarmWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { android.widget.RemoteViews v = Quick.view(c); for (int id : ids) m.updateAppWidget(id, v); }
}
