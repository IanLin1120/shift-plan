package com.ian.shiftplan;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

/** 下一個鬧鐘小工具（桌面與鎖定畫面都能放）：時間、哪一天、鬧鐘名稱 */
public class NextWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { android.widget.RemoteViews v = Quick.nextView(c); for (int id : ids) m.updateAppWidget(id, v); }
}
