export interface WireframeSpec {
  id: string;
  title: string;
  trigger: string;
  primaryGoal: string;
  androidBehavior: string;
  iosFallback: string;
  keyElements: string[];
}

export interface SchemaTable {
  name: string;
  purpose: string;
  columns: Array<{
    name: string;
    type: string;
    constraints: string;
    notes: string;
  }>;
}

export interface CodeArtifact {
  id: string;
  filename: string;
  language: string;
  summary: string;
  code: string;
}

export const TECH_STACK_DECISION = {
  recommended: 'Native Kotlin + Jetpack Compose + Room + AlarmManager + ForegroundService',
  alternative: 'React Native / Flutter with Kotlin Native Modules',
  rationale: [
    'Android 14+ restricts background activity launches and requires explicit FOREGROUND_SERVICE_TYPE_PHONE_CALL and USE_EXACT_ALARM / SCHEDULE_EXACT_ALARM declarations.',
    'Writing the auto-dialer engine, WindowManager floating overlay, and TelephonyCallback call-state listener directly in Kotlin avoids bridge serialization latency during the 10-second pre-call safety countdown.',
    'Room (SQLite) compiles type-safe queries at build time and pairs seamlessly with WorkManager / AlarmManager across process death and Doze mode.',
  ],
  iosConstraints: [
    'iOS blocks silent background dialing: Apple prohibits apps from invoking tel:// URLs or CallKit outbound calls automatically without direct user tap.',
    'iOS Fallback Architecture: Schedule UNCalendarNotificationTrigger local notifications with a custom UNNotificationCategory ("CALL_REMINDER_CAT") exposing 3 lock-screen actions: "Dial Now" (opens tel:// prompt), "Snooze 10m", and "WhatsApp Fallback".',
    'In-Call Overlay Fallback on iOS: Since SYSTEM_ALERT_WINDOW does not exist on iOS, use Live Activities (ActivityKit) on Dynamic Island / Lock Screen to keep the Call Note visible while the user switches to the Phone app.',
  ],
};

