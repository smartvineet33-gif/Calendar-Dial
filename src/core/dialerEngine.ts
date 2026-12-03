export type ReminderTag = 'VIP Client' | 'Payment' | 'Lead' | 'Vendor';
export type PriorityLevel = 'HIGH' | 'NORMAL';
export type RecurrenceRule = 'NONE' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'CUSTOM';
export type ReminderStatus = 'SCHEDULED' | 'SNOOZED' | 'MISSED' | 'COMPLETED' | 'CANCELLED';
export type FallbackMode = 'AUTO_SNOOZE' | 'MANUAL';
export type CallOutcome = 'COMPLETED' | 'FOLLOW_UP' | 'NO_ANSWER';
export type FollowUpPreset = 'TOMORROW' | 'NEXT_WEEK' | 'CUSTOM';
export type OsPlatform = 'ANDROID' | 'IOS';

export interface PermissionState {
  callPhone: boolean;
  readContacts: boolean;
  systemAlertWindow: boolean;
  readPhoneState: boolean;
  notifications: boolean;
}

export interface DialerSettings {
  fallbackMode: FallbackMode;
  snoozeMinutes: 5 | 10 | 15;
  maxRetries: number;
  countdownSeconds: number;
  powerDialerRestSeconds: number;
  fallbackTemplate: string;
  highPriorityOverridesSilent: boolean;
}

export interface CallReminder {
  id: string;
  contactName: string;
  phoneNumber: string;
  company?: string;
  scheduledAt: string; // ISO string
  note: string;
  tag: ReminderTag;
  priority: PriorityLevel;
  recurrence: RecurrenceRule;
  customIntervalDays?: number;
  status: ReminderStatus;
  retryCount: number;
  callListId?: string;
  createdAt: string;
  isSample?: boolean;
}

export interface CallLogEntry {
  id: string;
  reminderId: string;
  contactName: string;
  phoneNumber: string;
  note: string;
  outcome: CallOutcome;
  outcomeNote: string;
  dialedAt: string;
  durationSeconds: number;
  attemptNumber: number;
}

export interface CallList {
  id: string;
  name: string;
  description: string;
  reminderIds: string[];
}

export interface DeviceEnvironment {
  platform: OsPlatform;
  isOnActiveCall: boolean;
  isDndActive: boolean;
  isBatterySaverActive: boolean;
}

export interface ReminderInput {
  contactName: string;
  phoneNumber: string;
  company?: string;
  scheduledAt: string;
  note: string;
  tag: ReminderTag;
  priority: PriorityLevel;
  recurrence: RecurrenceRule;
  customIntervalDays?: number;
  callListId?: string;
}

export type TriggerDecision =
  | {
      action: 'START_COUNTDOWN';
      countdownSeconds: number;
      overridesSilent: boolean;
      reason: string;
    }
  | {
      action: 'DEFER_ACTIVE_CALL';
      reason: string;
    }
  | {
      action: 'DEFER_DND';
      reason: string;
    }
  | {
      action: 'IOS_RICH_NOTIFICATION';
      reason: string;
    };

export function validateReminderInput(input: ReminderInput): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const digits = input.phoneNumber.replace(/\D/g, '');

  if (!input.contactName.trim()) {
    errors.contactName = 'Contact name is required.';
  }
  if (digits.length < 7) {
    errors.phoneNumber = 'Enter a valid phone number (at least 7 digits).';
  }
  if (!input.scheduledAt || Number.isNaN(Date.parse(input.scheduledAt))) {
    errors.scheduledAt = 'Select a valid date and time.';
  }
  if (!input.note.trim()) {
    errors.note = 'Add a short call note or agenda for the in-call overlay.';
  }
  if (
    input.recurrence === 'CUSTOM' &&
    (!input.customIntervalDays || input.customIntervalDays < 1)
  ) {
    errors.customIntervalDays = 'Custom interval must be at least 1 day.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function createReminder(
  input: ReminderInput,
  id: string,
  nowIso: string = new Date().toISOString()
): CallReminder {
  const validation = validateReminderInput(input);
  if (!validation.valid) {
    const firstError = Object.values(validation.errors)[0];
    throw new Error(firstError);
  }

  return {
    id,
    contactName: input.contactName.trim(),
    phoneNumber: input.phoneNumber.trim(),
    company: input.company?.trim() || undefined,
    scheduledAt: new Date(input.scheduledAt).toISOString(),
    note: input.note.trim(),
    tag: input.tag,
    priority: input.priority,
    recurrence: input.recurrence,
    customIntervalDays:
      input.recurrence === 'CUSTOM' ? input.customIntervalDays ?? 3 : undefined,
    status: 'SCHEDULED',
    retryCount: 0,
    callListId: input.callListId,
    createdAt: nowIso,
  };
}

