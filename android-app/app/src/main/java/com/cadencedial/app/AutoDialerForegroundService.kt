package com.cadencedial.app

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.telephony.TelephonyManager
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

class AutoDialerForegroundService : Service() {
    private var ringtone: Ringtone? = null
    private var overlayView: View? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        ensureChannels()

        when (intent?.action) {
            ACTION_DIAL_NOW -> {
                val reminderId = intent.getStringExtra(AlarmScheduler.EXTRA_REMINDER_ID)
                stopAlertSound()
                if (reminderId != null) {
                    val reminder = ReminderStore.getReminderById(this, reminderId)
                    if (reminder != null) {
                        startForegroundSafe(buildAlertNotification(reminder, isFullScreen = false))
                        placeDirectCallWithOverlay(reminder)
                    }
                }
                return START_NOT_STICKY
            }
            ACTION_SNOOZE_CALL -> {
                val reminderId = intent.getStringExtra(AlarmScheduler.EXTRA_REMINDER_ID)
                stopAlertSound()
                if (reminderId != null) {
                    val reminder = ReminderStore.getReminderById(this, reminderId)
                    val settings = ReminderStore.getSettings(this)
                    if (reminder != null) {
                        val nextMs = System.currentTimeMillis() + settings.snoozeMinutes * 60_000L
                        ReminderStore.updateReminderAfterAction(
                            this,
                            reminder.id,
                            "SNOOZED",
                            nextMs,
                            reminder.retryCount + 1
                        )
                        AlarmScheduler.scheduleExactCall(this, reminder.id, nextMs)
                    }
                }
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_CANCEL_CALL -> {
                val reminderId = intent.getStringExtra(AlarmScheduler.EXTRA_REMINDER_ID)
                stopAlertSound()
                if (reminderId != null) {
                    ReminderStore.updateReminderAfterAction(this, reminderId, "CANCELLED")
                }
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_DISMISS_OVERLAY -> {
                removeOverlay()
                stopAlertSound()
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
        }

        val reminderId = intent?.getStringExtra(AlarmScheduler.EXTRA_REMINDER_ID) ?: return START_NOT_STICKY
        val reminder = ReminderStore.getReminderById(this, reminderId) ?: return START_NOT_STICKY
        val settings = ReminderStore.getSettings(this)

        // Start foreground immediately with safe type fallback for Android 14/15
        val initialNotif = buildAlertNotification(reminder, isFullScreen = true)
        startForegroundSafe(initialNotif)

        // Check if already on an active call
        if (isDeviceInActiveCall()) {
            val retryMs = System.currentTimeMillis() + 2 * 60_000L
            AlarmScheduler.scheduleExactCall(this, reminder.id, retryMs)
            stopSelf()
            return START_NOT_STICKY
        }

        // Check DND mode
        if (isDndActive() && !(reminder.priority == "HIGH" && settings.highPriorityOverridesSilent)) {
            val snoozeMs = System.currentTimeMillis() + settings.snoozeMinutes * 60_000L
            ReminderStore.updateReminderAfterAction(this, reminder.id, "SNOOZED", snoozeMs, reminder.retryCount + 1)
            AlarmScheduler.scheduleExactCall(this, reminder.id, snoozeMs)
            stopSelf()
            return START_NOT_STICKY
        }

        playChimeAndVibrate(reminder.priority == "HIGH" && settings.highPriorityOverridesSilent)

        val alertIntent = Intent(this, CallAlertActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            putExtra(AlarmScheduler.EXTRA_REMINDER_ID, reminder.id)
        }
        try {
            startActivity(alertIntent)
        } catch (_: Exception) {
            // Notification with FullScreenIntent + Call Now / Snooze / Cancel actions remains active
        }

        return START_NOT_STICKY
    }

    private fun startForegroundSafe(notification: Notification) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val hasCallPerm = ContextCompat.checkSelfPermission(
                    this,
                    Manifest.permission.CALL_PHONE
                ) == PackageManager.PERMISSION_GRANTED
                val fgsType = if (hasCallPerm) {
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_PHONE_CALL
                } else {
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                }
                startForeground(NOTIF_ID, notification, fgsType)
            } else {
                startForeground(NOTIF_ID, notification)
            }
        } catch (_: SecurityException) {
            val nm = getSystemService(NotificationManager::class.java)
            nm?.notify(NOTIF_ID, notification)
        } catch (_: Exception) {
            val nm = getSystemService(NotificationManager::class.java)
            nm?.notify(NOTIF_ID, notification)
        }
    }

    private fun placeDirectCallWithOverlay(reminder: NativeReminder) {
        val sanitized = reminder.phoneNumber.replace(Regex("[^\\d+]"), "")
        if (sanitized.isEmpty()) {
            stopSelf()
            return
        }

        if (Settings.canDrawOverlays(this)) {
            attachFloatingNoteOverlay(reminder)
        }

        val hasCallPerm = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.CALL_PHONE
        ) == PackageManager.PERMISSION_GRANTED

        val action = if (hasCallPerm) Intent.ACTION_CALL else Intent.ACTION_DIAL
        val callIntent = Intent(action, Uri.parse("tel:$sanitized")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(callIntent)
        ReminderStore.updateReminderAfterAction(this, reminder.id, "COMPLETED")
    }

    private fun attachFloatingNoteOverlay(reminder: NativeReminder) {
        removeOverlay()
        val wm = getSystemService(WindowManager::class.java) ?: return
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#FFFBEB"))
            setPadding(36, 28, 36, 28)
        }

        val header = TextView(this).apply {
            text = "CALL NOTE · ${reminder.contactName} (${reminder.tag})"
            textSize = 13f
            setTextColor(Color.parseColor("#92400E"))
            setTypeface(null, android.graphics.Typeface.BOLD)
        }
        val body = TextView(this).apply {
            text = reminder.note
            textSize = 15f
            setTextColor(Color.parseColor("#0F172A"))
            setPadding(0, 12, 0, 18)
        }
        val closeBtn = Button(this).apply {
            text = "Close Note Overlay"
            setOnClickListener {
                removeOverlay()
                stopSelf()
            }
        }
        card.addView(header)
        card.addView(body)
        card.addView(closeBtn)

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
            y = 120
        }

        wm.addView(card, params)
        overlayView = card
    }

    private fun removeOverlay() {
        val v = overlayView ?: return
        try {
            getSystemService(WindowManager::class.java)?.removeView(v)
        } catch (_: Exception) {
        }
        overlayView = null
    }

    private fun playChimeAndVibrate(overrideSilent: Boolean) {
        try {
            val uri = RingtoneManager.getDefaultUri(
                if (overrideSilent) RingtoneManager.TYPE_ALARM else RingtoneManager.TYPE_NOTIFICATION
            )
            ringtone = RingtoneManager.getRingtone(this, uri)?.apply {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    isLooping = false
                }
                audioAttributes = AudioAttributes.Builder()
                    .setUsage(if (overrideSilent) AudioAttributes.USAGE_ALARM else AudioAttributes.USAGE_NOTIFICATION_EVENT)
                    .build()
                play()
            }
        } catch (_: Exception) {
        }

        try {
            val pattern = longArrayOf(0, 350, 150, 350, 150, 350)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = getSystemService(VibratorManager::class.java)
                vm?.defaultVibrator?.vibrate(VibrationEffect.createWaveform(pattern, -1))
            } else {
                @Suppress("DEPRECATION")
                val v = getSystemService(Vibrator::class.java)
                v?.vibrate(VibrationEffect.createWaveform(pattern, -1))
            }
        } catch (_: Exception) {
        }
    }

    private fun stopAlertSound() {
        try {
            ringtone?.stop()
        } catch (_: Exception) {
        }
        ringtone = null
    }

    private fun isDeviceInActiveCall(): Boolean {
        return try {
            val tm = getSystemService(TelephonyManager::class.java) ?: return false
            @Suppress("DEPRECATION")
            tm.callState != TelephonyManager.CALL_STATE_IDLE
        } catch (_: SecurityException) {
            false
        }
    }

    private fun isDndActive(): Boolean {
        val nm = getSystemService(NotificationManager::class.java) ?: return false
        return nm.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL
    }

    private fun buildAlertNotification(reminder: NativeReminder, isFullScreen: Boolean): Notification {
        val settings = ReminderStore.getSettings(this)
        val alertIntent = Intent(this, CallAlertActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            putExtra(AlarmScheduler.EXTRA_REMINDER_ID, reminder.id)
        }
        val fullScreenPendingIntent = PendingIntent.getActivity(
            this,
            reminder.id.hashCode(),
            alertIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val dialNowIntent = PendingIntent.getService(
            this,
            (reminder.id + "_dial").hashCode(),
            Intent(this, AutoDialerForegroundService::class.java).apply {
                action = ACTION_DIAL_NOW
                putExtra(AlarmScheduler.EXTRA_REMINDER_ID, reminder.id)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val snoozeIntent = PendingIntent.getService(
            this,
            (reminder.id + "_snooze").hashCode(),
            Intent(this, AutoDialerForegroundService::class.java).apply {
                action = ACTION_SNOOZE_CALL
                putExtra(AlarmScheduler.EXTRA_REMINDER_ID, reminder.id)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val cancelIntent = PendingIntent.getService(
            this,
            (reminder.id + "_cancel").hashCode(),
            Intent(this, AutoDialerForegroundService::class.java).apply {
                action = ACTION_CANCEL_CALL
                putExtra(AlarmScheduler.EXTRA_REMINDER_ID, reminder.id)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle("Scheduled Call: ${reminder.contactName}")
            .setContentText(reminder.note)
            .setStyle(NotificationCompat.BigTextStyle().bigText("${reminder.phoneNumber}\n${reminder.note}"))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setOngoing(true)
            .setContentIntent(fullScreenPendingIntent)
            .addAction(0, "Call Now", dialNowIntent)
            .addAction(0, "Snooze ${settings.snoozeMinutes}m", snoozeIntent)
            .addAction(0, "Cancel", cancelIntent)

        if (isFullScreen) {
            builder.setFullScreenIntent(fullScreenPendingIntent, true)
        }
        return builder.build()
    }

    private fun ensureChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java) ?: return
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Scheduled Call Alerts",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Full-screen pre-call countdown and auto-dialer alerts"
                enableVibration(true)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            nm.createNotificationChannel(channel)
        }
    }

    override fun onDestroy() {
        stopAlertSound()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val CHANNEL_ID = "cadence_dial_alerts"
        const val NOTIF_ID = 4021
        const val ACTION_START_COUNTDOWN = "com.cadencedial.app.ACTION_START_COUNTDOWN"
        const val ACTION_DIAL_NOW = "com.cadencedial.app.ACTION_DIAL_NOW"
        const val ACTION_SNOOZE_CALL = "com.cadencedial.app.ACTION_SNOOZE_CALL"
        const val ACTION_CANCEL_CALL = "com.cadencedial.app.ACTION_CANCEL_CALL"
        const val ACTION_DISMISS_OVERLAY = "com.cadencedial.app.ACTION_DISMISS_OVERLAY"
    }
}