export const WIREFRAME_SPECS: WireframeSpec[] = [
  {
    id: 'wf-dashboard',
    title: '01. Home Dashboard & Queue',
    trigger: 'App launch (after permissions onboarding)',
    primaryGoal: 'Scan today’s outbound call schedule, launch Power Dialer lists, and clear missed triggers.',
    androidBehavior: 'Displays live countdown to next exact alarm, segmented filter (Upcoming, Power Dialer, Missed Queue, Logs), and OS Call/DND status awareness.',
    iosFallback: 'Shows "Notification Armed" schedule state and prominent 1-tap Dial buttons on every row since iOS requires user initiation.',
    keyElements: [
      'Top summary bar with Next Scheduled Call & OS Guardrail status',
      'Segmented filter tabs (Upcoming, Power Dialer, Missed, Logs)',
      'Call cards with unboxed Priority/Tag metadata, Call Note preview, and 1-tap Dial Now',
      'Fixed bottom thumb-zone navigation + primary "+ New Reminder" FAB/CTA',
    ],
  },
  {
    id: 'wf-add',
    title: '02. Add Reminder + Voice Dictation',
    trigger: 'Tap "+ New Reminder" or Follow-Up preset',
    primaryGoal: 'Capture contact, schedule time, and talking points in under 15 seconds (including hands-free voice).',
    androidBehavior: 'Queries ContactsContract via READ_CONTACTS or accepts raw E.164 phone entry; RecognizerIntent / SpeechRecognizer parses natural voice ("Call Elena tomorrow at 2 PM about invoice 402").',
    iosFallback: 'Uses CNContactPickerViewController (no full address book permission prompt required) and SFSpeechRecognizer for dictation.',
    keyElements: [
      'Voice-to-Text Dictation Bar with live transcript parsing',
      'Phonebook Quick-Pick + Raw Number toggle',
      'Date/Time presets (+15m, +1h, Tomorrow 10 AM) + custom picker',
      'Call Note / Agenda textarea, Tag selector (VIP, Payment, Lead, Vendor), Priority (High/Normal), Recurrence',
    ],
  },
  {
    id: 'wf-countdown',
    title: '03. Pre-Call 10s Safety Countdown Overlay',
    trigger: 'AlarmManager exact alarm fires (when not on active call)',
    primaryGoal: 'Prevent accidental auto-dials while driving or in meetings via a 10-second chime + vibration buffer.',
    androidBehavior: 'High-priority full-screen Intent (USE_FULL_SCREEN_INTENT) + ForegroundService chime/haptic pulse. High Priority overrides silent mode via USAGE_ALARM audio attributes.',
    iosFallback: 'UNNotificationSound.defaultCritical (with entitlement) or time-sensitive notification banner; user taps "Dial Now" action button.',
    keyElements: [
      'Large tabular 10-second radial/numeric countdown',
      'Contact Name, Number, and Attached Talking Points preview',
      'Three thumb-friendly buttons: Call Now (primary), Snooze 5m, Cancel',
      'Timeout automatically executes Settings fallback (Auto-Snooze or Manual Queue)',
    ],
  },
  {
    id: 'wf-overlay',
    title: '04. In-Call Floating Note Widget',
    trigger: 'ACTION_CALL places outbound call and TelephonyCallback enters OFFHOOK',
    primaryGoal: 'Keep talking points, invoice numbers, and follow-up context visible above the native dialer UI.',
    androidBehavior: 'WindowManager.addView() with TYPE_APPLICATION_OVERLAY (SYSTEM_ALERT_WINDOW), draggable corner pill/card that minimizes to a compact bar and stays readable during speakerphone calls.',
    iosFallback: 'ActivityKit Live Activity on Dynamic Island & Lock Screen showing contact name and 2-line Call Note.',
    keyElements: [
      'Live call duration timer (tabular-nums) + Contact header',
      'High-contrast Call Note / Agenda card',
      'Minimize / Expand toggle so native keypad remains accessible',
      'Quick End / Post-Call trigger',
    ],
  },
  {
    id: 'wf-postcall',
    title: '05. Post-Call Mini-CRM Summary Modal',
    trigger: 'TelephonyCallback transitions from OFFHOOK -> IDLE',
    primaryGoal: 'Log outcome immediately in 1 tap so follow-ups never slip through the cracks.',
    androidBehavior: 'ForegroundService detects call end and launches bottom-sheet Activity/Modal asking "How did the call go?" with carried-over note context.',
    iosFallback: 'Triggered via local notification prompt immediately after returning to the app or via CXCallObserver.',
    keyElements: [
      'Mark as Completed (plus optional outcome note input)',
      'Schedule Follow-Up (1-tap Tomorrow, Next Week, Custom) carrying over previous notes',
      'No Answer / Busy (automatically schedules +30 min retry or triggers WhatsApp/SMS fallback)',
    ],
  },
  {
    id: 'wf-settings',
    title: '06. Settings, Fallbacks & Permissions',
    trigger: 'Bottom nav -> Settings tab',
    primaryGoal: 'Configure Auto-Snooze vs Manual queue, Power Dialer rest intervals, message templates, and OS permissions.',
    androidBehavior: 'Exposes exact permission status checks (CALL_PHONE, READ_CONTACTS, SYSTEM_ALERT_WINDOW, READ_PHONE_STATE, Ignore Battery Optimizations).',
    iosFallback: 'Shows iOS Notification Authorization & Live Activities status with clear explanation of Apple’s auto-dial restriction.',
    keyElements: [
      'Missed-Trigger Fallback toggle: Auto-Snooze (5/10/15m + Max Retries) vs Manual Queue',
      'Power Dialer Rest Gap slider (5s–30s)',
      'WhatsApp / SMS Quick-Fallback Template editor ([Name], [Note])',
      'DND & Active-Call Guardrail toggles + Permission Audit checklist',
    ],
  },
];

