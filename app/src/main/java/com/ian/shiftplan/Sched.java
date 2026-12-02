package com.ian.shiftplan;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;

import org.json.JSONArray;
import org.json.JSONObject;

/** 排程中心：網頁算好的提醒清單存在這裡，用 AlarmManager 排「下一個鬧鐘」和「下一個提醒」；響了之後處理、再排下一個。App 關掉、重開機都會照常響。 */
final class Sched {
    static final String P = "sched", CH_ALARM = "alarm2", CH_VIB = "remind_vib2", CH_SND = "remind_snd2", CH_FULL = "remind_full2", CH_INFO = "info", CH_RUN = "ring_run";
    static final String ACT_FIRE = "com.ian.shiftplan.FIRE", ACT_DO = "com.ian.shiftplan.DO";
    static final int REQ_ALARM = 101, REQ_REM = 102;
    private Sched() { }

    static SharedPreferences sp(Context c) { return c.getSharedPreferences(P, Context.MODE_PRIVATE); }
    static JSONArray trigs(Context c) { try { return new JSONArray(sp(c).getString("trigs", "[]")); } catch (Exception e) { return new JSONArray(); } }
    static void saveTrigs(Context c, JSONArray a) { sp(c).edit().putString("trigs", a.toString()).apply(); }

    /** 網頁送來新的清單 */
    static void set(Context c, String json) {
        try {
            JSONObject o = new JSONObject(json);
            JSONArray a = o.optJSONArray("trigs"); if (a == null) a = new JSONArray();
            /* 保留手機端自己加的（小睡、延後） */
            JSONArray old = trigs(c), keep = new JSONArray(); long now = System.currentTimeMillis();
            for (int i = 0; i < old.length(); i++) { JSONObject t = old.getJSONObject(i); if (t.optBoolean("local") && t.optLong("at") > now - 60000) keep.put(t); }
            for (int i = 0; i < keep.length(); i++) a.put(keep.get(i));
            saveTrigs(c, a);
            android.content.SharedPreferences.Editor ed = sp(c).edit(); if (o.has("cats")) ed.putString("cats", o.getJSONArray("cats").toString()); if (o.has("qsNotif")) ed.putBoolean("qsNotif", o.optBoolean("qsNotif")); if (o.has("sleep")) ed.putString("sleepCfg", o.getJSONObject("sleep").toString()); ed.apply();
            if (o.has("sleepOn")) { boolean on = o.optBoolean("sleepOn"); if (!on) sp(c).edit().putBoolean("sleepOwned", false).apply(); }
        } catch (Exception e) { }
        reschedule(c); Quick.refresh(c);
    }
    static void addLocal(Context c, JSONObject t) { try { t.put("local", true); JSONArray a = trigs(c); a.put(t); saveTrigs(c, a); } catch (Exception e) { } reschedule(c); }

