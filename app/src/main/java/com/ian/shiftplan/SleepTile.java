package com.ian.shiftplan;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.provider.Settings;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;

/** 下拉快速設定的「睡眠模式」按鈕 */
public class SleepTile extends TileService {
    static void refresh(Context c) { try { TileService.requestListeningState(c, new ComponentName(c, SleepTile.class)); } catch (Throwable e) { } }
    @Override public void onStartListening() { paint(); }
    void paint() { Tile t = getQsTile(); if (t == null) return; boolean on = Dnd.isOn(this) && Sched.sp(this).getBoolean("sleepOwned", false); t.setState(on ? Tile.STATE_ACTIVE : Tile.STATE_INACTIVE); t.setLabel("睡眠模式"); t.updateTile(); }
    @Override public void onClick() {
        if (!Dnd.allowed(this)) { Intent i = new Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); try { startActivityAndCollapse(i); } catch (Throwable e) { } return; }
        boolean owned = Sched.sp(this).getBoolean("sleepOwned", false) && Dnd.isOn(this);
        if (owned) Dnd.off(this); else Dnd.on(this); Quick.refresh(this);
        Sched.vibrate(this, new long[]{0, 40}); paint(); MainActivity.emit("act", "{}");
    }
}
