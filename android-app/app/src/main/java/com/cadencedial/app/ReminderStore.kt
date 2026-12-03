package com.cadencedial.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant

data class NativeReminder(
    val id: String,
    val contactName: String,
    val phoneNumber: String,
    val scheduledAtMillis: Long,
    val note: String,
    val tag: String,
    val priority: String,
    val status: String,
    val retryCount: Int
)

data class NativeSettings(
    val snoozeMinutes: Int = 5,
    val maxRetries: Int = 3,
    val countdownSeconds: Int = 10,
    val highPriorityOverridesSilent: Boolean = true,
    val fallbackMode: String = "AUTO_SNOOZE"
)

object ReminderStore {
    private const val PREFS_NAME = "cadence_dial_native_store"
    private const val KEY_REMINDERS = "reminders_json"
    private const val KEY_SETTINGS = "settings_json"

    fun savePayload(context: Context, payloadJson: String): Pair<List<NativeReminder>, NativeSettings> {
        val root = JSONObject(payloadJson)
        val remindersArr = root.optJSONArray("reminders") ?: JSONArray()
        val settingsObj = root.optJSONObject("settings") ?: JSONObject()

        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .putString(KEY_REMINDERS, remindersArr.toString())
            .putString(KEY_SETTINGS, settingsObj.toString())
            .apply()

        return Pair(parseReminders(remindersArr), parseSettings(settingsObj))
    }

    fun getReminders(context: Context): List<NativeReminder> {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_REMINDERS, "[]") ?: "[]"
        return parseReminders(JSONArray(raw))
    }

    fun getReminderById(context: Context, id: String): NativeReminder? {
        return getReminders(context).firstOrNull { it.id == id }
    }

    fun getSettings(context: Context): NativeSettings {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_SETTINGS, "{}") ?: "{}"
        return parseSettings(JSONObject(raw))
    }

    fun updateReminderAfterAction(
        context: Context,
        reminderId: String,
        newStatus: String,
        newScheduledAtMillis: Long? = null,
        newRetryCount: Int? = null
    ) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_REMINDERS, "[]") ?: "[]"
        val arr = JSONArray(raw)
        for (i in 0 until arr.length()) {
            val obj = arr.getJSONObject(i)
            if (obj.optString("id") == reminderId) {
                obj.put("status", newStatus)
                if (newScheduledAtMillis != null) {
                    obj.put("scheduledAt", Instant.ofEpochMilli(newScheduledAtMillis).toString())
                }
                if (newRetryCount != null) {
                    obj.put("retryCount", newRetryCount)
                }
                break
            }
        }
        prefs.edit().putString(KEY_REMINDERS, arr.toString()).apply()
    }

    private fun parseReminders(arr: JSONArray): List<NativeReminder> {
        val list = mutableListOf<NativeReminder>()
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            val iso = obj.optString("scheduledAt", "")
            val millis = try {
                if (iso.isNotEmpty()) Instant.parse(iso).toEpochMilli() else 0L
            } catch (_: Exception) {
                0L
            }
            if (millis <= 0L) continue
            list.add(
                NativeReminder(
                    id = obj.optString("id"),
                    contactName = obj.optString("contactName", "Contact"),
                    phoneNumber = obj.optString("phoneNumber", ""),
                    scheduledAtMillis = millis,
                    note = obj.optString("note", ""),
                    tag = obj.optString("tag", "Call"),
                    priority = obj.optString("priority", "NORMAL"),
                    status = obj.optString("status", "SCHEDULED"),
                    retryCount = obj.optInt("retryCount", 0)
                )
            )
        }
        return list
    }

    private fun parseSettings(obj: JSONObject): NativeSettings {
        return NativeSettings(
            snoozeMinutes = obj.optInt("snoozeMinutes", 5).coerceAtLeast(1),
            maxRetries = obj.optInt("maxRetries", 3).coerceAtLeast(1),
            countdownSeconds = obj.optInt("countdownSeconds", 10).coerceAtLeast(3),
            highPriorityOverridesSilent = obj.optBoolean("highPriorityOverridesSilent", true),
            fallbackMode = obj.optString("fallbackMode", "AUTO_SNOOZE")
        )
    }
}
