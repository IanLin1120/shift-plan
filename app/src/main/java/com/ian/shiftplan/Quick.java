package com.ian.shiftplan;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.service.quicksettings.TileService;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/** 鬧鐘群組的快速開關：通知列常駐通知、控制中心（快速設定）按鈕、桌面小工具。狀態存在原生端，App 打開時同步回網頁。 */
final class Quick {
    private Quick() { }
    static final String ACT_CAT = "com.ian.shiftplan.CAT", ACT_SLEEP = "com.ian.shiftplan.SLEEP", CH = "quick";
    static final int NID = 9;

    static JSONArray cats(Context c) { try { return new JSONArray(Sched.sp(c).getString("cats", "[]")); } catch (Exception e) { return new JSONArray(); } }
    static boolean catOff(Context c, String id) { if (id == null || id.isEmpty()) return false; JSONArray a = cats(c); for (int i = 0; i < a.length(); i++) { JSONObject o = a.optJSONObject(i); if (o != null && id.equals(o.optString("id"))) return !o.optBoolean("on", true); } return false; }

    /** 切換某個分類（從通知、快速設定、小工具） */
    static void toggle(Context c, String id) {
        try {
            JSONArray a = cats(c); boolean on = true; String name = "";
            for (int i = 0; i < a.length(); i++) { JSONObject o = a.getJSONObject(i); if (id.equals(o.optString("id"))) { on = !o.optBoolean("on", true); o.put("on", on); name = o.optString("name"); } }
            Sched.sp(c).edit().putString("cats", a.toString()).apply();
            JSONObject x = new JSONObject(); x.put("kind", "cat"); x.put("ref", id); x.put("on", on); x.put("a", "set");
            JSONArray L; try { L = new JSONArray(Sched.sp(c).getString("acts", "[]")); } catch (Exception e) { L = new JSONArray(); } L.put(x); Sched.sp(c).edit().putString("acts", L.toString()).apply();
            Sched.reschedule(c); Sched.vibrate(c, new long[]{0, 35}); refresh(c); MainActivity.emit("act", "{}");
            android.widget.Toast.makeText(c, name + (on ? " 鬧鐘已開啟" : " 鬧鐘已關閉"), android.widget.Toast.LENGTH_SHORT).show();
        } catch (Throwable e) { }
    }
    /** 下一個會響的鬧鐘 */
    static JSONObject next(Context c) {
        JSONArray a = Sched.trigs(c); JSONObject best = null; long now = System.currentTimeMillis();
        for (int i = 0; i < a.length(); i++) { JSONObject t = a.optJSONObject(i); if (t == null || !"alarm".equals(t.optString("kind")) || t.optLong("at") < now || catOff(c, t.optString("catId"))) continue; if (best == null || t.optLong("at") < best.optLong("at")) best = t; }
        return best;
    }
    static String when(long at) { Calendar n = Calendar.getInstance(), t = Calendar.getInstance(); t.setTimeInMillis(at); int d = t.get(Calendar.DAY_OF_YEAR) - n.get(Calendar.DAY_OF_YEAR) + (t.get(Calendar.YEAR) - n.get(Calendar.YEAR)) * 365;
        String hm = new SimpleDateFormat("HH:mm", Locale.TAIWAN).format(new Date(at)); return (d == 0 ? "今天 " : d == 1 ? "明天 " : new SimpleDateFormat("M/d(E) ", Locale.TAIWAN).format(new Date(at))) + hm; }
    static PendingIntent catPi(Context c, String id, int req) { return PendingIntent.getBroadcast(c, req, new Intent(c, AlarmReceiver.class).setAction(ACT_CAT).putExtra("id", id), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }
    static PendingIntent sleepPi(Context c) { return PendingIntent.getBroadcast(c, 880, new Intent(c, AlarmReceiver.class).setAction(ACT_SLEEP), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE); }

    static void refresh(Context c) { try { notif(c); } catch (Throwable e) { } try { widgets(c); } catch (Throwable e) { } try { for (int i = 1; i <= 4; i++) TileService.requestListeningState(c, new ComponentName(c, "com.ian.shiftplan.CatTile" + i)); } catch (Throwable e) { } SleepTile.refresh(c); }

    static void notif(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (!Sched.sp(c).getBoolean("qsNotif", false)) { nm.cancel(NID); return; }
        if (Build.VERSION.SDK_INT >= 26) { NotificationChannel ch = new NotificationChannel(CH, "鬧鐘快速開關", NotificationManager.IMPORTANCE_LOW); ch.setShowBadge(false); nm.createNotificationChannel(ch); }
        JSONObject n = next(c); JSONArray a = cats(c);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_stat).setOngoing(true).setShowWhen(false).setOnlyAlertOnce(true).setVisibility(Notification.VISIBILITY_PUBLIC)   /* 鎖定畫面也看得到下一個鬧鐘 */
            .setContentTitle(n == null ? "目前沒有會響的鬧鐘" : "下一個鬧鐘 " + when(n.optLong("at")))
            .setContentText(n == null ? "點按鈕可開關鬧鐘分類" : n.optString("title"))
            .setContentIntent(PendingIntent.getActivity(c, 881, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        for (int i = 0; i < Math.min(3, a.length()); i++) { JSONObject o = a.optJSONObject(i); boolean on = o.optBoolean("on", true);
            b.addAction(new Notification.Action.Builder(null, o.optString("icon") + o.optString("name") + (on ? "：開" : "：關"), catPi(c, o.optString("id"), 700 + i)).build()); }
        nm.notify(NID, b.build());
    }
    static void widgets(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c); int[] ids = m.getAppWidgetIds(new ComponentName(c, AlarmWidget.class));
        if (ids != null && ids.length > 0) { RemoteViews v = view(c); for (int id : ids) m.updateAppWidget(id, v); }
        int[] nx = m.getAppWidgetIds(new ComponentName(c, NextWidget.class));
        if (nx != null && nx.length > 0) { RemoteViews v = nextView(c); for (int id : nx) m.updateAppWidget(id, v); }
    }
    /** 下一個鬧鐘小工具的畫面 */
    static RemoteViews nextView(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_next); JSONObject n = next(c);
        if (n == null) { v.setTextViewText(R.id.nTime, "--:--"); v.setTextViewText(R.id.nDay, ""); v.setTextViewText(R.id.nTitle, "沒有會響的鬧鐘"); }
        else { long at = n.optLong("at"); v.setTextViewText(R.id.nTime, new SimpleDateFormat("HH:mm", Locale.TAIWAN).format(new Date(at)));
            v.setTextViewText(R.id.nDay, when(at).replaceAll(" ?\\d\\d:\\d\\d$", "")); v.setTextViewText(R.id.nTitle, (n.optString("icon").isEmpty() ? "" : n.optString("icon") + " ") + n.optString("title")); }
        v.setOnClickPendingIntent(R.id.nRoot, PendingIntent.getActivity(c, 883, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }
    static RemoteViews view(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget);
        JSONObject n = next(c);
        v.setTextViewText(R.id.wNext, n == null ? "--:--" : new SimpleDateFormat("HH:mm", Locale.TAIWAN).format(new Date(n.optLong("at"))));
        v.setTextViewText(R.id.wInfo, n == null ? "沒有會響的鬧鐘" : when(n.optLong("at")).replaceAll(" \\d\\d:\\d\\d$", "") + "・" + n.optString("title"));
        v.setOnClickPendingIntent(R.id.wTop, PendingIntent.getActivity(c, 882, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        int[] bt = {R.id.wC1, R.id.wC2, R.id.wC3, R.id.wC4}; JSONArray a = cats(c);
        for (int i = 0; i < 4; i++) {
            if (i < a.length()) { JSONObject o = a.optJSONObject(i); boolean on = o.optBoolean("on", true); String nm = o.optString("name"); if (nm.length() > 4) nm = nm.substring(0, 4);
                v.setViewVisibility(bt[i], android.view.View.VISIBLE); v.setTextViewText(bt[i], o.optString("icon") + "\n" + nm);
                v.setInt(bt[i], "setBackgroundResource", on ? R.drawable.wg_on : R.drawable.wg_off); v.setTextColor(bt[i], on ? 0xFFFFFFFF : 0xFF7D6C57);
                v.setOnClickPendingIntent(bt[i], catPi(c, o.optString("id"), 720 + i)); }
            else v.setViewVisibility(bt[i], android.view.View.GONE);
        }
        boolean sl = Dnd.isOn(c) && Sched.sp(c).getBoolean("sleepOwned", false);
        v.setTextViewText(R.id.wSleep, (sl ? "🌙" : "☀️") + "\n睡眠"); v.setInt(R.id.wSleep, "setBackgroundResource", sl ? R.drawable.wg_night : R.drawable.wg_off); v.setTextColor(R.id.wSleep, sl ? 0xFFFFFFFF : 0xFF7D6C57);
        v.setOnClickPendingIntent(R.id.wSleep, sleepPi(c));
        return v;
    }
    static void sleepToggle(Context c) {
        if (!Dnd.allowed(c)) { try { c.startActivity(new Intent(android.provider.Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Throwable t) { } return; }
        if (Dnd.isOn(c) && Sched.sp(c).getBoolean("sleepOwned", false)) Dnd.off(c); else Dnd.on(c);
        Sched.vibrate(c, new long[]{0, 40}); MainActivity.emit("act", "{}");
    }
}