export function evaluateTrigger(
  reminder: CallReminder,
  env: DeviceEnvironment,
  settings: DialerSettings
): TriggerDecision {
  if (env.isOnActiveCall) {
    return {
      action: 'DEFER_ACTIVE_CALL',
      reason:
        'Active phone call detected via READ_PHONE_STATE. Auto-dialing is paused until the current conversation ends.',
    };
  }

  const canBypassDnd =
    reminder.priority === 'HIGH' && settings.highPriorityOverridesSilent;

  if (env.isDndActive && !canBypassDnd) {
    return {
      action: 'DEFER_DND',
      reason:
        'Device is in Do-Not-Disturb / Meeting mode. Normal-priority auto-dial paused.',
    };
  }

  if (env.platform === 'IOS') {
    return {
      action: 'IOS_RICH_NOTIFICATION',
      reason:
        'Apple iOS prohibits background auto-dialing. Delivering an actionable rich notification with 1-tap dial and note preview.',
    };
  }

  return {
    action: 'START_COUNTDOWN',
    countdownSeconds: settings.countdownSeconds,
    overridesSilent: env.isDndActive && canBypassDnd,
    reason: canBypassDnd && env.isDndActive
      ? 'High-priority reminder overriding Do-Not-Disturb for pre-call safety alert.'
      : 'Exact alarm triggered via AlarmManager. Starting pre-call safety countdown.',
  };
}

export function snoozeReminder(
  reminder: CallReminder,
  minutes: number,
  nowMs: number = Date.now(),
  incrementRetry: boolean = true
): CallReminder {
  const nextAt = new Date(nowMs + minutes * 60 * 1000).toISOString();
  return {
    ...reminder,
    scheduledAt: nextAt,
    status: 'SNOOZED',
    retryCount: incrementRetry ? reminder.retryCount + 1 : reminder.retryCount,
  };
}

export function handleCountdownTimeout(
  reminder: CallReminder,
  settings: DialerSettings,
  nowMs: number = Date.now()
): {
  updatedReminder: CallReminder;
  outcome: 'AUTO_SNOOZED' | 'MOVED_TO_MISSED_EXHAUSTED' | 'MOVED_TO_MISSED_MANUAL';
} {
  if (settings.fallbackMode === 'MANUAL') {
    return {
      updatedReminder: {
        ...reminder,
        status: 'MISSED',
      },
      outcome: 'MOVED_TO_MISSED_MANUAL',
    };
  }

  if (reminder.retryCount < settings.maxRetries) {
    return {
      updatedReminder: snoozeReminder(
        reminder,
        settings.snoozeMinutes,
        nowMs,
        true
      ),
      outcome: 'AUTO_SNOOZED',
    };
  }

  return {
    updatedReminder: {
      ...reminder,
      status: 'MISSED',
    },
    outcome: 'MOVED_TO_MISSED_EXHAUSTED',
  };
}

export function computeNextRecurrenceIso(
  currentIso: string,
  recurrence: RecurrenceRule,
  customIntervalDays?: number
): string | null {
  if (recurrence === 'NONE') return null;
  const date = new Date(currentIso);
  switch (recurrence) {
    case 'DAILY':
      date.setDate(date.getDate() + 1);
      break;
    case 'WEEKLY':
      date.setDate(date.getDate() + 7);
      break;
    case 'MONTHLY':
      date.setMonth(date.getMonth() + 1);
      break;
    case 'CUSTOM':
      date.setDate(date.getDate() + Math.max(1, customIntervalDays ?? 3));
      break;
  }
  return date.toISOString();
}

