package com.ian.shiftplan;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;

import org.json.JSONObject;

import java.io.File;

/** 響鈴服務：前景服務播放鈴聲（鬧鐘音量、可漸強、可循環）、震動、全螢幕畫面；時間到沒按就自動小睡 */
public class AlarmService extends Service {
    static final String A_STOP = "stop", A_SNOOZE = "snooze";
    static AlarmService cur;
    static JSONObject curTrig;
    MediaPlayer mp; Vibrator vib; PowerManager.WakeLock wl; final Handler h = new Handler(Looper.getMainLooper()); float vol = 1f;

    static final int NID_RING = 3;
    /** 正在用手機：螢幕亮著而且沒有鎖定 */
    static boolean inUse(Context c) {
        try { PowerManager pm = (PowerManager) c.getSystemService(POWER_SERVICE); android.app.KeyguardManager km = (android.app.KeyguardManager) c.getSystemService(KEYGUARD_SERVICE);
            return pm.isInteractive() && (km == null || !km.isKeyguardLocked()); } catch (Throwable e) { return false; }
    }
    void notifyRing(Notification.Builder b) { try { ((android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(NID_RING, b.build()); } catch (Throwable e) { } }
    /** 從上方卡片點進去：改成滿版畫面 */
    static void openFull(Context c) {
        JSONObject t = curTrig; if (t == null) return; RingBanner.hide(c);
        try { c.startActivity(new Intent(c, AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("trig", t.toString())); } catch (Throwable e) { }
    }
    static void start(Context c, JSONObject t) {
        Intent i = new Intent(c, AlarmService.class).putExtra("trig", t.toString());
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
    }
    static void cmd(Context c, String a) { Intent i = new Intent(c, AlarmService.class).setAction(a); try { c.startService(i); } catch (Throwable e) { if (cur != null) cur.handle(a); } }

    @Override public IBinder onBind(Intent i) { return null; }
    @Override public int onStartCommand(Intent i, int f, int id) {
        if (i == null) { stopSelf(); return START_NOT_STICKY; }
        String a = i.getAction();
        if (a != null) { handle(a); return START_NOT_STICKY; }
        try { JSONObject t = new JSONObject(i.getStringExtra("trig")); ring(t); } catch (Throwable e) { stopSelf(); }
        return START_NOT_STICKY;
    }
    void handle(String a) {
        JSONObject t = curTrig;
        if (A_SNOOZE.equals(a) && t != null) {
            try { long at = (System.currentTimeMillis() + t.optInt("snooze", 5) * 60000L) / 1000L * 1000L; JSONObject n = new JSONObject(t.toString()); n.put("at", at); n.put("id", t.optString("id") + "_z" + at); n.put("snoozed", true); Sched.addLocal(this, n); } catch (Throwable e) { }
        }
        finish();
    }
    void ring(JSONObject t) {
        Sched.channels(this); stopSound(); cur = this; curTrig = t;
        powerArm(t);
        try { PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE); wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "shiftplan:ring"); wl.acquire(35 * 60000L); } catch (Throwable e) { }
        Intent fi = new Intent(this, AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION).putExtra("trig", t.toString());
        PendingIntent fp = PendingIntent.getActivity(this, 11, fi, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent sn = PendingIntent.getService(this, 12, new Intent(this, AlarmService.class).setAction(A_SNOOZE), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent st = PendingIntent.getService(this, 13, new Intent(this, AlarmService.class).setAction(A_STOP), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        /* 前景服務本身的通知（安靜、不跳出）＋另一則「響鈴通知」：
           螢幕關著／鎖定時直接滿版；正在用手機時只跳出通知（系統會一直掛在上方），把它往上滑掉＝關閉鬧鐘 */
        Notification.Builder fg = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, Sched.CH_RUN) : new Notification.Builder(this);
        fg.setSmallIcon(R.drawable.ic_stat).setContentTitle("鬧鐘響鈴中").setContentText(t.optString("time") + "  " + t.optString("title")).setContentIntent(fp).setOngoing(true)
            .addAction(new Notification.Action.Builder(null, "關閉", st).build());
        startForeground(1, fg.build());
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, Sched.CH_ALARM) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat).setContentTitle(t.optString("time") + "  " + t.optString("title")).setContentText("把這則通知滑掉＝關閉鬧鐘").setCategory(Notification.CATEGORY_ALARM)
            .setFullScreenIntent(fp, true).setContentIntent(fp).setDeleteIntent(st).setAutoCancel(false).setOngoing(false).setVisibility(Notification.VISIBILITY_PUBLIC).setPriority(Notification.PRIORITY_MAX)
            .addAction(new Notification.Action.Builder(null, "😴 小睡 " + t.optInt("snooze", 5) + " 分", sn).build()).addAction(new Notification.Action.Builder(null, "關閉", st).build());
        boolean full = !inUse(this) || "full".equals(t.optString("show"));
        if (full) { notifyRing(b); try { startActivity(fi); } catch (Throwable e) { } }
        else if (!RingBanner.show(this, t)) notifyRing(b);   /* 沒有「顯示在上層」權限：改用系統通知（滑掉＝關閉） */
        play(t.optString("sound"), t.optBoolean("ramp"), true, AudioAttributes.USAGE_ALARM);
        if (t.optBoolean("vib", true)) { try { vib = (Vibrator) getSystemService(VIBRATOR_SERVICE); long[] p = {0, 900, 700}; AudioAttributes va = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build(); if (Build.VERSION.SDK_INT >= 26) vib.vibrate(VibrationEffect.createWaveform(p, 0), va); else vib.vibrate(p, 0, va); } catch (Throwable e) { } }
        h.postDelayed(new Runnable() { public void run() { handle(A_SNOOZE); } }, Math.max(1, t.optInt("ring", 10)) * 60000L);
    }
    static Uri resolve(Context c, String s, int type) {
        if (s == null || s.isEmpty()) { Uri u = RingtoneManager.getActualDefaultRingtoneUri(c, type); if (u == null) u = RingtoneManager.getDefaultUri(type == RingtoneManager.TYPE_ALARM ? RingtoneManager.TYPE_RINGTONE : RingtoneManager.TYPE_NOTIFICATION); return u; }
        if (s.startsWith("file:")) { File f = new File(MainActivity.sndDir(c), s.substring(5)); return f.exists() ? Uri.fromFile(f) : resolve(c, "", type); }
        return Uri.parse(s);
    }
    void play(String s, boolean ramp, boolean loop, int usage) {
        try {
            mp = new MediaPlayer(); mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(usage).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            try { mp.setDataSource(this, resolve(this, s, RingtoneManager.TYPE_ALARM)); mp.prepare(); } catch (Throwable e) { mp.reset(); mp.setAudioAttributes(new AudioAttributes.Builder().setUsage(usage).build()); mp.setDataSource(this, resolve(this, "", RingtoneManager.TYPE_ALARM)); mp.prepare(); }
            mp.setLooping(loop);
            vol = ramp ? .08f : 1f; mp.setVolume(vol, vol); mp.start();
            if (ramp) h.postDelayed(new Runnable() { public void run() { if (mp == null) return; vol = Math.min(1f, vol + .06f); try { mp.setVolume(vol, vol); } catch (Throwable e) { } if (vol < 1f) h.postDelayed(this, 1500); } }, 1500);
        } catch (Throwable e) { }
    }
    void stopSound() { h.removeCallbacksAndMessages(null); try { if (mp != null) { mp.stop(); mp.release(); } } catch (Throwable e) { } mp = null; try { if (vib != null) vib.cancel(); } catch (Throwable e) { } }
    /* 電源鍵關閉：響鈴時螢幕保持亮著，所以螢幕被關掉＝使用者按了電源鍵 */
    android.content.BroadcastReceiver offRx; PowerManager.WakeLock scr; long armAt;
    void powerArm(JSONObject t) { powerDisarm(); String dm = t.optString("dismiss"); if (!"power".equals(dm) && !"all".equals(dm)) return;
        try { PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE); scr = pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP, "shiftplan:scr"); scr.acquire(35 * 60000L); } catch (Throwable e) { }
        armAt = System.currentTimeMillis();
        offRx = new android.content.BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { if (System.currentTimeMillis() - armAt < 1500) return; handle(A_STOP); } };
        try { if (Build.VERSION.SDK_INT >= 33) registerReceiver(offRx, new android.content.IntentFilter(Intent.ACTION_SCREEN_OFF), Context.RECEIVER_NOT_EXPORTED); else registerReceiver(offRx, new android.content.IntentFilter(Intent.ACTION_SCREEN_OFF)); } catch (Throwable e) { offRx = null; } }
    void powerDisarm() { try { if (offRx != null) unregisterReceiver(offRx); } catch (Throwable e) { } offRx = null; try { if (scr != null && scr.isHeld()) scr.release(); } catch (Throwable e) { } scr = null; }
    void finish() { powerDisarm(); stopSound(); curTrig = null; cur = null; try { if (wl != null && wl.isHeld()) wl.release(); } catch (Throwable e) { } AlarmActivity.closeAll(); RingBanner.hide(this); try { ((android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel(NID_RING); } catch (Throwable e) { } stopForeground(true); stopSelf(); }
    @Override public void onDestroy() { powerDisarm(); stopSound(); if (cur == this) cur = null; super.onDestroy(); }

    /* 全螢幕提醒（代辦）的提示音：播放通知音約 20 秒 */
    static MediaPlayer chimeMp;
    static void chime(Context c, JSONObject t) {
        try { stopChime(); chimeMp = new MediaPlayer(); chimeMp.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
            chimeMp.setDataSource(c, resolve(c, t.optString("sound"), RingtoneManager.TYPE_NOTIFICATION)); chimeMp.prepare(); chimeMp.setLooping(true); chimeMp.start();
            new Handler(Looper.getMainLooper()).postDelayed(new Runnable() { public void run() { stopChime(); } }, 20000);
        } catch (Throwable e) { }
    }
    static void stopChime() { try { if (chimeMp != null) { chimeMp.stop(); chimeMp.release(); } } catch (Throwable e) { } chimeMp = null; }
}
