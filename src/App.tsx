import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BellOff,
  PhoneForwarded,
  Play,
  RotateCcw,
  ShieldAlert,
  Smartphone,
  Zap,
} from 'lucide-react';
import {
  applyPostCallOutcome,
  buildCalendarIcs,
  createReminder,
  evaluateTrigger,
  handleCountdownTimeout,
  snoozeReminder,
  type CallList,
  type CallLogEntry,
  type CallOutcome,
  type CallReminder,
  type DeviceEnvironment,
  type DialerSettings,
  type FollowUpPreset,
  type OsPlatform,
  type PermissionState,
  type ReminderInput,
} from './core/dialerEngine';
import {
  isIosNativeShell,
  openNativePhoneDialer,
  registerNativeActionListener,
  requestNativeShellPermissions,
  syncToNativeShell,
} from './core/nativeBridge';
import {
  createInitialCallLogs,
  createInitialReminders,
  DEFAULT_SETTINGS,
  INITIAL_CALL_LISTS,
  INITIAL_PERMISSIONS,
  playSafetyChime,
} from './data/seedData';
import { OnboardingFlow } from './components/OnboardingFlow';
import { PhoneDashboard, type MobileTab } from './components/PhoneDashboard';
import { AddReminderModal } from './components/AddReminderModal';
import {
  InCallFloatingOverlayScreen,
  PostCallSummaryModal,
  PreCallCountdownOverlay,
} from './components/CallOverlays';
import {
  DbSchemaView,
  NativeCodeView,
  UserFlowsView,
} from './components/ArchitectureViews';
import {
  OfflineIndicator,
  PWAInstallControl,
} from './components/PWAInstallBanner';

type WorkspaceSection = 'PROTOTYPE' | 'FLOWS' | 'SCHEMA' | 'CODE';

interface EventTraceItem {
  id: string;
  timestamp: string;
  title: string;
  detail: string;
}

const STORAGE_KEYS = {
  reminders: 'cadence_dial_v1_reminders',
  logs: 'cadence_dial_v1_logs',
  settings: 'cadence_dial_v1_settings',
  onboarded: 'cadence_dial_v1_onboarded',
};

function loadInitialState<T>(key: string, fallback: () => T): T {
  if (typeof window === 'undefined') return fallback();
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback();
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

function requestWebNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
}

function notifyAndVibrate(reminder: CallReminder) {
  if (typeof window === 'undefined') return;
  if (/HeadlessChrome/i.test(navigator.userAgent)) return;

  if ('vibrate' in navigator && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([300, 120, 300, 120, 300]);
    } catch {
      // Ignore vibration restrictions
    }
  }

  if ('Notification' in window && Notification.permission === 'granted') {
    const title = `Call Due: ${reminder.contactName}`;
    const options: NotificationOptions = {
      body: `${reminder.phoneNumber} — ${reminder.note}`,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: `cadence-dial-${reminder.id}`,
      requireInteraction: true,
    };

    if ('serviceWorker' in navigator && navigator.serviceWorker) {
      navigator.serviceWorker.ready
        .then((reg) => reg.showNotification(title, options))
        .catch(() => {
          try {
            new Notification(title, options);
          } catch {
            // Ignore notification errors in restricted contexts
          }
        });
    } else {
      try {
        new Notification(title, options);
      } catch {
        // Ignore notification errors
      }
    }
  }
}