export function applyPostCallOutcome(params: {
  reminder: CallReminder;
  outcome: CallOutcome;
  outcomeNote: string;
  durationSeconds: number;
  followUpPreset?: FollowUpPreset;
  customFollowUpIso?: string;
  settings: DialerSettings;
  nowMs?: number;
  newIds: { logId: string; nextReminderId: string };
}): {
  updatedReminder: CallReminder;
  spawnedReminder: CallReminder | null;
  logEntry: CallLogEntry;
} {
  const {
    reminder,
    outcome,
    outcomeNote,
    durationSeconds,
    followUpPreset = 'TOMORROW',
    customFollowUpIso,
    settings,
    nowMs = Date.now(),
    newIds,
  } = params;

  const nowIso = new Date(nowMs).toISOString();
  const logEntry: CallLogEntry = {
    id: newIds.logId,
    reminderId: reminder.id,
    contactName: reminder.contactName,
    phoneNumber: reminder.phoneNumber,
    note: reminder.note,
    outcome,
    outcomeNote: outcomeNote.trim(),
    dialedAt: nowIso,
    durationSeconds,
    attemptNumber: reminder.retryCount + 1,
  };

  if (outcome === 'COMPLETED') {
    const nextIso = computeNextRecurrenceIso(
      reminder.scheduledAt,
      reminder.recurrence,
      reminder.customIntervalDays
    );
    const spawnedReminder: CallReminder | null = nextIso
      ? {
          ...reminder,
          id: newIds.nextReminderId,
          scheduledAt: nextIso,
          status: 'SCHEDULED',
          retryCount: 0,
          createdAt: nowIso,
        }
      : null;

    return {
      updatedReminder: { ...reminder, status: 'COMPLETED' },
      spawnedReminder,
      logEntry,
    };
  }

  if (outcome === 'FOLLOW_UP') {
    let nextDate = new Date(nowMs);
    if (followUpPreset === 'TOMORROW') {
      nextDate.setDate(nextDate.getDate() + 1);
      nextDate.setHours(10, 0, 0, 0);
    } else if (followUpPreset === 'NEXT_WEEK') {
      nextDate.setDate(nextDate.getDate() + 7);
      nextDate.setHours(10, 0, 0, 0);
    } else if (followUpPreset === 'CUSTOM' && customFollowUpIso) {
      nextDate = new Date(customFollowUpIso);
    }

    const carriedNote = outcomeNote.trim()
      ? `${reminder.note} — Follow-up: ${outcomeNote.trim()}`
      : reminder.note;

    const spawnedReminder: CallReminder = {
      ...reminder,
      id: newIds.nextReminderId,
      scheduledAt: nextDate.toISOString(),
      note: carriedNote,
      status: 'SCHEDULED',
      retryCount: 0,
      recurrence: 'NONE',
      createdAt: nowIso,
    };

    return {
      updatedReminder: { ...reminder, status: 'COMPLETED' },
      spawnedReminder,
      logEntry,
    };
  }

  // NO_ANSWER -> automatically queue retry for 30 minutes later (unless retries exceeded)
  if (reminder.retryCount < settings.maxRetries) {
    return {
      updatedReminder: snoozeReminder(reminder, 30, nowMs, true),
      spawnedReminder: null,
      logEntry,
    };
  }

  return {
    updatedReminder: { ...reminder, status: 'MISSED' },
    spawnedReminder: null,
    logEntry,
  };
}

export function buildFallbackMessage(
  template: string,
  reminder: Pick<CallReminder, 'contactName' | 'note'>
): string {
  const firstName = reminder.contactName.trim().split(/\s+/)[0] || reminder.contactName;
  return template
    .replace(/\[Name\]/gi, firstName)
    .replace(/\[FullName\]/gi, reminder.contactName)
    .replace(/\[Note\]/gi, reminder.note);
}

