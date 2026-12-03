package com.cadencedial.app

import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.CountDownTimer
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

class CallAlertActivity : AppCompatActivity() {
    private var timer: CountDownTimer? = null
    private lateinit var reminder: NativeReminder

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        }
        @Suppress("DEPRECATION")
        window.addFlags(
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
        )

        val reminderId = intent.getStringExtra(AlarmScheduler.EXTRA_REMINDER_ID)
        val loaded = if (reminderId != null) ReminderStore.getReminderById(this, reminderId) else null
        if (loaded == null) {
            finish()
            return
        }
        reminder = loaded
        val settings = ReminderStore.getSettings(this)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setBackgroundColor(Color.parseColor("#0F172A"))
            setPadding(56, 96, 56, 72)
        }

        val badge = TextView(this).apply {
            text = "PRE-CALL SAFETY BUFFER · ${reminder.tag.uppercase()}"
            textSize = 12f
            setTextColor(Color.parseColor("#FCD34D"))
            setTypeface(null, android.graphics.Typeface.BOLD)
            gravity = Gravity.CENTER
        }

        val countdownText = TextView(this).apply {
            text = "${settings.countdownSeconds}s"
            textSize = 54f
            setTextColor(Color.WHITE)
            setTypeface(null, android.graphics.Typeface.BOLD)
            gravity = Gravity.CENTER
            setPadding(0, 48, 0, 24)
        }

        val nameText = TextView(this).apply {
            text = reminder.contactName
            textSize = 24f
            setTextColor(Color.WHITE)
            setTypeface(null, android.graphics.Typeface.BOLD)
            gravity = Gravity.CENTER
        }

        val phoneText = TextView(this).apply {
            text = reminder.phoneNumber
            textSize = 16f
            setTextColor(Color.parseColor("#CBD5E1"))
            gravity = Gravity.CENTER
            setPadding(0, 8, 0, 32)
        }

        val noteText = TextView(this).apply {
            text = reminder.note
            textSize = 15f
            setTextColor(Color.parseColor("#E2E8F0"))
            setBackgroundColor(Color.parseColor("#1E293B"))
            setPadding(36, 28, 36, 28)
        }

        val callNowBtn = Button(this).apply {
            text = "Call Now"
            setBackgroundColor(Color.parseColor("#059669"))
            setTextColor(Color.WHITE)
            setOnClickListener { triggerCallNow() }
        }

        val snoozeBtn = Button(this).apply {
            text = "Snooze ${settings.snoozeMinutes}m"
            setBackgroundColor(Color.parseColor("#334155"))
            setTextColor(Color.WHITE)
            setOnClickListener { snoozeAndClose(settings.snoozeMinutes) }
        }

        val cancelBtn = Button(this).apply {
            text = "Cancel"
            setBackgroundColor(Color.parseColor("#1E293B"))
            setTextColor(Color.parseColor("#CBD5E1"))
            setOnClickListener { cancelAndClose() }
        }

        val spacer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, 40, 0, 0)
            addView(callNowBtn)
            addView(snoozeBtn)
            addView(cancelBtn)
        }

        root.addView(badge)
        root.addView(countdownText)
        root.addView(nameText)
        root.addView(phoneText)
        root.addView(noteText)
        root.addView(spacer)
        setContentView(root)

        timer = object : CountDownTimer(settings.countdownSeconds * 1000L, 1000L) {
            override fun onTick(millisUntilFinished: Long) {
                countdownText.text = "${(millisUntilFinished / 1000L) + 1}s"
            }

            override fun onFinish() {
                triggerCallNow()
            }
        }.start()
    }

    private fun triggerCallNow() {
        timer?.cancel()
        val dialIntent = Intent(this, AutoDialerForegroundService::class.java).apply {
            action = AutoDialerForegroundService.ACTION_DIAL_NOW
            putExtra(AlarmScheduler.EXTRA_REMINDER_ID, reminder.id)
        }
        ContextCompat.startForegroundService(this, dialIntent)
        finish()
    }

    private fun snoozeAndClose(minutes: Int) {
        timer?.cancel()
        val nextMs = System.currentTimeMillis() + minutes * 60_000L
        ReminderStore.updateReminderAfterAction(this, reminder.id, "SNOOZED", nextMs, reminder.retryCount + 1)
        AlarmScheduler.scheduleExactCall(this, reminder.id, nextMs)
        stopService(Intent(this, AutoDialerForegroundService::class.java))
        finish()
    }

    private fun cancelAndClose() {
        timer?.cancel()
        ReminderStore.updateReminderAfterAction(this, reminder.id, "CANCELLED")
        stopService(Intent(this, AutoDialerForegroundService::class.java))
        finish()
    }

    override fun onDestroy() {
        timer?.cancel()
        super.onDestroy()
    }
}
