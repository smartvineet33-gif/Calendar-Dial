package com.cadencedial.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.PowerManager
import androidx.core.content.ContextCompat

class CallAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != AlarmScheduler.ACTION_TRIGGER_CALL) return
        val reminderId = intent.getStringExtra(AlarmScheduler.EXTRA_REMINDER_ID) ?: return

        val powerManager = context.getSystemService(PowerManager::class.java)
        val wakeLock = powerManager?.newWakeLock(
            PowerManager.PARTIAL_WAKE_LOCK,
            "CadenceDial::AlarmWakeLock"
        )
        wakeLock?.acquire(15_000L)

        val serviceIntent = Intent(context, AutoDialerForegroundService::class.java).apply {
            action = AutoDialerForegroundService.ACTION_START_COUNTDOWN
            putExtra(AlarmScheduler.EXTRA_REMINDER_ID, reminderId)
        }
        ContextCompat.startForegroundService(context, serviceIntent)
    }
}
