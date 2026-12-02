package com.ian.shiftplan;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import org.json.JSONObject;

/** 時間到、通知按鈕、開機／更新／改時間：交給 Sched 處理 */
public class AlarmReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        String a = i.getAction(); if (a == null) return;
        try {
            if (Sched.ACT_FIRE.equals(a)) Sched.fire(c);
            else if (Quick.ACT_CAT.equals(a)) Quick.toggle(c, i.getStringExtra("id"));
            else if (Quick.ACT_SLEEP.equals(a)) Quick.sleepToggle(c);
            else if (Sched.ACT_DO.equals(a)) Sched.action(c, i.getStringExtra("a"), new JSONObject(i.getStringExtra("trig")));
            else { Sched.reschedule(c); Quick.refresh(c); }   /* BOOT_COMPLETED、MY_PACKAGE_REPLACED、TIME_SET、TIMEZONE_CHANGED */
        } catch (Throwable e) { }
    }
}
