import Foundation
import UIKit
import UserNotifications

final class NotificationManager: NSObject, UNUserNotificationCenterDelegate {
    static let shared = NotificationManager()

    static let categoryId = "CADENCE_CALL_REMINDER"
    static let callNowActionId = "CALL_NOW_ACTION"
    static let snoozeActionId = "SNOOZE_ACTION"
    static let whatsappActionId = "WHATSAPP_ACTION"
    static let dismissActionId = "DISMISS_ACTION"

    private static let storageKey = "cadence_dial_ios_payload_v1"
    private static let prefix = "cadence-call-"
    private static let nagPrefix = "cadence-nag-"

    weak var actionDelegate: NativeActionConsumer?

    private override init() {
        super.init()
    }

    func registerCategories() {
        let callNow = UNNotificationAction(
            identifier: Self.callNowActionId,
            title: "Call Now",
            options: [.foreground]
        )
        let snooze = UNNotificationAction(
            identifier: Self.snoozeActionId,
            title: "Snooze 10m",
            options: []
        )
        let whatsapp = UNNotificationAction(
            identifier: Self.whatsappActionId,
            title: "WhatsApp",
            options: [.foreground]
        )
        let dismiss = UNNotificationAction(
            identifier: Self.dismissActionId,
            title: "Dismiss",
            options: [.destructive]
        )

        let category = UNNotificationCategory(
            identifier: Self.categoryId,
            actions: [callNow, snooze, whatsapp, dismiss],
            intentIdentifiers: [],
            options: [.customDismissAction]
        )
        UNUserNotificationCenter.current().setNotificationCategories([category])
    }

    func requestAuthorization(completion: ((Bool) -> Void)? = nil) {
        UNUserNotificationCenter.current().requestAuthorization(
            options: [.alert, .sound, .badge]
        ) { granted, _ in
            DispatchQueue.main.async {
                completion?(granted)
            }
        }
    }

    func syncReminders(payloadJson: String) {
        guard let data = payloadJson.data(using: .utf8),
              let payload = try? JSONDecoder().decode(NativeSyncPayload.self, from: data) else {
            return
        }
        UserDefaults.standard.set(payloadJson, forKey: Self.storageKey)
        rescheduleAll(from: payload)
    }

    private func loadStoredPayload() -> NativeSyncPayload? {
        guard let raw = UserDefaults.standard.string(forKey: Self.storageKey),
              let data = raw.data(using: .utf8) else {
            return nil
        }
        return try? JSONDecoder().decode(NativeSyncPayload.self, from: data)
    }

    private func saveStoredPayload(_ payload: NativeSyncPayload) {
        guard let data = try? JSONEncoder().encode(payload),
              let raw = String(data: data, encoding: .utf8) else {
            return
        }
        UserDefaults.standard.set(raw, forKey: Self.storageKey)
    }

    private func rescheduleAll(from payload: NativeSyncPayload) {
        let center = UNUserNotificationCenter.current()
        center.getPendingNotificationRequests { requests in
            let oldIds = requests
                .map(\.identifier)
                .filter { $0.hasPrefix(Self.prefix) || $0.hasPrefix(Self.nagPrefix) }
            if !oldIds.isEmpty {
                center.removePendingNotificationRequests(withIdentifiers: oldIds)
            }

            let now = Date()
            let snoozeMins = payload.settings?.snoozeMinutes ?? 10
            let active = payload.reminders.filter { reminder in
                let isSample = reminder.isSample ?? false
                let isActiveStatus = reminder.status == "SCHEDULED" || reminder.status == "SNOOZED"
                return !isSample && isActiveStatus
            }

            // iOS caps pending local notifications at 64 total; keep within 30 reminders (x2 max with nag)
            for reminder in active.prefix(30) {
                guard let fireDate = DateParsing.parseISO(reminder.scheduledAt) else {
                    continue
                }
                let secondsUntil = fireDate.timeIntervalSince(now)
                // Ignore stale notifications older than 2 minutes
                if secondsUntil < -120 {
                    continue
                }

                self.scheduleSingleReminder(
                    reminder: reminder,
                    fireDate: fireDate,
                    secondsUntil: secondsUntil,
                    snoozeMinutes: snoozeMins,
                    center: center
                )
            }
        }
    }

    private func scheduleSingleReminder(
        reminder: NativeReminder,
        fireDate: Date,
        secondsUntil: TimeInterval,
        snoozeMinutes: Int,
        center: UNUserNotificationCenter
    ) {
        let content = UNMutableNotificationContent()
        content.title = "Call Due: \(reminder.contactName)"
        content.subtitle = "\(reminder.tag) · \(reminder.phoneNumber)"
        content.body = reminder.note.isEmpty
            ? "Tap Call Now to dial immediately."
            : "\(reminder.note) — Tap Call Now or hold for Snooze (\(snoozeMinutes)m)."
        content.sound = .default
        content.categoryIdentifier = Self.categoryId
        content.threadIdentifier = "cadence-calls"
        content.userInfo = [
            "reminderId": reminder.id,
            "phoneNumber": reminder.phoneNumber,
            "contactName": reminder.contactName,
            "note": reminder.note,
            "snoozeMinutes": snoozeMinutes
        ]
        if #available(iOS 15.0, *) {
            content.interruptionLevel = reminder.priority == "HIGH" ? .timeSensitive : .active
        }

