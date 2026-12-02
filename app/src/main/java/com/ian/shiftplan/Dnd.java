package com.ian.shiftplan;

import android.app.AutomaticZenRule;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.service.notification.Condition;

import org.json.JSONObject;

import java.lang.reflect.Method;

/** 睡眠模式：勿擾（鬧鐘照常響）＋黑白畫面＋調暗亮度。
 *  Android 15 以上建立系統的「就寢」模式（AutomaticZenRule＋ZenDeviceEffects：黑白、桌布變暗）；
 *  舊版用勿擾＋（若已用 adb 授權）系統色彩校正的黑白。亮度用「修改系統設定」權限調整，關閉時恢復原本的亮度。
 *  只會關掉「本 App 開的」睡眠模式，不會動到你自己開的勿擾。 */
final class Dnd {
    private Dnd() { }
    static final Uri COND = Uri.parse("condition://com.ian.shiftplan/sleep");
    static NotificationManager nm(Context c) { return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); }
    static SharedPreferences sp(Context c) { return Sched.sp(c); }
    static boolean allowed(Context c) { return nm(c).isNotificationPolicyAccessGranted(); }
    static boolean isOn(Context c) { try { return nm(c).getCurrentInterruptionFilter() > NotificationManager.INTERRUPTION_FILTER_ALL; } catch (Throwable e) { return false; } }
    static JSONObject cfg(Context c) { try { return new JSONObject(sp(c).getString("sleepCfg", "{}")); } catch (Exception e) { return new JSONObject(); } }
    static boolean canWrite(Context c) { return Settings.System.canWrite(c); }
    static boolean canSecure(Context c) { return c.checkSelfPermission("android.permission.WRITE_SECURE_SETTINGS") == PackageManager.PERMISSION_GRANTED; }
    static boolean grayNative() { return Build.VERSION.SDK_INT >= 35; }

    /* ---------- Android 15+：系統就寢模式（反射呼叫，舊版 SDK 也能編譯） ---------- */
    static String zenRule(Context c, boolean gray) {
        try {
            Class<?> eb = Class.forName("android.app.ZenDeviceEffects$Builder"); Object e = eb.getConstructor().newInstance();
            eb.getMethod("setShouldDisplayGrayscale", boolean.class).invoke(e, gray);
            eb.getMethod("setShouldDimWallpaper", boolean.class).invoke(e, true);
            Object effects = eb.getMethod("build").invoke(e);
            Class<?> rb = Class.forName("android.app.AutomaticZenRule$Builder"); Object b = rb.getConstructor(String.class, Uri.class).newInstance(c.getString(R.string.app_name) + " 睡眠模式", COND);
            rb.getMethod("setType", int.class).invoke(b, 3 /* TYPE_BEDTIME */);
            rb.getMethod("setInterruptionFilter", int.class).invoke(b, NotificationManager.INTERRUPTION_FILTER_PRIORITY);
            rb.getMethod("setConfigurationActivity", ComponentName.class).invoke(b, new ComponentName(c, MainActivity.class));
            rb.getMethod("setDeviceEffects", Class.forName("android.app.ZenDeviceEffects")).invoke(b, effects);
            try { rb.getMethod("setIconResId", int.class).invoke(b, R.drawable.ic_moon); } catch (Throwable t) { }
            try { rb.getMethod("setTriggerDescription", String.class).invoke(b, "由 App 的睡眠模式開關控制"); } catch (Throwable t) { }
            try { rb.getMethod("setManualInvocationAllowed", boolean.class).invoke(b, true); } catch (Throwable t) { }
            AutomaticZenRule rule = (AutomaticZenRule) rb.getMethod("build").invoke(b);
            String id = sp(c).getString("zenId", null);
            if (id != null && nm(c).getAutomaticZenRule(id) != null) nm(c).updateAutomaticZenRule(id, rule);
            else { id = nm(c).addAutomaticZenRule(rule); sp(c).edit().putString("zenId", id).apply(); }
            return id;
        } catch (Throwable t) { sp(c).edit().putString("sleepErr", String.valueOf(t.getCause() != null ? t.getCause() : t)).apply(); return null; }
    }
    static boolean setZen(Context c, boolean on, boolean gray) {
        if (!grayNative()) return false;
        try { String id = on ? zenRule(c, gray) : sp(c).getString("zenId", null); if (id == null) return false;
            Method m = NotificationManager.class.getMethod("setAutomaticZenRuleState", String.class, Condition.class);
            Condition cd; try { cd = Condition.class.getConstructor(Uri.class, String.class, int.class, int.class).newInstance(COND, on ? "睡眠中" : "已結束", on ? Condition.STATE_TRUE : Condition.STATE_FALSE, 1 /* SOURCE_USER_ACTION：使用者自己按的 */); }
            catch (Throwable t) { cd = new Condition(COND, on ? "睡眠中" : "已結束", on ? Condition.STATE_TRUE : Condition.STATE_FALSE); }
            m.invoke(nm(c), id, cd); return true; } catch (Throwable t) { sp(c).edit().putString("sleepErr", String.valueOf(t.getCause() != null ? t.getCause() : t)).apply(); return false; }
    }
    /* 舊版：系統色彩校正的黑白（需要 adb 授權 WRITE_SECURE_SETTINGS） */
    static void secureGray(Context c, boolean on) {
        if (!canSecure(c)) return;
        try { if (on) { Settings.Secure.putInt(c.getContentResolver(), "accessibility_display_daltonizer", 0); Settings.Secure.putInt(c.getContentResolver(), "accessibility_display_daltonizer_enabled", 1); }
            else Settings.Secure.putInt(c.getContentResolver(), "accessibility_display_daltonizer_enabled", 0); } catch (Throwable t) { }
    }
    static void brightness(Context c, boolean on, int lv) {
        if (!canWrite(c)) return;
        try { android.content.ContentResolver cr = c.getContentResolver();
            if (on) { if (!sp(c).contains("brSaved")) sp(c).edit().putInt("brSaved", Settings.System.getInt(cr, Settings.System.SCREEN_BRIGHTNESS, 128)).putInt("brMode", Settings.System.getInt(cr, Settings.System.SCREEN_BRIGHTNESS_MODE, 1)).apply();
                Settings.System.putInt(cr, Settings.System.SCREEN_BRIGHTNESS_MODE, Settings.System.SCREEN_BRIGHTNESS_MODE_MANUAL);
                Settings.System.putInt(cr, Settings.System.SCREEN_BRIGHTNESS, Math.max(1, Math.round(255 * Math.max(1, Math.min(60, lv)) / 100f))); }
            else if (sp(c).contains("brSaved")) { Settings.System.putInt(cr, Settings.System.SCREEN_BRIGHTNESS, sp(c).getInt("brSaved", 128)); Settings.System.putInt(cr, Settings.System.SCREEN_BRIGHTNESS_MODE, sp(c).getInt("brMode", 1)); sp(c).edit().remove("brSaved").remove("brMode").apply(); }
        } catch (Throwable t) { }
    }

    static boolean on(Context c) {
        if (!allowed(c)) return false;
        JSONObject k = cfg(c); boolean gray = k.optBoolean("gray", true), dim = k.optBoolean("dim", true);
        try {
            boolean z = setZen(c, true, gray); sp(c).edit().putString("sleepWay", z ? "zen" : "dnd").apply();
            if (!z) nm(c).setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_PRIORITY);
            /* OPPO／小米等手機不一定照系統就寢模式切黑白：有一次性授權時，直接打開系統的「灰階」色彩校正 */
            if (gray && canSecure(c)) { secureGray(c, true); sp(c).edit().putBoolean("grayOwned", true).apply(); }
            if (dim) brightness(c, true, k.optInt("lv", 10));
            sp(c).edit().putBoolean("sleepOwned", true).apply(); refreshAll(c); return true;
        } catch (Throwable e) { return false; }
    }
    static boolean off(Context c) {
        if (!allowed(c)) return false;
        try {
            if (!setZen(c, false, false)) nm(c).setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALL);
            if (sp(c).getBoolean("grayOwned", false)) { secureGray(c, false); sp(c).edit().putBoolean("grayOwned", false).apply(); }
            brightness(c, false, 0);
            sp(c).edit().putBoolean("sleepOwned", false).apply(); refreshAll(c); return true;
        } catch (Throwable e) { return false; }
    }
    static void offIfOwned(Context c) { if (sp(c).getBoolean("sleepOwned", false)) { off(c); MainActivity.emit("act", "{}"); } }
    static void refreshAll(Context c) { SleepTile.refresh(c); Quick.refresh(c); }
}
