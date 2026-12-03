package com.cadencedial.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

object AlarmScheduler {
    const val ACTION_TRIGGER_CALL = "com.cadencedial.app.ACTION_TRIGGER_CALL"
    const val EXTRA_REMINDER_ID = "extra_reminder_id"

    fun syncAll(context: Context, reminders: List<NativeReminder>) {
        val now = System.currentTimeMillis()
        for (rem in reminders) {
            if (rem.status == "SCHEDULED" || rem.status == "SNOOZED") {
                val triggerAt = maxOf(rem.scheduledAtMillis, now + 1500L)
                if (rem.scheduledAtMillis > now - 60_000L) {
                    scheduleExactCall(context, rem.id, triggerAt)
                }
            } else {
                cancelCall(context, rem.id)
            }
        }
    }

    fun scheduleExactCall(context: Context, reminderId: String, triggerAtMillis: Long) {
        val alarmManager = context.getSystemService(AlarmManager::class.java) ?: return
        val intent = Intent(context, CallAlarmReceiver::class.java).apply {
            action = ACTION_TRIGGER_CALL
            putExtra(EXTRA_REMINDER_ID, reminderId)
        }
        val pendingIntent = PendingIntent.getBroadcast(
            context,
            reminderId.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val showIntent = PendingIntent.getActivity(
            context,
            reminderId.hashCode(),
            Intent(context, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        try {
            // AlarmClockInfo survives Doze, Battery Saver, and OEM background killers even when closed
            val info = AlarmManager.AlarmClockInfo(triggerAtMillis, showIntent)
            alarmManager.setAlarmClock(info, pendingIntent)
        } catch (_: SecurityException) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarmManager.canScheduleExactAlarms()) {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
            } else {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
            }
        }
    }

    fun cancelCall(context: Context, reminderId: String) {
        val alarmManager = context.getSystemService(AlarmManager::class.java) ?: return
        val intent = Intent(context, CallAlarmReceiver::class.java).apply {
            action = ACTION_TRIGGER_CALL
        }
        val pendingIntent = PendingIntent.getBroadcast(
            context,
            reminderId.hashCode(),
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (pendingIntent != null) {
            alarmManager.cancel(pendingIntent)
            pendingIntent.cancel()
        }
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action
        if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            val reminders = ReminderStore.getReminders(context)
            AlarmScheduler.syncAll(context, reminders)
        }
    }
}
