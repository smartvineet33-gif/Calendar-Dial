import Foundation

struct NativeReminder: Codable {
    let id: String
    let contactName: String
    let phoneNumber: String
    let company: String?
    var scheduledAt: String
    let note: String
    let tag: String
    let priority: String
    var status: String
    var retryCount: Int?
    let isSample: Bool?

    var sanitizedDialDigits: String {
        phoneNumber.filter { $0.isNumber || $0 == "+" }
    }

    var whatsappDigits: String {
        phoneNumber.filter { $0.isNumber }
    }
}

struct NativeSettings: Codable {
    let snoozeMinutes: Int?
    let maxRetries: Int?
    let countdownSeconds: Int?
    let highPriorityOverridesSilent: Bool?
}

struct NativeSyncPayload: Codable {
    let reminders: [NativeReminder]
    let settings: NativeSettings?
}

enum DateParsing {
    private static let fractionalFormatter: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return formatter
    }()

    private static let standardFormatter: ISO8601DateFormatter = {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime]
        return formatter
    }()

    static func parseISO(_ raw: String) -> Date? {
        if let date = fractionalFormatter.date(from: raw) {
            return date
        }
        return standardFormatter.date(from: raw)
    }

    static func formatISO(_ date: Date) -> String {
        fractionalFormatter.string(from: date)
    }
}