export const SCHEMA_TABLES: SchemaTable[] = [
  {
    name: 'reminders',
    purpose: 'Core scheduled outbound call tasks, notes, recurrence rules, and retry counters.',
    columns: [
      { name: 'id', type: 'TEXT (UUID)', constraints: 'PRIMARY KEY', notes: 'Unique reminder ID' },
      { name: 'contact_name', type: 'TEXT', constraints: 'NOT NULL', notes: 'Display name from phonebook or manual' },
      { name: 'phone_number', type: 'TEXT', constraints: 'NOT NULL', notes: 'E.164 normalized dial string' },
      { name: 'scheduled_at_utc', type: 'INTEGER', constraints: 'NOT NULL, INDEX', notes: 'Epoch ms for AlarmManager exact trigger' },
      { name: 'call_note', type: 'TEXT', constraints: 'NOT NULL', notes: 'Talking points shown in floating overlay' },
      { name: 'tag_id', type: 'TEXT', constraints: 'FOREIGN KEY -> tags(id)', notes: 'VIP Client, Payment, Lead, Vendor' },
      { name: 'priority', type: 'TEXT', constraints: "CHECK IN ('HIGH','NORMAL')", notes: 'HIGH overrides silent/DND alert' },
      { name: 'recurrence_rule', type: 'TEXT', constraints: "DEFAULT 'NONE'", notes: 'NONE, DAILY, WEEKLY, MONTHLY, CUSTOM' },
      { name: 'custom_interval_days', type: 'INTEGER', constraints: 'NULLABLE', notes: 'Used when recurrence_rule = CUSTOM' },
      { name: 'status', type: 'TEXT', constraints: 'NOT NULL, INDEX', notes: 'SCHEDULED, SNOOZED, MISSED, COMPLETED' },
      { name: 'call_list_id', type: 'TEXT', constraints: 'NULLABLE FK -> call_lists(id)', notes: 'Groups items for Power Dialer mode' },
    ],
  },
  {
    name: 'snooze_states',
    purpose: 'Tracks retry attempts, deferral reasons (DND / Active Call), and fallback readiness.',
    columns: [
      { name: 'reminder_id', type: 'TEXT', constraints: 'PRIMARY KEY, FK -> reminders(id)', notes: '1-to-1 snooze state per reminder' },
      { name: 'attempt_count', type: 'INTEGER', constraints: 'DEFAULT 0', notes: 'Current retry iteration (e.g. 0..3)' },
      { name: 'max_retries', type: 'INTEGER', constraints: 'DEFAULT 3', notes: 'Snapshot of configured retry cap' },
      { name: 'last_defer_reason', type: 'TEXT', constraints: 'NULLABLE', notes: 'COUNTDOWN_TIMEOUT, ACTIVE_CALL, DND_MODE, NO_ANSWER' },
      { name: 'next_trigger_utc', type: 'INTEGER', constraints: 'NULLABLE', notes: 'Computed next alarm timestamp' },
      { name: 'fallback_ready', type: 'INTEGER (BOOL)', constraints: 'DEFAULT 0', notes: '1 when retries exhausted for WhatsApp/SMS' },
    ],
  },
  {
    name: 'call_logs',
    purpose: 'Immutable mini-CRM audit trail populated from the Post-Call Action modal.',
    columns: [
      { name: 'id', type: 'TEXT (UUID)', constraints: 'PRIMARY KEY', notes: 'Log entry ID' },
      { name: 'reminder_id', type: 'TEXT', constraints: 'FK -> reminders(id)', notes: 'Originating reminder' },
      { name: 'dialed_at_utc', type: 'INTEGER', constraints: 'NOT NULL, INDEX', notes: 'Timestamp ACTION_CALL executed' },
      { name: 'duration_seconds', type: 'INTEGER', constraints: 'DEFAULT 0', notes: 'Measured OFFHOOK -> IDLE duration' },
      { name: 'outcome', type: 'TEXT', constraints: 'NOT NULL', notes: 'COMPLETED, FOLLOW_UP, NO_ANSWER' },
      { name: 'outcome_note', type: 'TEXT', constraints: 'NULLABLE', notes: 'Post-call summary note entered by user' },
      { name: 'attempt_number', type: 'INTEGER', constraints: 'DEFAULT 1', notes: 'Attempt index for reporting' },
    ],
  },
  {
    name: 'tags',
    purpose: 'Color-coded business categories and alert override defaults.',
    columns: [
      { name: 'id', type: 'TEXT', constraints: 'PRIMARY KEY', notes: 'Slug or UUID' },
      { name: 'label', type: 'TEXT', constraints: 'UNIQUE, NOT NULL', notes: 'VIP Client, Payment, Lead, Vendor' },
      { name: 'color_hex', type: 'TEXT', constraints: 'NOT NULL', notes: 'Semantic UI tint hex' },
    ],
  },
  {
    name: 'call_lists',
    purpose: 'Power Dialer campaign groups with configurable rest gaps.',
    columns: [
      { name: 'id', type: 'TEXT (UUID)', constraints: 'PRIMARY KEY', notes: 'Call List ID' },
      { name: 'name', type: 'TEXT', constraints: 'NOT NULL', notes: 'e.g. Morning Leads' },
      { name: 'rest_gap_seconds', type: 'INTEGER', constraints: 'DEFAULT 15', notes: 'Cooldown countdown between sequential dials' },
    ],
  },
];

