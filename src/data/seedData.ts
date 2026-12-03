import type {
  CallList,
  CallLogEntry,
  CallReminder,
  DialerSettings,
  PermissionState,
} from '../core/dialerEngine';

export interface PhonebookContact {
  id: string;
  name: string;
  phoneNumber: string;
  company: string;
  role: string;
}

export const PHONEBOOK_CONTACTS: PhonebookContact[] = [
  {
    id: 'c-1',
    name: 'Elena Rostova',
    phoneNumber: '+1 (415) 891-4402',
    company: 'Northstar Logistics',
    role: 'VP of Procurement',
  },
  {
    id: 'c-2',
    name: 'David Park',
    phoneNumber: '+1 (650) 342-9810',
    company: 'Apex Freight Co.',
    role: 'Account Director',
  },
  {
    id: 'c-3',
    name: 'Priya Nair',
    phoneNumber: '+1 (212) 774-1903',
    company: 'Meridian Capital',
    role: 'Managing Partner',
  },
  {
    id: 'c-4',
    name: 'Marcus Vance',
    phoneNumber: '+1 (312) 604-8821',
    company: 'Vance Manufacturing',
    role: 'Operations Lead',
  },
  {
    id: 'c-5',
    name: 'Hannah Brooks',
    phoneNumber: '+1 (512) 908-3317',
    company: 'Solstice Retail',
    role: 'Head of Buying',
  },
  {
    id: 'c-6',
    name: 'Omar Al-Mansoor',
    phoneNumber: '+1 (206) 449-7120',
    company: 'Cascade Cloud',
    role: 'Finance Controller',
  },
];

export const DEFAULT_SETTINGS: DialerSettings = {
  fallbackMode: 'AUTO_SNOOZE',
  snoozeMinutes: 5,
  maxRetries: 3,
  countdownSeconds: 10,
  powerDialerRestSeconds: 15,
  fallbackTemplate:
    'Hi [Name], tried reaching you regarding [Note]. Let me know a good time to talk.',
  highPriorityOverridesSilent: true,
};

export const INITIAL_PERMISSIONS: PermissionState = {
  callPhone: true,
  readContacts: true,
  systemAlertWindow: true,
  readPhoneState: true,
  notifications: true,
};

export function createInitialReminders(nowMs: number = Date.now()): CallReminder[] {
  const isoOffset = (minutes: number) =>
    new Date(nowMs + minutes * 60 * 1000).toISOString();

  return [
    {
      id: 'rem-101',
      contactName: 'Elena Rostova',
      phoneNumber: '+1 (415) 891-4402',
      company: 'Northstar Logistics',
      scheduledAt: isoOffset(12),
      note: 'Discuss Q4 pricing tier and confirm settlement for invoice #402 ($18,400).',
      tag: 'Payment',
      priority: 'HIGH',
      recurrence: 'NONE',
      status: 'SCHEDULED',
      retryCount: 0,
      callListId: 'list-billing',
      createdAt: isoOffset(-180),
      isSample: true,
    },
    {
      id: 'rem-102',
      contactName: 'Priya Nair',
      phoneNumber: '+1 (212) 774-1903',
      company: 'Meridian Capital',
      scheduledAt: isoOffset(45),
      note: 'Weekly executive retainer sync — review Q1 expansion scope and legal redlines.',
      tag: 'VIP Client',
      priority: 'HIGH',
      recurrence: 'WEEKLY',
      status: 'SCHEDULED',
      retryCount: 0,
      callListId: 'list-billing',
      createdAt: isoOffset(-320),
      isSample: true,
    },
    {
      id: 'rem-103',
      contactName: 'Marcus Vance',
      phoneNumber: '+1 (312) 604-8821',
      company: 'Vance Manufacturing',
      scheduledAt: isoOffset(90),
      note: 'Qualify inbound enterprise trial request; confirm 45-seat rollout timeline.',
      tag: 'Lead',
      priority: 'NORMAL',
      recurrence: 'NONE',
      status: 'SCHEDULED',
      retryCount: 0,
      callListId: 'list-morning',
      createdAt: isoOffset(-240),
      isSample: true,
    },
    {
      id: 'rem-104',
      contactName: 'Hannah Brooks',
      phoneNumber: '+1 (512) 908-3317',
      company: 'Solstice Retail',
      scheduledAt: isoOffset(140),
      note: 'Follow up on wholesale onboarding deck sent Tuesday morning.',
      tag: 'Lead',
      priority: 'NORMAL',
      recurrence: 'NONE',
      status: 'SCHEDULED',
      retryCount: 0,
      callListId: 'list-morning',
      createdAt: isoOffset(-150),
      isSample: true,
    },
    {
      id: 'rem-105',
      contactName: 'David Park',
      phoneNumber: '+1 (650) 342-9810',
      company: 'Apex Freight Co.',
      scheduledAt: isoOffset(5),
      note: 'Verify port customs clearance for container #88B and carrier ETA.',
      tag: 'Vendor',
      priority: 'NORMAL',
      recurrence: 'DAILY',
      status: 'SNOOZED',
      retryCount: 1,
      callListId: 'list-morning',
      createdAt: isoOffset(-400),
      isSample: true,
    },
    {
      id: 'rem-106',
      contactName: 'Omar Al-Mansoor',
      phoneNumber: '+1 (206) 449-7120',
      company: 'Cascade Cloud',
      scheduledAt: isoOffset(-25),
      note: 'Annual contract renewal terms & net-30 PO number request.',
      tag: 'Payment',
      priority: 'HIGH',
      recurrence: 'NONE',
      status: 'MISSED',
      retryCount: 3,
      createdAt: isoOffset(-600),
      isSample: true,
    },
  ];
}

export const INITIAL_CALL_LISTS: CallList[] = [
  {
    id: 'list-morning',
    name: 'Morning Leads & Ops',
    description: 'Outbound lead qualification and daily logistics check-ins',
    reminderIds: ['rem-103', 'rem-104', 'rem-105'],
  },
  {
    id: 'list-billing',
    name: 'Q4 Renewals & Billing',
    description: 'High-priority VIP accounts and open invoice follow-ups',
    reminderIds: ['rem-101', 'rem-102'],
  },
];

export function createInitialCallLogs(nowMs: number = Date.now()): CallLogEntry[] {
  const isoOffset = (minutes: number) =>
    new Date(nowMs + minutes * 60 * 1000).toISOString();

  return [
    {
      id: 'log-901',
      reminderId: 'rem-900',
      contactName: 'Claire Bennett',
      phoneNumber: '+1 (415) 209-6612',
      note: 'Confirm Q4 co-marketing budget approval',
      outcome: 'COMPLETED',
      outcomeNote: 'Approved $12k split; PO arriving Friday.',
      dialedAt: isoOffset(-95),
      durationSeconds: 248,
      attemptNumber: 1,
    },
    {
      id: 'log-902',
      reminderId: 'rem-106',
      contactName: 'Omar Al-Mansoor',
      phoneNumber: '+1 (206) 449-7120',
      note: 'Annual contract renewal terms & net-30 PO number request.',
      outcome: 'NO_ANSWER',
      outcomeNote: 'Auto-snooze retries exhausted (3/3). Fallback WhatsApp ready.',
      dialedAt: isoOffset(-25),
      durationSeconds: 0,
      attemptNumber: 3,
    },
  ];
}

export function playSafetyChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14); // A5
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Ignore audio context restrictions in headless browsers
  }
}