    static PendingIntent firePi(Context c, int req) {
        Intent i = new Intent(c, AlarmReceiver.class).setAction(ACT_FIRE).putExtra("req", req);
        return PendingIntent.getBroadcast(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static boolean canExact(Context c) { AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE); return Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms(); }

    /** 找出下一個鬧鐘、下一個提醒，交給系統 */
    static void reschedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        JSONArray a = trigs(c); long now = System.currentTimeMillis(), nA = Long.MAX_VALUE, nR = Long.MAX_VALUE; int cnt = 0;
        JSONArray live = new JSONArray();
        for (int i = 0; i < a.length(); i++) {
            JSONObject t = a.optJSONObject(i); if (t == null) continue; long at = t.optLong("at"); if (at < now - 120000) continue;
            live.put(t); if ("alarm".equals(t.optString("kind")) && Quick.catOff(c, t.optString("catId"))) continue; cnt++;
            if ("alarm".equals(t.optString("kind"))) { if (at < nA) nA = at; } else if (at < nR) nR = at;
        }
        if (live.length() != a.length()) saveTrigs(c, live);
        sp(c).edit().putInt("count", cnt).putLong("next", Math.min(nA, nR) == Long.MAX_VALUE ? 0 : Math.min(nA, nR)).putLong("nextR", nR == Long.MAX_VALUE ? 0 : nR).putLong("nextA", nA == Long.MAX_VALUE ? 0 : nA).apply();
        try {
            PendingIntent pa = firePi(c, REQ_ALARM), pr = firePi(c, REQ_REM);
            am.cancel(pa); am.cancel(pr);
            if (nA != Long.MAX_VALUE) {
                Intent show = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                PendingIntent ps = PendingIntent.getActivity(c, 7, show, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                if (canExact(c)) am.setAlarmClock(new AlarmManager.AlarmClockInfo(Math.max(nA, now + 1000), ps), pa);
                else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, Math.max(nA, now + 1000), pa);
            }
            if (nR != Long.MAX_VALUE) {
                /* 代辦／計劃／進度也用「鬧鐘等級」排程：OPPO、小米等手機把 App 滑掉或關螢幕時，一般精確排程常被延後甚至擋掉，鬧鐘等級才會準時 */
                Intent show = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                PendingIntent ps = PendingIntent.getActivity(c, 8, show, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                if (canExact(c)) am.setAlarmClock(new AlarmManager.AlarmClockInfo(Math.max(nR, now + 1000), ps), pr);
                else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, Math.max(nR, now + 1000), pr);
            }
        } catch (Throwable e) { }
    }

    /** 時間到：處理所有到期的項目 */
    static void fire(Context c) {
        JSONArray a = trigs(c), rest = new JSONArray(); long now = System.currentTimeMillis(); boolean rang = false;
        for (int i = 0; i < a.length(); i++) {
            JSONObject t = a.optJSONObject(i); if (t == null) continue; long at = t.optLong("at");
            if (at > now + 30000) { rest.put(t); continue; }
            if (at < now - 15 * 60000) continue;   /* 太久以前（例如關機期間）就不補響 */
            String k = t.optString("kind");
            try {
                if ("alarm".equals(k)) { if (Quick.catOff(c, t.optString("catId"))) continue;
                    if (t.optBoolean("sleepOff")) Dnd.offIfOwned(c);
                    if (!rang) { rang = true; AlarmService.start(c, t); }
                } else if ("sleepoff".equals(k)) Dnd.offIfOwned(c);
                else if ("sleepon".equals(k)) Dnd.on(c);
                else remind(c, t);
            } catch (Throwable e) { }
        }
        saveTrigs(c, rest); reschedule(c); Quick.refresh(c);
        MainActivity.emit("resched", "{}");
    }