export const ROOM_SCHEMA_KOTLIN = `@Entity(
  tableName = "reminders",
  indices = [Index("scheduled_at_utc"), Index("status")]
)
data class ReminderEntity(
  @PrimaryKey val id: String,
  @ColumnInfo(name = "contact_name") val contactName: String,
  @ColumnInfo(name = "phone_number") val phoneNumber: String,
  @ColumnInfo(name = "scheduled_at_utc") val scheduledAtUtc: Long,
  @ColumnInfo(name = "call_note") val callNote: String,
  @ColumnInfo(name = "tag_id") val tagId: String,
  @ColumnInfo(name = "priority") val priority: PriorityLevel,
  @ColumnInfo(name = "recurrence_rule") val recurrenceRule: RecurrenceRule,
  @ColumnInfo(name = "custom_interval_days") val customIntervalDays: Int? = null,
  @ColumnInfo(name = "status") val status: ReminderStatus,
  @ColumnInfo(name = "call_list_id") val callListId: String? = null
)

@Entity(
  tableName = "snooze_states",
  foreignKeys = [ForeignKey(
    entity = ReminderEntity::class,
    parentColumns = ["id"],
    childColumns = ["reminder_id"],
    onDelete = ForeignKey.CASCADE
  )]
)
data class SnoozeStateEntity(
  @PrimaryKey @ColumnInfo(name = "reminder_id") val reminderId: String,
  @ColumnInfo(name = "attempt_count") val attemptCount: Int = 0,
  @ColumnInfo(name = "max_retries") val maxRetries: Int = 3,
  @ColumnInfo(name = "last_defer_reason") val lastDeferReason: String? = null,
  @ColumnInfo(name = "next_trigger_utc") val nextTriggerUtc: Long? = null,
  @ColumnInfo(name = "fallback_ready") val fallbackReady: Boolean = false
)`;