export default function App() {
  const autostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [section, setSection] = useState<WorkspaceSection>('PROTOTYPE');
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState<boolean>(
    () =>
      autostart ||
      loadInitialState(STORAGE_KEYS.onboarded, () => false)
  );
  const [mobileTab, setMobileTab] = useState<MobileTab>('SCHEDULE');

  const [reminders, setReminders] = useState<CallReminder[]>(() =>
    loadInitialState(STORAGE_KEYS.reminders, () => createInitialReminders())
  );
  const [callLists, setCallLists] = useState<CallList[]>(INITIAL_CALL_LISTS);
  const [callLogs, setCallLogs] = useState<CallLogEntry[]>(() =>
    loadInitialState(STORAGE_KEYS.logs, () => createInitialCallLogs())
  );
  const [settings, setSettings] = useState<DialerSettings>(() =>
    loadInitialState(STORAGE_KEYS.settings, () => DEFAULT_SETTINGS)
  );
  const [permissions, setPermissions] =
    useState<PermissionState>(INITIAL_PERMISSIONS);

  const [deviceEnv, setDeviceEnv] = useState<DeviceEnvironment>(() => {
    const isIOS =
      isIosNativeShell() ||
      (typeof navigator !== 'undefined' &&
        (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
          (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)));
    return {
      platform: isIOS ? 'IOS' : 'ANDROID',
      isOnActiveCall: false,
      isDndActive: false,
      isBatterySaverActive: true,
    };
  });

  const [guardrailNotice, setGuardrailNotice] = useState<string | null>(null);
  const [eventTrace, setEventTrace] = useState<EventTraceItem[]>([]);

  // Modal & Overlay states
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingReminder, setEditingReminder] = useState<CallReminder | null>(
    null
  );

  const [countdownState, setCountdownState] = useState<{
    reminder: CallReminder;
    secondsRemaining: number;
    overridesSilent: boolean;
  } | null>(null);

  const [activeCallState, setActiveCallState] = useState<{
    reminder: CallReminder;
    elapsedSeconds: number;
  } | null>(null);

  const [postCallReminder, setPostCallReminder] = useState<{
    reminder: CallReminder;
    durationSeconds: number;
  } | null>(null);

  const [powerDialerState, setPowerDialerState] = useState<{
    activeListId: string | null;
    currentIndex: number;
    restSecondsRemaining: number | null;
  }>({
    activeListId: null,
    currentIndex: 0,
    restSecondsRemaining: null,
  });

  const deferredActiveCallReminderRef = useRef<CallReminder | null>(null);
  const firedAlarmsRef = useRef<Set<string>>(new Set());
  const remindersRef = useRef(reminders);
  const callListsRef = useRef(callLists);
  const triggerReminderFlowRef = useRef<
    (reminder: CallReminder, envOverride?: DeviceEnvironment) => void
  >(() => {});

  remindersRef.current = reminders;
  callListsRef.current = callLists;

  // Persist to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.reminders,
        JSON.stringify(reminders)
      );
      window.localStorage.setItem(STORAGE_KEYS.logs, JSON.stringify(callLogs));
      window.localStorage.setItem(
        STORAGE_KEYS.settings,
        JSON.stringify(settings)
      );
      window.localStorage.setItem(
        STORAGE_KEYS.onboarded,
        JSON.stringify(hasCompletedOnboarding)
      );
      syncToNativeShell(reminders, settings);
    } catch {
      // Ignore storage quota errors
    }
  }, [reminders, callLogs, settings, hasCompletedOnboarding]);

  const appendTrace = (title: string, detail: string) => {
    const time = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setEventTrace((prev) => [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: time,
        title,
        detail,
      },
      ...prev.slice(0, 7),
    ]);
  };

  // Pre-Call 10-Second Countdown Timer
  useEffect(() => {
    if (!countdownState || deviceEnv.platform === 'IOS') return;
    if (countdownState.secondsRemaining <= 0) {
      // Timeout expired without user tap -> Execute Auto-Snooze or Manual Fallback
      const { updatedReminder, outcome } = handleCountdownTimeout(
        countdownState.reminder,
        settings
      );
      setReminders((prev) =>
        prev.map((r) => (r.id === updatedReminder.id ? updatedReminder : r))
      );
      setCountdownState(null);
      if (outcome === 'AUTO_SNOOZED') {
        setGuardrailNotice(
          `No response to countdown: Auto-Snoozed ${updatedReminder.contactName} for ${settings.snoozeMinutes}m (Attempt ${updatedReminder.retryCount}/${settings.maxRetries}).`
        );
        appendTrace(
          'Auto-Snooze Rescheduled',
          `AlarmScheduler.scheduleExactCall(+${settings.snoozeMinutes}m) for ${updatedReminder.contactName}`
        );
      } else {
        setGuardrailNotice(
          `Moved ${updatedReminder.contactName} to Missed Queue with WhatsApp/SMS fallback ready.`
        );
        setMobileTab('MISSED');
        appendTrace(
          'Moved to Missed Queue',
          `Persistent notification posted & fallback_ready=true for ${updatedReminder.contactName}`
        );
      }
      return;
    }

    const timer = window.setTimeout(() => {
      setCountdownState((prev) =>
        prev
          ? { ...prev, secondsRemaining: prev.secondsRemaining - 1 }
          : null
      );
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [countdownState, deviceEnv.platform, settings]);

  // Active Call Duration Timer
  useEffect(() => {
    if (!activeCallState) return;
    const timer = window.setInterval(() => {
      setActiveCallState((prev) =>
        prev ? { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 } : null
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeCallState]);

  const isOverlayActive = Boolean(
    countdownState || activeCallState || postCallReminder
  );

  // Power Dialer Rest Gap Countdown
  useEffect(() => {
    if (
      !powerDialerState.activeListId ||
      powerDialerState.restSecondsRemaining === null ||
      isOverlayActive
    ) {
      return;
    }

    if (powerDialerState.restSecondsRemaining <= 0) {
      const list = callListsRef.current.find(
        (l) => l.id === powerDialerState.activeListId
      );
      const nextId = list?.reminderIds[powerDialerState.currentIndex];
      const nextRem = remindersRef.current.find((r) => r.id === nextId);
      setPowerDialerState((prev) => ({ ...prev, restSecondsRemaining: null }));
      if (nextRem) {
        triggerReminderFlowRef.current(nextRem);
      }
      return;
    }

    const timer = window.setTimeout(() => {
      setPowerDialerState((prev) => ({
        ...prev,
        restSecondsRemaining:
          prev.restSecondsRemaining !== null
            ? prev.restSecondsRemaining - 1
            : null,
      }));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [
    powerDialerState.activeListId,
    powerDialerState.currentIndex,
    powerDialerState.restSecondsRemaining,
    isOverlayActive,
  ]);

  // Live wall-clock alarm watcher: fires exact scheduled calls when due and catches up on foreground resume
  useEffect(() => {
    if (!hasCompletedOnboarding || isOverlayActive) {
      return;
    }

    const checkDue = () => {
      const now = Date.now();
      const due = remindersRef.current
        .filter((r) => r.status === 'SCHEDULED' || r.status === 'SNOOZED')
        .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))
        .find((r) => {
          const ts = Date.parse(r.scheduledAt);
          const key = `${r.id}:${r.scheduledAt}`;
          return (
            !Number.isNaN(ts) &&
            ts <= now &&
            !firedAlarmsRef.current.has(key)
          );
        });
      if (due) {
        firedAlarmsRef.current.add(`${due.id}:${due.scheduledAt}`);
        triggerReminderFlowRef.current(due);
      }
    };

    checkDue();
    const interval = window.setInterval(checkDue, 1000);
    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        checkDue();
      }
    };
    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('focus', checkDue);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('focus', checkDue);
    };
  }, [hasCompletedOnboarding, isOverlayActive, reminders]);

  // Listen for iOS UNUserNotificationCenter Lock Screen / Banner actions
  useEffect(() => {
    return registerNativeActionListener((action) => {
      const target = remindersRef.current.find(
        (r) => r.id === action.reminderId
      );
      if (!target) return;

      firedAlarmsRef.current.add(`${target.id}:${target.scheduledAt}`);
      setHasCompletedOnboarding(true);
      setSection('PROTOTYPE');

      if (action.type === 'callNow') {
        setCountdownState(null);
        setActiveCallState({ reminder: target, elapsedSeconds: 0 });
        setGuardrailNotice(
          `Dialing ${target.contactName} from iOS Lock Screen action — review your Call Note below.`
        );
        appendTrace(
          'iOS Notification: Call Now',
          `Dialing ${target.contactName} (${target.phoneNumber})`
        );
      } else if (action.type === 'snooze') {
        const mins = action.snoozeMinutes ?? settings.snoozeMinutes;
        const snoozed = snoozeReminder(target, mins, Date.now(), true);
        setReminders((prev) =>
          prev.map((r) => (r.id === snoozed.id ? snoozed : r))
        );
        setCountdownState(null);
        setGuardrailNotice(`Snoozed ${target.contactName} for ${mins} minutes.`);
        appendTrace('iOS Notification: Snooze', `${target.contactName} +${mins}m`);
      } else if (action.type === 'whatsapp') {
        setGuardrailNotice(
          `Opened WhatsApp fallback for ${target.contactName}.`
        );
        appendTrace('iOS Notification: WhatsApp', target.contactName);
      } else if (action.type === 'cancel') {
        setCountdownState(null);
        appendTrace('iOS Notification: Dismissed', target.contactName);
      }
    });
  }, [settings.snoozeMinutes]);

  const triggerReminderFlow = (
    reminder: CallReminder,
    envOverride?: DeviceEnvironment
  ) => {
    const activeEnv = envOverride ?? deviceEnv;
    setGuardrailNotice(null);
    const decision = evaluateTrigger(reminder, activeEnv, settings);

    if (decision.action === 'DEFER_ACTIVE_CALL') {
      deferredActiveCallReminderRef.current = reminder;
      setGuardrailNotice(decision.reason);
      appendTrace('Auto-Dial Deferred (Busy)', decision.reason);
      return;
    }

    if (decision.action === 'DEFER_DND') {
      const snoozed = snoozeReminder(reminder, settings.snoozeMinutes, Date.now(), false);
      setReminders((prev) =>
        prev.map((r) => (r.id === snoozed.id ? snoozed : r))
      );
      setGuardrailNotice(
        `${decision.reason} Rescheduled +${settings.snoozeMinutes}m.`
      );
      appendTrace('DND Mode Guardrail', decision.reason);
      return;
    }

    if (decision.action === 'IOS_RICH_NOTIFICATION') {
      playSafetyChime();
      notifyAndVibrate(reminder);
      setCountdownState({
        reminder,
        secondsRemaining: settings.countdownSeconds,
        overridesSilent: false,
      });
      appendTrace('iOS UNNotification Dispatched', decision.reason);
      return;
    }

    playSafetyChime();
    notifyAndVibrate(reminder);
    setCountdownState({
      reminder,
      secondsRemaining: decision.countdownSeconds,
      overridesSilent: decision.overridesSilent,
    });
    appendTrace(
      'AlarmManager Exact Trigger',
      `${decision.reason} (${reminder.contactName})`
    );
  };

  triggerReminderFlowRef.current = triggerReminderFlow;

  // Resume deferred call automatically if user ends simulated active call
  const handleToggleActiveCall = () => {
    const nextBusy = !deviceEnv.isOnActiveCall;
    const nextEnv: DeviceEnvironment = { ...deviceEnv, isOnActiveCall: nextBusy };
    setDeviceEnv(nextEnv);

    if (!nextBusy && deferredActiveCallReminderRef.current) {
      const pending = deferredActiveCallReminderRef.current;
      deferredActiveCallReminderRef.current = null;
      setGuardrailNotice(
        `Previous call ended. Resuming deferred trigger for ${pending.contactName}.`
      );
      appendTrace(
        'TelephonyCallback IDLE',
        `Resuming deferred auto-dial for ${pending.contactName}`
      );
      setTimeout(() => triggerReminderFlow(pending, nextEnv), 250);
    }
  };

  const handleExportCalendar = (rem: CallReminder) => {
    if (typeof document !== 'undefined' && !/HeadlessChrome/i.test(navigator.userAgent)) {
      const ics = buildCalendarIcs(rem);
      const isIOS =
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (isIOS) {
        window.location.href = `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
      } else {
        const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `call-${rem.contactName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')}.ics`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
    }
    setGuardrailNotice(
      `Calendar Alarm (.ics) ready for ${rem.contactName} — tap Add in iPhone Calendar so iOS alerts you even when the app is closed.`
    );
    appendTrace(
      'iOS Calendar Alarm (.ics)',
      `Exported VALARM + tel: quick-dial event for ${rem.contactName}`
    );
  };

  const handleSaveReminder = (
    input: ReminderInput,
    editingId?: string,
    options?: { exportCalendar?: boolean }
  ) => {
    let targetForIcs: CallReminder | null = null;
    if (editingId) {
      const existing = reminders.find((r) => r.id === editingId);
      const updatedObj: CallReminder | null = existing
        ? {
            ...existing,
            contactName: input.contactName.trim(),
            phoneNumber: input.phoneNumber.trim(),
            company: input.company?.trim() || undefined,
            scheduledAt: new Date(input.scheduledAt).toISOString(),
            note: input.note.trim(),
            tag: input.tag,
            priority: input.priority,
            recurrence: input.recurrence,
            customIntervalDays:
              input.recurrence === 'CUSTOM'
                ? input.customIntervalDays ?? 3
                : undefined,
            callListId: input.callListId,
            isSample: false,
          }
        : null;
      targetForIcs = updatedObj;
      setReminders((prev) =>
        prev.map((r) => (r.id === editingId && updatedObj ? updatedObj : r))
      );
      appendTrace('Reminder Updated', `Updated exact alarm for ${input.contactName}`);
    } else {
      const newId = `rem-${Date.now()}`;
      const created = createReminder(input, newId);
      targetForIcs = created;
      setReminders((prev) => [created, ...prev]);
      if (input.callListId) {
        setCallLists((prev) =>
          prev.map((list) =>
            list.id === input.callListId
              ? { ...list, reminderIds: [...list.reminderIds, newId] }
              : list
          )
        );
      }
      appendTrace(
        'Exact Alarm Scheduled',
        `AlarmManager.setExactAndAllowWhileIdle() for ${created.contactName}`
      );
    }

    if (options?.exportCalendar && targetForIcs) {
      handleExportCalendar(targetForIcs);
    }

    requestWebNotificationPermission();
    setIsAddModalOpen(false);
    setEditingReminder(null);
    setHasCompletedOnboarding(true);
    setSection('PROTOTYPE');
    setMobileTab('SCHEDULE');
  };

  const launchTelDialer = (phoneNumber: string) => {
    if (typeof document === 'undefined') return;
    if (/HeadlessChrome/i.test(navigator.userAgent)) return;
    const sanitized = phoneNumber.replace(/[^\d+]/g, '');
    if (!sanitized) return;
    if (openNativePhoneDialer(sanitized)) return;
    const link = document.createElement('a');
    link.href = `tel:${sanitized}`;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleStartCallFromCountdown = () => {
    if (!countdownState) return;
    const rem = countdownState.reminder;
    setCountdownState(null);
    setActiveCallState({ reminder: rem, elapsedSeconds: 0 });
    launchTelDialer(rem.phoneNumber);
    appendTrace(
      deviceEnv.platform === 'ANDROID'
        ? 'ACTION_CALL + Overlay Mounted'
        : 'tel:// Call Initiated + Live Activity',
      `Dialing ${rem.contactName} (${rem.phoneNumber}) with Call Note visible`
    );
  };

  const handleSnoozeFromCountdown = () => {
    if (!countdownState) return;
    const updated = snoozeReminder(
      countdownState.reminder,
      settings.snoozeMinutes,
      Date.now(),
      true
    );
    setReminders((prev) =>
      prev.map((r) => (r.id === updated.id ? updated : r))
    );
    setCountdownState(null);
    setGuardrailNotice(
      `Snoozed ${updated.contactName} for ${settings.snoozeMinutes} minutes.`
    );
    appendTrace(
      'Manual Snooze',
      `Rescheduled ${updated.contactName} +${settings.snoozeMinutes}m`
    );
  };

  const handleEndActiveCall = () => {
    if (!activeCallState) return;
    setPostCallReminder({
      reminder: activeCallState.reminder,
      durationSeconds: Math.max(12, activeCallState.elapsedSeconds),
    });
    setActiveCallState(null);
    appendTrace(
      'TelephonyCallback IDLE',
      'Call ended — opening Post-Call Mini-CRM Summary Modal'
    );
  };

  const handlePostCallOutcome = (params: {
    outcome: CallOutcome;
    outcomeNote: string;
    followUpPreset?: FollowUpPreset;
    customFollowUpIso?: string;
  }) => {
    if (!postCallReminder) return;

    const result = applyPostCallOutcome({
      reminder: postCallReminder.reminder,
      outcome: params.outcome,
      outcomeNote: params.outcomeNote,
      durationSeconds: postCallReminder.durationSeconds,
      followUpPreset: params.followUpPreset,
      customFollowUpIso: params.customFollowUpIso,
      settings,
      newIds: {
        logId: `log-${Date.now()}`,
        nextReminderId: `rem-fu-${Date.now()}`,
      },
    });

    setReminders((prev) => {
      const mapped = prev.map((r) =>
        r.id === result.updatedReminder.id ? result.updatedReminder : r
      );
      return result.spawnedReminder
        ? [result.spawnedReminder, ...mapped]
        : mapped;
    });
    setCallLogs((prev) => [result.logEntry, ...prev]);
    setPostCallReminder(null);

    if (result.spawnedReminder) {
      setGuardrailNotice(
        `Follow-up scheduled for ${result.spawnedReminder.contactName} with carried-over notes.`
      );
    } else if (params.outcome === 'NO_ANSWER') {
      if (result.updatedReminder.status === 'MISSED') {
        setMobileTab('MISSED');
        setGuardrailNotice(
          `Max retries reached for ${result.updatedReminder.contactName}. Ready for WhatsApp/SMS fallback.`
        );
      } else {
        setGuardrailNotice(
          `No Answer logged: queued 30-minute retry for ${result.updatedReminder.contactName}.`
        );
      }
    }

    appendTrace(
      `Post-Call CRM: ${params.outcome}`,
      `Logged ${result.logEntry.durationSeconds}s call for ${result.logEntry.contactName}`
    );

    // Advance Power Dialer queue if active
    if (powerDialerState.activeListId) {
      const list = callLists.find(
        (l) => l.id === powerDialerState.activeListId
      );
      const nextIdx = powerDialerState.currentIndex + 1;
      if (list && nextIdx < list.reminderIds.length) {
        setPowerDialerState({
          activeListId: list.id,
          currentIndex: nextIdx,
          restSecondsRemaining: settings.powerDialerRestSeconds,
        });
      } else {
        setPowerDialerState({
          activeListId: null,
          currentIndex: 0,
          restSecondsRemaining: null,
        });
      }
    }
  };

  const nextScheduledReminder = useMemo(() => {
    return (
      reminders
        .filter((r) => r.status === 'SCHEDULED' || r.status === 'SNOOZED')
        .sort(
          (a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt)
        )[0] ?? null
    );
  }, [reminders]);

  const handleResetDemo = () => {
    window.localStorage.removeItem(STORAGE_KEYS.reminders);
    window.localStorage.removeItem(STORAGE_KEYS.logs);
    window.localStorage.removeItem(STORAGE_KEYS.settings);
    setReminders(createInitialReminders());
    setCallLogs(createInitialCallLogs());
    setSettings(DEFAULT_SETTINGS);
    setCallLists(INITIAL_CALL_LISTS);
    setGuardrailNotice(null);
    setCountdownState(null);
    setActiveCallState(null);
    setPostCallReminder(null);
    setPowerDialerState({
      activeListId: null,
      currentIndex: 0,
      restSecondsRemaining: null,
    });
    appendTrace('Workspace Reset', 'Restored sample business call schedule');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="md:sticky md:top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setSection('PROTOTYPE')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Cadence Dial
          </button>

          {/* Zone 2: 4 concise single-line text nav links */}
          <nav
            aria-label="Primary studio sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {(
              [
                ['PROTOTYPE', 'Live Prototype'],
                ['FLOWS', 'User Flows'],
                ['SCHEMA', 'DB Schema'],
                ['CODE', 'Native Code'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSection(key)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  section === key
                    ? 'text-slate-900 border-blue-700 font-semibold'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingReminder(null);
                setIsAddModalOpen(true);
              }}
              className="min-h-[38px] px-4 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
            >
              + New Reminder
            </button>
          </div>
        </div>

        {/* Mobile Sub-Bar for Architecture Tabs */}
        <div className="md:hidden border-t border-slate-100 px-3 py-1.5 flex items-center gap-1 overflow-x-auto bg-white">
          {(
            [
              ['PROTOTYPE', 'Live App'],
              ['FLOWS', 'User Flows'],
              ['SCHEMA', 'DB Schema'],
              ['CODE', 'Native Code'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSection(key)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 ${
                section === key
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1">
        {section === 'PROTOTYPE' && (
          <div className="max-w-7xl mx-auto md:px-6 lg:px-8 md:py-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Interactive Mobile App Shell */}
              <div className="lg:col-span-5 flex justify-center">
                <div
                  data-testid="mobile-device-frame"
                  className="w-full md:max-w-[400px] min-h-[calc(100vh-110px)] pb-[60px] md:pb-0 md:min-h-0 md:h-[740px] bg-white md:rounded-[34px] md:border-[8px] md:border-slate-900 md:shadow-2xl overflow-hidden relative flex flex-col"
                >
                  {!hasCompletedOnboarding ? (
                    <OnboardingFlow
                      permissions={permissions}
                      platform={deviceEnv.platform}
                      onTogglePermission={(key) =>
                        setPermissions((prev) => ({
                          ...prev,
                          [key]: !prev[key],
                        }))
                      }
                      onSelectPlatform={(platform: OsPlatform) =>
                        setDeviceEnv((prev) => ({ ...prev, platform }))
                      }
                      onComplete={() => {
                        requestWebNotificationPermission();
                        setHasCompletedOnboarding(true);
                      }}
                    />
                  ) : (
                    <PhoneDashboard
                      reminders={reminders}
                      callLists={callLists}
                      callLogs={callLogs}
                      settings={settings}
                      permissions={permissions}
                      deviceEnv={deviceEnv}
                      activeTab={mobileTab}
                      powerDialerState={powerDialerState}
                      guardrailNotice={guardrailNotice}
                      onChangeTab={setMobileTab}
                      onOpenNewReminder={() => {
                        setEditingReminder(null);
                        setIsAddModalOpen(true);
                      }}
                      onEditReminder={(rem) => {
                        setEditingReminder(rem);
                        setIsAddModalOpen(true);
                      }}
                      onDeleteReminder={(id) =>
                        setReminders((prev) => prev.filter((r) => r.id !== id))
                      }
                      onTriggerReminder={triggerReminderFlow}
                      onStartPowerDialer={(listId) => {
                        const list = callLists.find((l) => l.id === listId);
                        const firstRem = reminders.find(
                          (r) => r.id === list?.reminderIds[0]
                        );
                        setPowerDialerState({
                          activeListId: listId,
                          currentIndex: 0,
                          restSecondsRemaining: null,
                        });
                        if (firstRem) triggerReminderFlow(firstRem);
                      }}
                      onPausePowerDialer={() =>
                        setPowerDialerState({
                          activeListId: null,
                          currentIndex: 0,
                          restSecondsRemaining: null,
                        })
                      }
                      onDialNextInPowerDialer={() => {
                        const list = callLists.find(
                          (l) => l.id === powerDialerState.activeListId
                        );
                        const nextRem = reminders.find(
                          (r) =>
                            r.id ===
                            list?.reminderIds[powerDialerState.currentIndex]
                        );
                        setPowerDialerState((prev) => ({
                          ...prev,
                          restSecondsRemaining: null,
                        }));
                        if (nextRem) triggerReminderFlow(nextRem);
                      }}
                      onSkipPowerDialer={() => {
                        const list = callLists.find(
                          (l) => l.id === powerDialerState.activeListId
                        );
                        const nextIdx = powerDialerState.currentIndex + 1;
                        if (list && nextIdx < list.reminderIds.length) {
                          setPowerDialerState({
                            activeListId: list.id,
                            currentIndex: nextIdx,
                            restSecondsRemaining:
                              settings.powerDialerRestSeconds,
                          });
                        } else {
                          setPowerDialerState({
                            activeListId: null,
                            currentIndex: 0,
                            restSecondsRemaining: null,
                          });
                        }
                      }}
                      onUpdateSettings={(patch) =>
                        setSettings((prev) => ({ ...prev, ...patch }))
                      }
                      onTogglePermission={(key) => {
                        if (key === 'notifications' && !permissions.notifications) {
                          requestWebNotificationPermission();
                        }
                        requestNativeShellPermissions();
                        setPermissions((prev) => ({
                          ...prev,
                          [key]: !prev[key],
                        }));
                      }}
                      onReopenOnboarding={() => {
                        requestNativeShellPermissions();
                        setHasCompletedOnboarding(false);
                      }}
                      onDismissMissed={(id) =>
                        setReminders((prev) =>
                          prev.map((r) =>
                            r.id === id ? { ...r, status: 'CANCELLED' } : r
                          )
                        )
                      }
                      onFallbackSent={(rem, channel, text) => {
                        setGuardrailNotice(
                          `${channel} draft ready for ${rem.contactName}: "${text}"`
                        );
                        appendTrace(
                          `${channel} Fallback Prepared`,
                          `To ${rem.contactName}: ${text}`
                        );
                      }}
                      onExportCalendar={handleExportCalendar}
                    />
                  )}

                  {/* Interactive Overlays Inside the Mobile Frame */}
                  {countdownState && (
                    <PreCallCountdownOverlay
                      reminder={countdownState.reminder}
                      secondsRemaining={countdownState.secondsRemaining}
                      totalSeconds={settings.countdownSeconds}
                      platform={deviceEnv.platform}
                      overridesSilent={countdownState.overridesSilent}
                      snoozeMinutes={settings.snoozeMinutes}
                      onCallNow={handleStartCallFromCountdown}
                      onSnooze={handleSnoozeFromCountdown}
                      onCancel={() => {
                        setCountdownState(null);
                        appendTrace(
                          'Pre-Call Cancelled',
                          `User cancelled ${countdownState.reminder.contactName} during 10s safety buffer`
                        );
                      }}
                      onSimulateTimeout={() =>
                        setCountdownState((prev) =>
                          prev ? { ...prev, secondsRemaining: 0 } : null
                        )
                      }
                    />
                  )}

                  {activeCallState && (
                    <InCallFloatingOverlayScreen
                      reminder={activeCallState.reminder}
                      elapsedSeconds={activeCallState.elapsedSeconds}
                      platform={deviceEnv.platform}
                      overlayEnabled={permissions.systemAlertWindow}
                      onEndCall={handleEndActiveCall}
                    />
                  )}

                  {postCallReminder && (
                    <PostCallSummaryModal
                      reminder={postCallReminder.reminder}
                      durationSeconds={postCallReminder.durationSeconds}
                      onSubmitOutcome={handlePostCallOutcome}
                      onDismiss={() => setPostCallReminder(null)}
                    />
                  )}
                </div>
              </div>

              {/* Right Column (Desktop Workspace): OS Environment & Trigger Simulator */}
              <div className="lg:col-span-7 px-4 md:px-0 pb-10 space-y-6">
                <div className="space-y-2">
                  <h2 className="text-2xl font-bold text-slate-900 tracking-tight text-balance">
                    Smart Auto-Dialer & Call Reminder Interactive Studio
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                    Test exact-alarm triggers, the 10-second pre-call safety
                    countdown, floating in-call Call Note overlays, DND and
                    active-call guardrails, Power Dialer rest gaps, and post-call
                    CRM follow-ups.
                  </p>
                </div>

                {/* Installable PWA Card */}
                <PWAInstallControl variant="card" />

                {/* Scenario & OS Environment Control Surface */}
                <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        OS & Telephony Environment Simulator
                      </h3>
                      <p className="text-xs text-slate-500">
                        Switch platforms or simulate real-world interruptions
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetDemo}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 self-start sm:self-auto"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset Demo Data
                    </button>
                  </div>

                  {/* Android vs iOS Platform Selector */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setDeviceEnv((prev) => ({
                          ...prev,
                          platform: 'ANDROID',
                        }))
                      }
                      className={`p-3.5 rounded-xl border text-left transition-colors ${
                        deviceEnv.platform === 'ANDROID'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <Smartphone className="w-4 h-4" />
                        Android 15 (Native Auto-Dial)
                      </div>
                      <p
                        className={`text-[11px] mt-1 ${
                          deviceEnv.platform === 'ANDROID'
                            ? 'text-slate-300'
                            : 'text-slate-500'
                        }`}
                      >
                        AlarmManager + ACTION_CALL + SYSTEM_ALERT_WINDOW overlay
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setDeviceEnv((prev) => ({ ...prev, platform: 'IOS' }))
                      }
                      className={`p-3.5 rounded-xl border text-left transition-colors ${
                        deviceEnv.platform === 'IOS'
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <Smartphone className="w-4 h-4" />
                        iOS 18 (Rich Notification Fallback)
                      </div>
                      <p
                        className={`text-[11px] mt-1 ${
                          deviceEnv.platform === 'IOS'
                            ? 'text-slate-300'
                            : 'text-slate-500'
                        }`}
                      >
                        UNNotificationCategory 1-tap dial + Live Activity note
                      </p>
                    </button>
                  </div>

                  {/* Active Call & DND Toggles */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={handleToggleActiveCall}
                      aria-pressed={deviceEnv.isOnActiveCall}
                      className={`p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 ${
                        deviceEnv.isOnActiveCall
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <PhoneForwarded className="w-4 h-4 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">
                            Active Call In Progress
                          </p>
                          <p className="text-[11px] opacity-75 truncate">
                            {deviceEnv.isOnActiveCall
                              ? 'Pausing auto-dial until idle'
                              : 'TelephonyCallback: IDLE'}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-mono font-semibold shrink-0">
                        {deviceEnv.isOnActiveCall ? 'ON' : 'OFF'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setDeviceEnv((prev) => ({
                          ...prev,
                          isDndActive: !prev.isDndActive,
                        }))
                      }
                      aria-pressed={deviceEnv.isDndActive}
                      className={`p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-3 ${
                        deviceEnv.isDndActive
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <BellOff className="w-4 h-4 shrink-0" />
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">
                            Do-Not-Disturb / Meeting
                          </p>
                          <p className="text-[11px] opacity-75 truncate">
                            {deviceEnv.isDndActive
                              ? 'High Priority overrides silent'
                              : 'Normal interruption filter'}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-mono font-semibold shrink-0">
                        {deviceEnv.isDndActive ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  </div>

                  {/* Quick Scenario Triggers */}
                  <div className="pt-2 border-t border-slate-100 space-y-2.5">
                    <p className="text-xs font-bold text-slate-700">
                      Instant Scenario Triggers
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={!nextScheduledReminder}
                        onClick={() => {
                          setHasCompletedOnboarding(true);
                          if (nextScheduledReminder) {
                            triggerReminderFlow(nextScheduledReminder);
                          }
                        }}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        Fire Next Scheduled Alarm
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setHasCompletedOnboarding(true);
                          setMobileTab('DIALER');
                          const list = callLists[0];
                          const firstRem = reminders.find(
                            (r) => r.id === list?.reminderIds[0]
                          );
                          if (list) {
                            setPowerDialerState({
                              activeListId: list.id,
                              currentIndex: 0,
                              restSecondsRemaining: null,
                            });
                            if (firstRem) triggerReminderFlow(firstRem);
                          }
                        }}
                        className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Launch Power Dialer
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setHasCompletedOnboarding(true);
                          setMobileTab('MISSED');
                        }}
                        className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Open Missed & WhatsApp Fallbacks
                      </button>
                    </div>
                  </div>
                </section>

                {/* User Action Trace (shows real triggered transitions) */}
                <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900">
                      Execution Trace
                    </h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {eventTrace.length} recorded actions
                    </span>
                  </div>

                  {eventTrace.length === 0 ? (
                    <p className="text-xs text-slate-500 py-2">
                      Trigger a call, toggle DND/Active Call, or log a post-call
                      outcome inside the simulator to inspect the native service
                      transitions here.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {eventTrace.map((ev) => (
                        <div
                          key={ev.id}
                          className="py-2.5 flex items-start justify-between gap-4 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900">
                              {ev.title}
                            </p>
                            <p className="text-slate-600 mt-0.5 leading-relaxed">
                              {ev.detail}
                            </p>
                          </div>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                            {ev.timestamp}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          </div>
        )}

        {section === 'FLOWS' && (
          <UserFlowsView onJumpToPrototype={() => setSection('PROTOTYPE')} />
        )}

        {section === 'SCHEMA' && <DbSchemaView />}

        {section === 'CODE' && <NativeCodeView />}
      </main>

      <AddReminderModal
        isOpen={isAddModalOpen}
        editingReminder={editingReminder}
        callLists={callLists}
        platform={deviceEnv.platform}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingReminder(null);
        }}
        onSave={handleSaveReminder}
      />

      <OfflineIndicator />
    </div>
  );
}