        let primaryTrigger: UNNotificationTrigger
        if secondsUntil <= 5 {
            primaryTrigger = UNTimeIntervalNotificationTrigger(timeInterval: 2, repeats: false)
        } else {
            let comps = Calendar.current.dateComponents(
                [.year, .month, .day, .hour, .minute, .second],
                from: fireDate
            )
            primaryTrigger = UNCalendarNotificationTrigger(dateMatching: comps, repeats: false)
        }

        let primaryRequest = UNNotificationRequest(
            identifier: "\(Self.prefix)\(reminder.id)",
            content: content,
            trigger: primaryTrigger
        )
        center.add(primaryRequest)

        // Secondary reminder 60s later for HIGH priority calls if not already acknowledged
        if reminder.priority == "HIGH" {
            let nagContent = content.mutableCopy() as? UNMutableNotificationContent ?? content
            nagContent.title = "Follow-Up Alert: \(reminder.contactName)"
            let nagDelay = max(secondsUntil, 2) + 60
            let nagTrigger = UNTimeIntervalNotificationTrigger(timeInterval: nagDelay, repeats: false)
            let nagRequest = UNNotificationRequest(
                identifier: "\(Self.nagPrefix)\(reminder.id)",
                content: nagContent,
                trigger: nagTrigger
            )
            center.add(nagRequest)
        }
    }

    // Show notification banner & sound even when app is open in foreground
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        if #available(iOS 14.0, *) {
            completionHandler([.banner, .list, .sound, .badge])
        } else {
            completionHandler([.alert, .sound])
        }
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let userInfo = response.notification.request.content.userInfo
        let reminderId = userInfo["reminderId"] as? String ?? ""
        let phoneNumber = userInfo["phoneNumber"] as? String ?? ""
        let snoozeMinutes = userInfo["snoozeMinutes"] as? Int ?? 10

        if !reminderId.isEmpty {
            center.removePendingNotificationRequests(withIdentifiers: ["\(Self.nagPrefix)\(reminderId)"])
        }

        switch response.actionIdentifier {
        case Self.snoozeActionId:
            handleBackgroundSnooze(reminderId: reminderId, snoozeMinutes: snoozeMinutes)
            DispatchQueue.main.async {
                self.actionDelegate?.enqueueNativeAction([
                    "type": "snooze",
                    "reminderId": reminderId,
                    "snoozeMinutes": snoozeMinutes
                ])
            }

        case Self.whatsappActionId:
            let digits = phoneNumber.filter { $0.isNumber }
            if !digits.isEmpty, let waUrl = URL(string: "https://wa.me/\(digits)") {
                DispatchQueue.main.async {
                    UIApplication.shared.open(waUrl)
                }
            }
            DispatchQueue.main.async {
                self.actionDelegate?.enqueueNativeAction([
                    "type": "whatsapp",
                    "reminderId": reminderId
                ])
            }

        case Self.dismissActionId, UNNotificationDismissActionIdentifier:
            DispatchQueue.main.async {
                self.actionDelegate?.enqueueNativeAction([
                    "type": "cancel",
                    "reminderId": reminderId
                ])
            }

        case Self.callNowActionId, UNNotificationDefaultActionIdentifier:
            let sanitized = phoneNumber.filter { $0.isNumber || $0 == "+" }
            if !sanitized.isEmpty, let telUrl = URL(string: "tel://\(sanitized)") {
                DispatchQueue.main.async {
                    UIApplication.shared.open(telUrl)
                }
            }
            DispatchQueue.main.async {
                self.actionDelegate?.enqueueNativeAction([
                    "type": "callNow",
                    "reminderId": reminderId
                ])
            }

        default:
            break
        }

        completionHandler()
    }

    private func handleBackgroundSnooze(reminderId: String, snoozeMinutes: Int) {
        guard var payload = loadStoredPayload(),
              let index = payload.reminders.firstIndex(where: { $0.id == reminderId }) else {
            return
        }

        let nextDate = Date().addingTimeInterval(TimeInterval(snoozeMinutes * 60))
        payload.reminders[index].scheduledAt = DateParsing.formatISO(nextDate)
        payload.reminders[index].status = "SNOOZED"
        payload.reminders[index].retryCount = (payload.reminders[index].retryCount ?? 0) + 1
        saveStoredPayload(payload)

        scheduleSingleReminder(
            reminder: payload.reminders[index],
            fireDate: nextDate,
            secondsUntil: TimeInterval(snoozeMinutes * 60),
            snoozeMinutes: snoozeMinutes,
            center: UNUserNotificationCenter.current()
        )
    }
}

protocol NativeActionConsumer: AnyObject {
    func enqueueNativeAction(_ action: [String: Any])
}