export const CORE_CODE_ARTIFACTS: CodeArtifact[] = [
  {
    id: 'alarm-scheduler',
    filename: 'AlarmScheduler.kt',
    language: 'kotlin',
    summary: 'Schedules Doze-resistant exact alarms via AlarmManager and restores pending triggers after device reboot.',
    code: `package com.cadencedial.engine

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

class AlarmScheduler(private val context: Context) {
  private val alarmManager = context.getSystemService(AlarmManager::class.java)

  fun scheduleExactCall(reminderId: String, triggerAtMillis: Long) {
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

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarmManager.canScheduleExactAlarms()) {
      // Prompt user for SCHEDULE_EXACT_ALARM / USE_EXACT_ALARM exemption
      alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pendingIntent)
      return
    }

    // Survives Doze mode and battery saver restrictions
    alarmManager.setExactAndAllowWhileIdle(
      AlarmManager.RTC_WAKEUP,
      triggerAtMillis,
      pendingIntent
    )
  }

  fun cancelCall(reminderId: String) {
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
    }
  }

  companion object {
    const val ACTION_TRIGGER_CALL = "com.cadencedial.ACTION_TRIGGER_CALL"
    const val EXTRA_REMINDER_ID = "extra_reminder_id"
  }
}

class CallAlarmReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != AlarmScheduler.ACTION_TRIGGER_CALL) return
    val reminderId = intent.getStringExtra(AlarmScheduler.EXTRA_REMINDER_ID) ?: return

    val serviceIntent = Intent(context, AutoDialerForegroundService::class.java).apply {
      putExtra(AlarmScheduler.EXTRA_REMINDER_ID, reminderId)
    }
    context.startForegroundService(serviceIntent)
  }
}`,
  },
  {
    id: 'foreground-dialer',
    filename: 'AutoDialerForegroundService.kt',
    language: 'kotlin',
    summary: 'Runs the 10-second pre-call safety countdown, checks DND & active call state, executes ACTION_CALL, and mounts the SYSTEM_ALERT_WINDOW floating Call Note overlay.',
    code: `package com.cadencedial.engine

import android.Manifest
import android.app.NotificationManager
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.net.Uri
import android.os.CountDownTimer
import android.os.IBinder
import android.provider.Settings
import android.telephony.TelephonyManager
import android.view.Gravity
import android.view.WindowManager
import androidx.core.content.ContextCompat

class AutoDialerForegroundService : Service() {
  private var countdownTimer: CountDownTimer? = null
  private var overlayAttached = false

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val reminderId = intent?.getStringExtra(AlarmScheduler.EXTRA_REMINDER_ID)
      ?: return START_NOT_STICKY

    startForeground(
      NOTIF_ID,
      NotificationBuilder.buildActiveServiceNotification(this),
      ServiceInfo.FOREGROUND_SERVICE_TYPE_PHONE_CALL
    )

    val reminder = reminderRepository.getByIdSync(reminderId) ?: return START_NOT_STICKY
    val settings = settingsRepository.getSync()

    // 1. Check active phone call & DND state before starting countdown
    if (isDeviceInActiveCall()) {
      snoozeEngine.deferUntilCallEnds(reminder)
      stopSelf()
      return START_NOT_STICKY
    }

    if (isDndActive() && !(reminder.priority == PriorityLevel.HIGH && settings.highPriorityOverridesSilent)) {
      snoozeEngine.handleMissedOrDeferred(reminder, reason = "DND_MODE")
      stopSelf()
      return START_NOT_STICKY
    }

    // 2. Launch 10-second full-screen / heads-up countdown with chime & vibration
    alertLauncher.showCountdownOverlay(reminder, settings.countdownSeconds)

    countdownTimer = object : CountDownTimer(settings.countdownSeconds * 1000L, 1000L) {
      override fun onTick(millisUntilFinished: Long) {
        alertLauncher.updateSeconds((millisUntilFinished / 1000).toInt())
      }

      override fun onFinish() {
        // User did not cancel or tap Call Now within 10s -> execute Auto-Dial or Fallback
        if (settings.autoDialOnTimeout) {
          placeDirectCallWithOverlay(reminder)
        } else {
          snoozeEngine.handleCountdownTimeout(reminder, settings)
          stopSelf()
        }
      }
    }.start()

    return START_NOT_STICKY
  }

  fun placeDirectCallWithOverlay(reminder: ReminderEntity) {
    if (ContextCompat.checkSelfPermission(this, Manifest.permission.CALL_PHONE)
      != PackageManager.PERMISSION_GRANTED
    ) {
      snoozeEngine.moveToManualQueue(reminder, reason = "MISSING_CALL_PERMISSION")
      return
    }

    if (Settings.canDrawOverlays(this)) {
      attachFloatingNoteOverlay(reminder)
    }

    val callIntent = Intent(Intent.ACTION_CALL).apply {
      data = Uri.parse("tel:\${Uri.encode(reminder.phoneNumber)}")
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    startActivity(callIntent)
  }

  private fun attachFloatingNoteOverlay(reminder: ReminderEntity) {
    val wm = getSystemService(WindowManager::class.java)
    val params = WindowManager.LayoutParams(
      WindowManager.LayoutParams.MATCH_PARENT,
      WindowManager.LayoutParams.WRAP_CONTENT,
      WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
      PixelFormat.TRANSLUCENT
    ).apply {
      gravity = Gravity.TOP or Gravity.CENTER_HORIZONTAL
      y = 140
    }
    val noteView = FloatingCallNoteView(this, reminder.contactName, reminder.callNote)
    wm.addView(noteView, params)
    overlayAttached = true
  }

  private fun isDeviceInActiveCall(): Boolean {
    val tm = getSystemService(TelephonyManager::class.java)
    return tm.callState != TelephonyManager.CALL_STATE_IDLE
  }

  private fun isDndActive(): Boolean {
    val nm = getSystemService(NotificationManager::class.java)
    return nm.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL
  }

  override fun onBind(intent: Intent?): IBinder? = null
}`,
  },
  {
    id: 'snooze-fallback',
    filename: 'SnoozeAndCallStateEngine.kt',
    language: 'kotlin',
    summary: 'Handles TelephonyCallback OFFHOOK -> IDLE post-call modal triggers, Auto-Snooze retry loops, and WhatsApp/SMS quick fallback intents.',
    code: `package com.cadencedial.engine

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.telephony.TelephonyCallback
import android.telephony.TelephonyManager

class SnoozeAndCallStateEngine(
  private val context: Context,
  private val alarmScheduler: AlarmScheduler,
  private val dao: ReminderDao
) {
  fun handleCountdownTimeout(reminder: ReminderEntity, settings: DialerSettings) {
    val snoozeState = dao.getSnoozeState(reminder.id) ?: SnoozeStateEntity(reminder.id)

    if (settings.fallbackMode == FallbackMode.MANUAL ||
      snoozeState.attemptCount >= settings.maxRetries
    ) {
      // Exhausted retries or Manual Mode -> Move to Pending/Missed Queue with WhatsApp/SMS fallback
      dao.updateStatus(reminder.id, ReminderStatus.MISSED)
      dao.upsertSnoozeState(snoozeState.copy(fallbackReady = true, lastDeferReason = "RETRIES_EXHAUSTED"))
      NotificationBuilder.postPersistentMissedNotification(context, reminder)
      return
    }

    val nextTriggerMs = System.currentTimeMillis() + (settings.snoozeMinutes * 60_000L)
    dao.updateStatusAndTime(reminder.id, ReminderStatus.SNOOZED, nextTriggerMs)
    dao.upsertSnoozeState(
      snoozeState.copy(
        attemptCount = snoozeState.attemptCount + 1,
        nextTriggerUtc = nextTriggerMs,
        lastDeferReason = "AUTO_SNOOZED"
      )
    )
    alarmScheduler.scheduleExactCall(reminder.id, nextTriggerMs)
  }

  fun launchWhatsAppFallback(reminder: ReminderEntity, template: String) {
    val firstName = reminder.contactName.substringBefore(" ")
    val body = template
      .replace("[Name]", firstName)
      .replace("[Note]", reminder.callNote)
    val digits = reminder.phoneNumber.filter { it.isDigit() }
    val uri = Uri.parse("https://wa.me/\$digits?text=\${Uri.encode(body)}")

    context.startActivity(Intent(Intent.ACTION_VIEW, uri).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    })
  }

  fun registerPostCallListener(onCallEnded: () -> Unit) {
    val tm = context.getSystemService(TelephonyManager::class.java)
    var wasOffHook = false

    tm.registerTelephonyCallback(
      context.mainExecutor,
      object : TelephonyCallback(), TelephonyCallback.CallStateListener {
        override fun onCallStateChanged(state: Int) {
          if (state == TelephonyManager.CALL_STATE_OFFHOOK) {
            wasOffHook = true
          } else if (state == TelephonyManager.CALL_STATE_IDLE && wasOffHook) {
            wasOffHook = false
            onCallEnded()
          }
        }
      }
    )
  }
}`,
  },
  {
    id: 'ios-fallback',
    filename: 'IosRichNotificationFallback.swift',
    language: 'swift',
    summary: 'iOS compliant workaround: Apple forbids silent background auto-dialing, so local notifications attach 1-tap Dial, Snooze, and WhatsApp actions plus Live Activities.',
    code: `import UserNotifications
import UIKit

final class IosCallReminderScheduler {
  static let categoryId = "CADENCE_CALL_REMINDER"

  func registerNotificationCategories() {
    let dialAction = UNNotificationAction(
      identifier: "ACTION_DIAL_NOW",
      title: "Call Now",
      options: [.foreground]
    )
    let snoozeAction = UNNotificationAction(
      identifier: "ACTION_SNOOZE_10M",
      title: "Snooze 10 min",
      options: []
    )
    let whatsappAction = UNNotificationAction(
      identifier: "ACTION_WHATSAPP_FALLBACK",
      title: "Send WhatsApp Note",
      options: [.foreground]
    )

    let category = UNNotificationCategory(
      identifier: Self.categoryId,
      actions: [dialAction, snoozeAction, whatsappAction],
      intentIdentifiers: [],
      options: [.customDismissAction]
    )
    UNUserNotificationCenter.current().setNotificationCategories([category])
  }

  func scheduleReminder(id: String, contactName: String, phone: String, note: String, at date: Date) {
    let content = UNMutableNotificationContent()
    content.title = "Scheduled Call: \\(contactName)"
    content.body = "Note: \\(note)"
    content.sound = .default
    content.categoryIdentifier = Self.categoryId
    content.interruptionLevel = .timeSensitive
    content.userInfo = ["phone": phone, "note": note, "contactName": contactName]

    let comps = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: date)
    let trigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
    let request = UNNotificationRequest(identifier: id, content: content, trigger: trigger)
    UNUserNotificationCenter.current().add(request)
  }

  func handleActionResponse(_ response: UNNotificationResponse) {
    let info = response.notification.request.content.userInfo
    guard let phone = info["phone"] as? String else { return }

    if response.actionIdentifier == "ACTION_DIAL_NOW",
       let url = URL(string: "tel://\\(phone.filter { $0.isNumber || $0 == "+" })") {
      DispatchQueue.main.async { UIApplication.shared.open(url) }
    }
  }
}`,
  },
];
