import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPostCallOutcome,
  buildCalendarIcs,
  buildFallbackMessage,
  createReminder,
  evaluateTrigger,
  handleCountdownTimeout,
  parseVoiceDictation,
  validateReminderInput,
  type DialerSettings,
} from './dialerEngine';
import { serializeNativeSyncPayload } from './nativeBridge';

const defaultSettings: DialerSettings = {
  fallbackMode: 'AUTO_SNOOZE',
  snoozeMinutes: 5,
  maxRetries: 3,
  countdownSeconds: 10,
  powerDialerRestSeconds: 15,
  fallbackTemplate:
    'Hi [Name], tried reaching you regarding [Note]. Let me know a good time to talk.',
  highPriorityOverridesSilent: true,
};

test('validateReminderInput rejects missing phone digits and empty note', () => {
  const res = validateReminderInput({
    contactName: 'Elena Rostova',
    phoneNumber: '123',
    scheduledAt: '2026-12-03T10:00:00.000Z',
    note: '',
    tag: 'VIP Client',
    priority: 'HIGH',
    recurrence: 'NONE',
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.phoneNumber);
  assert.ok(res.errors.note);
});

test('evaluateTrigger pauses during active call and allows high priority DND bypass', () => {
  const vipReminder = createReminder(
    {
      contactName: 'Elena Rostova',
      phoneNumber: '+14155550192',
      scheduledAt: '2026-12-03T10:00:00.000Z',
      note: 'Discuss Q4 pricing and invoice #402',
      tag: 'VIP Client',
      priority: 'HIGH',
      recurrence: 'NONE',
    },
    'rem-1'
  );

  const activeCallDecision = evaluateTrigger(
    vipReminder,
    {
      platform: 'ANDROID',
      isOnActiveCall: true,
      isDndActive: false,
      isBatterySaverActive: false,
    },
    defaultSettings
  );
  assert.equal(activeCallDecision.action, 'DEFER_ACTIVE_CALL');

  const dndVipDecision = evaluateTrigger(
    vipReminder,
    {
      platform: 'ANDROID',
      isOnActiveCall: false,
      isDndActive: true,
      isBatterySaverActive: true,
    },
    defaultSettings
  );
  assert.equal(dndVipDecision.action, 'START_COUNTDOWN');
  if (dndVipDecision.action === 'START_COUNTDOWN') {
    assert.equal(dndVipDecision.overridesSilent, true);
  }

  const normalReminder = { ...vipReminder, priority: 'NORMAL' as const };
  const dndNormalDecision = evaluateTrigger(
    normalReminder,
    {
      platform: 'ANDROID',
      isOnActiveCall: false,
      isDndActive: true,
      isBatterySaverActive: false,
    },
    defaultSettings
  );
  assert.equal(dndNormalDecision.action, 'DEFER_DND');

  const iosDecision = evaluateTrigger(
    vipReminder,
    {
      platform: 'IOS',
      isOnActiveCall: false,
      isDndActive: false,
      isBatterySaverActive: false,
    },
    defaultSettings
  );
  assert.equal(iosDecision.action, 'IOS_RICH_NOTIFICATION');
});

test('handleCountdownTimeout auto-snoozes up to maxRetries then moves to MISSED', () => {
  const base = createReminder(
    {
      contactName: 'David Park',
      phoneNumber: '+14155550144',
      scheduledAt: '2026-12-03T10:00:00.000Z',
      note: 'Confirm vendor freight schedule',
      tag: 'Vendor',
      priority: 'NORMAL',
      recurrence: 'NONE',
    },
    'rem-2'
  );

  const nowMs = Date.parse('2026-12-03T10:00:00.000Z');
  const firstMiss = handleCountdownTimeout(base, defaultSettings, nowMs);
  assert.equal(firstMiss.outcome, 'AUTO_SNOOZED');
  assert.equal(firstMiss.updatedReminder.retryCount, 1);
  assert.equal(firstMiss.updatedReminder.status, 'SNOOZED');
  assert.equal(
    firstMiss.updatedReminder.scheduledAt,
    '2026-12-03T10:05:00.000Z'
  );

  const exhausted = handleCountdownTimeout(
    { ...base, retryCount: 3 },
    defaultSettings,
    nowMs
  );
  assert.equal(exhausted.outcome, 'MOVED_TO_MISSED_EXHAUSTED');
  assert.equal(exhausted.updatedReminder.status, 'MISSED');

  const manualMiss = handleCountdownTimeout(
    base,
    { ...defaultSettings, fallbackMode: 'MANUAL' },
    nowMs
  );
  assert.equal(manualMiss.outcome, 'MOVED_TO_MISSED_MANUAL');
  assert.equal(manualMiss.updatedReminder.status, 'MISSED');
});

test('applyPostCallOutcome handles FOLLOW_UP, RECURRING COMPLETED, and NO_ANSWER +30m retry', () => {
  const recurring = createReminder(
    {
      contactName: 'Priya Nair',
      phoneNumber: '+14155550177',
      scheduledAt: '2026-12-03T09:00:00.000Z',
      note: 'Weekly retainer check-in',
      tag: 'VIP Client',
      priority: 'HIGH',
      recurrence: 'WEEKLY',
    },
    'rem-3'
  );

  const completedRes = applyPostCallOutcome({
    reminder: recurring,
    outcome: 'COMPLETED',
    outcomeNote: 'Client approved phase 2',
    durationSeconds: 312,
    settings: defaultSettings,
    nowMs: Date.parse('2026-12-03T09:05:00.000Z'),
    newIds: { logId: 'log-1', nextReminderId: 'rem-3-next' },
  });
  assert.equal(completedRes.updatedReminder.status, 'COMPLETED');
  assert.ok(completedRes.spawnedReminder);
  assert.equal(
    completedRes.spawnedReminder?.scheduledAt,
    '2026-12-10T09:00:00.000Z'
  );

  const followUpRes = applyPostCallOutcome({
    reminder: recurring,
    outcome: 'FOLLOW_UP',
    outcomeNote: 'Send revised quote first',
    durationSeconds: 180,
    followUpPreset: 'TOMORROW',
    settings: defaultSettings,
    nowMs: Date.parse('2026-12-03T09:05:00.000Z'),
    newIds: { logId: 'log-2', nextReminderId: 'rem-follow' },
  });
  assert.ok(followUpRes.spawnedReminder);
  assert.match(
    followUpRes.spawnedReminder!.note,
    /Weekly retainer check-in — Follow-up: Send revised quote first/
  );

  const noAnswerRes = applyPostCallOutcome({
    reminder: { ...recurring, retryCount: 0 },
    outcome: 'NO_ANSWER',
    outcomeNote: 'Went to voicemail',
    durationSeconds: 22,
    settings: defaultSettings,
    nowMs: Date.parse('2026-12-03T09:05:00.000Z'),
    newIds: { logId: 'log-3', nextReminderId: 'unused' },
  });
  assert.equal(noAnswerRes.updatedReminder.status, 'SNOOZED');
  assert.equal(
    noAnswerRes.updatedReminder.scheduledAt,
    '2026-12-03T09:35:00.000Z'
  );
});

test('buildFallbackMessage interpolates first name and note', () => {
  const msg = buildFallbackMessage(defaultSettings.fallbackTemplate, {
    contactName: 'Marcus Vance',
    note: 'Invoice #402 balance',
  });
  assert.equal(
    msg,
    'Hi Marcus, tried reaching you regarding Invoice #402 balance. Let me know a good time to talk.'
  );
});

test('parseVoiceDictation extracts contact, time, priority, tag, and note', () => {
  const parsed = parseVoiceDictation(
    'Call Elena Rostova tomorrow at 2:30 PM about Q4 pricing and invoice 402 high priority',
    [
      {
        name: 'Elena Rostova',
        phoneNumber: '+1 (415) 891-4402',
        company: 'Northstar Logistics',
      },
    ],
    new Date('2026-12-02T10:00:00.000Z')
  );
  assert.equal(parsed.contactName, 'Elena Rostova');
  assert.equal(parsed.phoneNumber, '+1 (415) 891-4402');
  assert.equal(parsed.priority, 'HIGH');
  assert.equal(parsed.tag, 'Payment');
  assert.match(parsed.note ?? '', /Q4 pricing and invoice 402/i);
});

test('buildCalendarIcs generates RFC 5545 event with VALARM and tel URI', () => {
  const ics = buildCalendarIcs(
    {
      id: 'rem-ios-1',
      contactName: 'Elena Rostova',
      phoneNumber: '+1 (415) 891-4402',
      scheduledAt: '2026-12-03T14:30:00.000Z',
      note: 'Discuss Q4 pricing, invoice #402',
      tag: 'Payment',
    },
    Date.parse('2026-12-03T10:00:00.000Z')
  );
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART:20261203T143000Z/);
  assert.match(ics, /URL;VALUE=URI:tel:\+14158914402/);
  assert.match(ics, /BEGIN:VALARM/);
  assert.match(ics, /TRIGGER:PT0S/);
  assert.match(ics, /SUMMARY:Call Elena Rostova/);
});

test('serializeNativeSyncPayload excludes sample reminders and keeps user reminders + settings', () => {
  const sample = {
    ...createReminder(
      {
        contactName: 'Sample Contact',
        phoneNumber: '+14155550100',
        scheduledAt: '2026-12-03T11:00:00.000Z',
        note: 'Sample call',
        tag: 'Lead',
        priority: 'NORMAL',
        recurrence: 'NONE',
      },
      'sample-1'
    ),
    isSample: true,
  };
  const real = createReminder(
    {
      contactName: 'Vineet Client',
      phoneNumber: '+919876543210',
      scheduledAt: '2026-12-03T12:00:00.000Z',
      note: 'Real follow-up',
      tag: 'VIP Client',
      priority: 'HIGH',
      recurrence: 'NONE',
    },
    'real-1'
  );

  const parsed = JSON.parse(
    serializeNativeSyncPayload([sample, real], defaultSettings)
  );
  assert.equal(parsed.reminders.length, 1);
  assert.equal(parsed.reminders[0].id, 'real-1');
  assert.equal(parsed.settings.snoozeMinutes, defaultSettings.snoozeMinutes);
});