export function parseVoiceDictation(
  transcript: string,
  knownContacts: Array<{ name: string; phoneNumber: string; company?: string }>,
  baseDate: Date = new Date()
): Partial<ReminderInput> {
  const raw = transcript.trim();
  if (!raw) return {};

  const lower = raw.toLowerCase();
  const result: Partial<ReminderInput> = {};

  // Match known contact if spoken
  const matchedContact = knownContacts.find((c) => {
    const parts = c.name.toLowerCase().split(/\s+/);
    return (
      lower.includes(c.name.toLowerCase()) ||
      (parts[0] && parts[0].length > 2 && lower.includes(parts[0]))
    );
  });

  if (matchedContact) {
    result.contactName = matchedContact.name;
    result.phoneNumber = matchedContact.phoneNumber;
    if (matchedContact.company) result.company = matchedContact.company;
  } else {
    const nameMatch = raw.match(/(?:call|dial|remind me to call)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i);
    if (nameMatch?.[1]) {
      result.contactName = nameMatch[1]
        .replace(/\b(tomorrow|today|at|about|regarding)\b.*/i, '')
        .trim();
    }
  }

  // Priority detection
  if (/\b(urgent|high priority|vip|asap|important)\b/i.test(lower)) {
    result.priority = 'HIGH';
  } else {
    result.priority = 'NORMAL';
  }

  // Tag detection
  if (/\b(invoice|payment|billing|overdue|wire)\b/i.test(lower)) {
    result.tag = 'Payment';
  } else if (/\b(vip|retainer|enterprise|key client)\b/i.test(lower)) {
    result.tag = 'VIP Client';
  } else if (/\b(vendor|supplier|logistics|shipment)\b/i.test(lower)) {
    result.tag = 'Vendor';
  } else if (/\b(lead|prospect|demo|quote)\b/i.test(lower)) {
    result.tag = 'Lead';
  }

  // Recurrence detection
  if (/\bevery day|daily\b/i.test(lower)) result.recurrence = 'DAILY';
  else if (/\bevery week|weekly\b/i.test(lower)) result.recurrence = 'WEEKLY';
  else if (/\bevery month|monthly\b/i.test(lower)) result.recurrence = 'MONTHLY';

  // Date & Time parsing
  const target = new Date(baseDate.getTime());
  if (/\btomorrow\b/i.test(lower)) {
    target.setDate(target.getDate() + 1);
  }
  const timeMatch = lower.match(/\bat\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/);
  if (timeMatch) {
    let hour = parseInt(timeMatch[1], 10);
    const minute = timeMatch[2] ? parseInt(timeMatch[2], 10) : 0;
    const meridiem = timeMatch[3];
    if (meridiem === 'pm' && hour < 12) hour += 12;
    if (meridiem === 'am' && hour === 12) hour = 0;
    target.setHours(hour, minute, 0, 0);
    result.scheduledAt = target.toISOString();
  } else {
    const inMinutes = lower.match(/\bin\s+(\d+)\s*(?:min|minutes)\b/);
    if (inMinutes) {
      target.setMinutes(target.getMinutes() + parseInt(inMinutes[1], 10));
      result.scheduledAt = target.toISOString();
    }
  }

  // Note extraction after "about" / "regarding" / "for" / "to discuss"
  const noteMatch = raw.match(/(?:about|regarding|to discuss|note)\s+(.+)$/i);
  if (noteMatch?.[1]) {
    result.note = noteMatch[1]
      .replace(/\b(high priority|normal priority)\b/gi, '')
      .trim()
      .replace(/^[,\s]+|[,\s.]+$/g, '');
  } else {
    result.note = raw;
  }

  return result;
}

function formatIcsUtc(ms: number): string {
  return new Date(ms)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildCalendarIcs(
  reminder: Pick<
    CallReminder,
    'id' | 'contactName' | 'phoneNumber' | 'scheduledAt' | 'note' | 'tag'
  >,
  nowMs: number = Date.now()
): string {
  const parsed = Date.parse(reminder.scheduledAt);
  const startMs = Number.isNaN(parsed) ? nowMs : parsed;
  const endMs = startMs + 15 * 60 * 1000;
  const sanitized = reminder.phoneNumber.replace(/[^\d+]/g, '');
  const digits = reminder.phoneNumber.replace(/\D/g, '');
  const summary = `Call ${reminder.contactName} (${reminder.phoneNumber})`;
  const description = [
    `Tag: ${reminder.tag}`,
    `Notes: ${reminder.note}`,
    sanitized ? `Tap to Dial: tel:${sanitized}` : '',
    digits ? `WhatsApp: https://wa.me/${digits}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Cadence Dial//Call Reminder//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${reminder.id}@cadencedial.app`,
    `DTSTAMP:${formatIcsUtc(nowMs)}`,
    `DTSTART:${formatIcsUtc(startMs)}`,
    `DTEND:${formatIcsUtc(endMs)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    ...(sanitized ? [`URL;VALUE=URI:tel:${sanitized}`] : []),
    'BEGIN:VALARM',
    'TRIGGER:PT0S',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(`Call ${reminder.contactName}: ${reminder.note}`)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}