    /* ---------- 通知頻道 ---------- */
    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        NotificationChannel al = new NotificationChannel(CH_ALARM, "鬧鐘", NotificationManager.IMPORTANCE_HIGH);
        al.setDescription("鬧鐘響鈴（聲音由 App 播放）"); al.setSound(null, null); al.enableVibration(false); al.setBypassDnd(true); al.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC); nm.createNotificationChannel(al);
        for (String old : new String[]{"remind_vib", "remind_snd", "remind_full"}) { try { nm.deleteNotificationChannel(old); } catch (Throwable e) { } }
        NotificationChannel v = new NotificationChannel(CH_VIB, "震動＋通知", NotificationManager.IMPORTANCE_HIGH);
        v.setSound(null, null); v.enableVibration(true); v.setVibrationPattern(VIB_STRONG); v.setBypassDnd(true); v.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC); nm.createNotificationChannel(v);
        NotificationChannel s = new NotificationChannel(CH_SND, "通知（響鈴）", NotificationManager.IMPORTANCE_HIGH);
        s.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION), new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        s.enableVibration(true); s.setVibrationPattern(new long[]{0, 500, 250, 500}); s.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC); nm.createNotificationChannel(s);
        NotificationChannel f = new NotificationChannel(CH_FULL, "全螢幕提醒", NotificationManager.IMPORTANCE_HIGH);
        f.setSound(null, null); f.enableVibration(false); f.setBypassDnd(true); f.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC); nm.createNotificationChannel(f);
        NotificationChannel in = new NotificationChannel(CH_INFO, "一般訊息", NotificationManager.IMPORTANCE_DEFAULT); nm.createNotificationChannel(in);
        NotificationChannel run = new NotificationChannel(CH_RUN, "響鈴中（背景）", NotificationManager.IMPORTANCE_LOW); run.setSound(null, null); run.enableVibration(false); run.setShowBadge(false); nm.createNotificationChannel(run);
    }

    /** 明顯的震動：長、短、長，重複兩次 */
    static final long[] VIB_STRONG = {0, 700, 250, 700, 250, 700, 600, 700, 250, 700};
    static int nid(JSONObject t) { return 2000 + (t.optString("ref", t.optString("id")).hashCode() & 0x3fffffff) % 100000; }
    static PendingIntent doPi(Context c, JSONObject t, String act, int k) {
        Intent i = new Intent(c, AlarmReceiver.class).setAction(ACT_DO).putExtra("a", act).putExtra("trig", t.toString());
        return PendingIntent.getBroadcast(c, nid(t) * 4 + k, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static PendingIntent openPi(Context c, JSONObject t) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("open", t.toString());
        return PendingIntent.getActivity(c, nid(t), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** 代辦／計劃／進度的提醒：依使用者勾選的方式 */
    static void remind(Context c, JSONObject t) {
        channels(c);
        JSONArray m = t.optJSONArray("modes"); boolean vib = false, vibn = false, notif = false, full = false;
        if (m != null) for (int i = 0; i < m.length(); i++) { String s = m.optString(i); if ("vib".equals(s)) vib = true; else if ("vibn".equals(s)) vibn = true; else if ("notif".equals(s)) notif = true; else if ("full".equals(s)) full = true; }
        if (!vib && !vibn && !notif && !full) notif = true;
        if (vib || vibn) vibrate(c, VIB_STRONG);   /* 自己再震一次（鬧鐘等級），不靠通知頻道，App 被滑掉、關螢幕也一樣震 */
        if (full) {
            boolean silent = vib || vibn;
            Intent fi = new Intent(c, AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION).putExtra("trig", t.toString()).putExtra("remind", true).putExtra("silent", silent);
            PendingIntent fp = PendingIntent.getActivity(c, nid(t) + 7, fi, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b = builder(c, CH_FULL, t).setFullScreenIntent(fp, true).setCategory(Notification.CATEGORY_REMINDER);
            post(c, t, b);
            if (!silent) AlarmService.chime(c, t);
            return;
        }
        if (vib) { log(c, t, ""); return; }   /* 只震動：不跳通知 */
        Notification.Builder b = builder(c, vibn ? CH_VIB : CH_SND, t);
        post(c, t, b);
    }
    static Notification.Builder builder(Context c, String ch, JSONObject t) {
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, ch) : new Notification.Builder(c);
        String body = t.optString("body");
        b.setSmallIcon(R.drawable.ic_stat).setContentTitle(t.optString("title")).setContentText(body.isEmpty() ? (t.optString("time").isEmpty() ? "" : t.optString("time")) : body)
            .setStyle(new Notification.BigTextStyle().bigText(body)).setAutoCancel(true).setContentIntent(openPi(c, t)).setShowWhen(true).setWhen(t.optLong("at", System.currentTimeMillis()));
        if ("todo".equals(t.optString("kind"))) {
            b.addAction(new Notification.Action.Builder(null, "✅ 完成", doPi(c, t, "done", 1)).build());
            b.addAction(new Notification.Action.Builder(null, "⏩ 10 分鐘後", doPi(c, t, "snooze10", 2)).build());
            b.addAction(new Notification.Action.Builder(null, "明天", doPi(c, t, "tomorrow", 3)).build());
        } else if ("prog".equals(t.optString("kind"))) {
            b.addAction(new Notification.Action.Builder(null, "✔ 去確認", openPi(c, t)).build());
        }
        return b;
    }
    static void post(Context c, JSONObject t, Notification.Builder b) {
        String err = "";
        try { NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); if (!nm.areNotificationsEnabled()) err = "通知權限關閉"; nm.notify(nid(t), b.build()); } catch (Throwable e) { err = String.valueOf(e); }
        log(c, t, err);
    }
    /** 記下最後一次提醒（給「通知檢查」看） */
    static void log(Context c, JSONObject t, String err) {
        try { JSONObject o = new JSONObject(); o.put("at", System.currentTimeMillis()); o.put("kind", t.optString("kind")); o.put("title", t.optString("title")); o.put("err", err); sp(c).edit().putString("lastRemind", o.toString()).apply(); } catch (Throwable e) { }
    }
    /** 通知檢查：權限、各頻道是否被關掉、下一個提醒 */
    static String check(Context c) {
        try { channels(c); NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); JSONObject o = new JSONObject();
            o.put("notif", nm.areNotificationsEnabled()); o.put("exact", canExact(c));
            JSONObject ch = new JSONObject(); if (Build.VERSION.SDK_INT >= 26) for (String id : new String[]{CH_ALARM, CH_SND, CH_VIB, CH_FULL}) { NotificationChannel x = nm.getNotificationChannel(id); ch.put(id, x == null ? -1 : x.getImportance()); } o.put("ch", ch);
            o.put("nextR", sp(c).getLong("nextR", 0)); o.put("nextA", sp(c).getLong("nextA", 0)); o.put("count", sp(c).getInt("count", 0));
            o.put("last", new JSONObject(sp(c).getString("lastRemind", "{}"))); o.put("brand", Build.MANUFACTURER); o.put("sdk", Build.VERSION.SDK_INT);
            return o.toString(); } catch (Throwable e) { return "{}"; }
    }
    /** 震動一律標成「鬧鐘」用途：Android 13 起，背景 App 的一般震動會被系統忽略或減弱 */
    static void vibrate(Context c, long[] p) {
        try { Vibrator v = (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE); if (v == null) return;
            AudioAttributes aa = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
            if (Build.VERSION.SDK_INT >= 26) { int[] amp = new int[p.length]; for (int i = 0; i < p.length; i++) amp[i] = i % 2 == 1 ? 255 : 0; VibrationEffect e = v.hasAmplitudeControl() ? VibrationEffect.createWaveform(p, amp, -1) : VibrationEffect.createWaveform(p, -1); v.vibrate(e, aa); }
            else v.vibrate(p, -1, aa); } catch (Throwable e) { }
    }

    /** 通知按鈕：完成、延後（記下來，App 打開時同步回網頁） */
    static void action(Context c, String a, JSONObject t) {
        try {
            ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(nid(t));
            JSONObject x = new JSONObject(); x.put("kind", t.optString("kind")); x.put("ref", t.optString("ref")); x.put("at", System.currentTimeMillis());
            if ("done".equals(a)) x.put("a", "done");
            else {
                long to; if ("tomorrow".equals(a)) { java.util.Calendar cal = java.util.Calendar.getInstance(); cal.setTimeInMillis(Math.max(t.optLong("at"), System.currentTimeMillis())); cal.add(java.util.Calendar.DAY_OF_MONTH, 1); to = cal.getTimeInMillis(); }
                else to = System.currentTimeMillis() + ("snooze5".equals(a) ? 5 : 10) * 60000L;
                to = to / 60000L * 60000L;
                x.put("a", "snooze"); x.put("to", to);
                JSONObject n = new JSONObject(t.toString()); n.put("at", to); n.put("id", t.optString("id") + "_s" + to); addLocal(c, n);
            }
            JSONArray L; try { L = new JSONArray(sp(c).getString("acts", "[]")); } catch (Exception e) { L = new JSONArray(); }
            L.put(x); sp(c).edit().putString("acts", L.toString()).apply();
            MainActivity.emit("act", "{}");
        } catch (Throwable e) { }
    }
}
