package com.ian.shiftplan;

import android.content.Context;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

/** 正在用手機時鬧鐘響：在畫面最上方跳出一張卡片（不打斷正在用的 App）。
 *  按「小睡」「關閉」，或把卡片往上滑掉＝關閉鬧鐘。需要「顯示在其他 App 上層」權限，沒有權限就改用系統通知。 */
final class RingBanner {
    private RingBanner() { }
    static View cur;

    static boolean can(Context c) { return Settings.canDrawOverlays(c); }

    static boolean show(final Context c, JSONObject t) {
        hide(c);
        if (!can(c)) return false;
        try {
            final float d = c.getResources().getDisplayMetrics().density;
            final WindowManager wm = (WindowManager) c.getSystemService(Context.WINDOW_SERVICE);
            final LinearLayout card = new LinearLayout(c); card.setOrientation(LinearLayout.VERTICAL);
            GradientDrawable bg = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{Color.parseColor("#4a3624"), Color.parseColor("#2a1f16")}); bg.setCornerRadius(16 * d); card.setBackground(bg);
            card.setElevation(12 * d); int p = (int) (16 * d); card.setPadding(p, (int) (14 * d), p, (int) (12 * d));

            TextView top = new TextView(c); top.setText(t.optString("icon", "⏰") + " " + t.optString("cat", "鬧鐘") + "　·　往上滑掉＝關閉"); top.setTextColor(Color.parseColor("#e0c79e")); top.setTextSize(13); card.addView(top);
            LinearLayout row1 = new LinearLayout(c); row1.setOrientation(LinearLayout.HORIZONTAL); row1.setGravity(Gravity.CENTER_VERTICAL);
            TextView tm = new TextView(c); tm.setText(t.optString("time")); tm.setTextColor(Color.parseColor("#fbf6ea")); tm.setTextSize(34); tm.setTypeface(Typeface.DEFAULT_BOLD); row1.addView(tm);
            TextView ti = new TextView(c); ti.setText(t.optString("title")); ti.setTextColor(Color.parseColor("#fbf6ea")); ti.setTextSize(17); ti.setTypeface(Typeface.DEFAULT_BOLD); ti.setMaxLines(2); ti.setPadding((int) (12 * d), 0, 0, 0);
            row1.addView(ti, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)); card.addView(row1);

            LinearLayout row = new LinearLayout(c); row.setOrientation(LinearLayout.HORIZONTAL); row.setPadding(0, (int) (10 * d), 0, 0);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f); lp.setMargins((int) (4 * d), 0, (int) (4 * d), 0);
            Button sn = btn(c, d, "😴 小睡 " + t.optInt("snooze", 5) + " 分", false), off = btn(c, d, "關閉", true);
            sn.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { Sched.vibrate(c, new long[]{0, 30}); AlarmService.cmd(c, AlarmService.A_SNOOZE); } });
            off.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { Sched.vibrate(c, new long[]{0, 30}); AlarmService.cmd(c, AlarmService.A_STOP); } });
            row.addView(sn, lp); row.addView(off, lp); card.addView(row);
            /* 點卡片本身：打開滿版響鈴畫面 */
            card.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { AlarmService.openFull(c); } });

            final LinearLayout wrap = new LinearLayout(c); int m = (int) (10 * d); wrap.setPadding(m, m, m, m); wrap.addView(card, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
            /* 往上滑：卡片跟著手指走，超過 40% 高度就關閉；往下拉不動 */
            card.setOnTouchListener(new View.OnTouchListener() {
                float y0; boolean drag;
                @Override public boolean onTouch(View v, MotionEvent e) {
                    switch (e.getActionMasked()) {
                        case MotionEvent.ACTION_DOWN: y0 = e.getRawY(); drag = false; return false;
                        case MotionEvent.ACTION_MOVE: { float dy = Math.min(0, e.getRawY() - y0); if (Math.abs(dy) > 12 * d) drag = true; if (drag) { card.setTranslationY(dy); card.setAlpha(Math.max(.25f, 1f + dy / (card.getHeight() * 1.2f))); } return drag; }
                        case MotionEvent.ACTION_UP: case MotionEvent.ACTION_CANCEL: {
                            if (!drag) return false; float dy = e.getRawY() - y0;
                            if (dy < -card.getHeight() * .4f) { card.animate().translationY(-card.getHeight() * 1.5f).alpha(0).setDuration(150).start(); Sched.vibrate(c, new long[]{0, 30}); AlarmService.cmd(c, AlarmService.A_STOP); }
                            else card.animate().translationY(0).alpha(1).setDuration(180).start();
                            return true; }
                    }
                    return false;
                }
            });
            WindowManager.LayoutParams wl = new WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.WRAP_CONTENT,
                Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN, PixelFormat.TRANSLUCENT);
            wl.gravity = Gravity.TOP; int sb = 0; int rid = c.getResources().getIdentifier("status_bar_height", "dimen", "android"); if (rid > 0) sb = c.getResources().getDimensionPixelSize(rid); wl.y = sb;
            wm.addView(wrap, wl); cur = wrap;
            card.setTranslationY(-300 * d); card.animate().translationY(0).setDuration(260).start();
            return true;
        } catch (Throwable e) { cur = null; return false; }
    }
    static Button btn(Context c, float d, String s, boolean pri) {
        Button x = new Button(c); x.setText(s); x.setTextSize(15); x.setAllCaps(false); x.setTypeface(Typeface.DEFAULT_BOLD); x.setTextColor(Color.parseColor("#fbf6ea"));
        GradientDrawable g = new GradientDrawable(); g.setCornerRadius(8 * d); g.setColor(pri ? Color.parseColor("#a2613a") : Color.parseColor("#33ffffff")); x.setBackground(g);
        x.setPadding(0, (int) (10 * d), 0, (int) (10 * d)); x.setMinHeight(0); x.setMinimumHeight(0); return x;
    }
    static void hide(Context c) {
        if (cur == null) return;
        try { ((WindowManager) c.getSystemService(Context.WINDOW_SERVICE)).removeView(cur); } catch (Throwable e) { }
        cur = null;
    }
}
