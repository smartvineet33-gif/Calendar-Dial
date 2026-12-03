import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Edit3,
  History,
  ListChecks,
  MessageCircle,
  MessageSquare,
  Pause,
  PhoneCall,
  Play,
  Plus,
  Search,
  Settings as SettingsIcon,
  ShieldAlert,
  SkipForward,
  Trash2,
} from 'lucide-react';
import { PWAInstallControl } from './PWAInstallBanner';
import {
  buildFallbackMessage,
  type CallList,
  type CallLogEntry,
  type CallReminder,
  type DeviceEnvironment,
  type DialerSettings,
  type PermissionState,
  type ReminderTag,
} from '../core/dialerEngine';

export type MobileTab = 'SCHEDULE' | 'DIALER' | 'MISSED' | 'LOGS' | 'SETTINGS';

interface PhoneDashboardProps {
  reminders: CallReminder[];
  callLists: CallList[];
  callLogs: CallLogEntry[];
  settings: DialerSettings;
  permissions: PermissionState;
  deviceEnv: DeviceEnvironment;
  activeTab: MobileTab;
  powerDialerState: {
    activeListId: string | null;
    currentIndex: number;
    restSecondsRemaining: number | null;
  };
  guardrailNotice: string | null;
  onChangeTab: (tab: MobileTab) => void;
  onOpenNewReminder: () => void;
  onEditReminder: (reminder: CallReminder) => void;
  onDeleteReminder: (id: string) => void;
  onTriggerReminder: (reminder: CallReminder) => void;
  onStartPowerDialer: (listId: string) => void;
  onPausePowerDialer: () => void;
  onDialNextInPowerDialer: () => void;
  onSkipPowerDialer: () => void;
  onUpdateSettings: (patch: Partial<DialerSettings>) => void;
  onTogglePermission: (key: keyof PermissionState) => void;
  onReopenOnboarding: () => void;
  onDismissMissed: (id: string) => void;
  onFallbackSent: (reminder: CallReminder, channel: 'WhatsApp' | 'SMS', text: string) => void;
  onExportCalendar: (reminder: CallReminder) => void;
}

const TAG_TEXT_COLOR: Record<ReminderTag, string> = {
  'VIP Client': 'text-amber-800',
  Payment: 'text-emerald-800',
  Lead: 'text-blue-800',
  Vendor: 'text-slate-700',
};

function formatScheduleTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export const PhoneDashboard: React.FC<PhoneDashboardProps> = ({
  reminders,
  callLists,
  callLogs,
  settings,
  permissions,
  deviceEnv,
  activeTab,
  powerDialerState,
  guardrailNotice,
  onChangeTab,
  onOpenNewReminder,
  onEditReminder,
  onDeleteReminder,
  onTriggerReminder,
  onStartPowerDialer,
  onPausePowerDialer,
  onDialNextInPowerDialer,
  onSkipPowerDialer,
  onUpdateSettings,
  onTogglePermission,
  onReopenOnboarding,
  onDismissMissed,
  onFallbackSent,
  onExportCalendar,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<ReminderTag | 'ALL'>('ALL');

  const upcomingReminders = useMemo(() => {
    return reminders
      .filter((r) => r.status === 'SCHEDULED' || r.status === 'SNOOZED')
      .filter((r) => (tagFilter === 'ALL' ? true : r.tag === tagFilter))
      .filter((r) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          r.contactName.toLowerCase().includes(q) ||
          r.note.toLowerCase().includes(q) ||
          r.phoneNumber.includes(q)
        );
      })
      .sort(
        (a, b) =>
          Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt)
      );
  }, [reminders, tagFilter, searchQuery]);

  const missedReminders = useMemo(
    () => reminders.filter((r) => r.status === 'MISSED'),
    [reminders]
  );

  const activePowerList = useMemo(
    () => callLists.find((l) => l.id === powerDialerState.activeListId) ?? null,
    [callLists, powerDialerState.activeListId]
  );

  const activePowerQueue = useMemo(() => {
    if (!activePowerList) return [];
    return activePowerList.reminderIds
      .map((id) => reminders.find((r) => r.id === id))
      .filter((r): r is CallReminder => Boolean(r));
  }, [activePowerList, reminders]);

  const nextPowerItem = activePowerQueue[powerDialerState.currentIndex] ?? null;

  const handleTriggerFallback = (
    reminder: CallReminder,
    channel: 'WhatsApp' | 'SMS'
  ) => {
    const body = buildFallbackMessage(settings.fallbackTemplate, reminder);
    navigator.clipboard?.writeText(body).catch(() => {});
    onFallbackSent(reminder, channel, body);

    if (typeof document !== 'undefined' && !/HeadlessChrome/i.test(navigator.userAgent)) {
      const digits = reminder.phoneNumber.replace(/\D/g, '');
      const tel = reminder.phoneNumber.replace(/[^\d+]/g, '');
      const href =
        channel === 'WhatsApp'
          ? `https://wa.me/${digits}?text=${encodeURIComponent(body)}`
          : `sms:${tel}?body=${encodeURIComponent(body)}`;
      const anchor = document.createElement('a');
      anchor.href = href;
      if (channel === 'WhatsApp') {
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
      }
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 text-slate-900 relative">
      {/* Compact App Header (52px) */}
      <div className="h-[52px] shrink-0 px-4 bg-white border-b border-slate-200 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-sm font-bold text-slate-900 truncate">
            {activeTab === 'SCHEDULE' && 'Scheduled Calls'}
            {activeTab === 'DIALER' && 'Power Dialer'}
            {activeTab === 'MISSED' && 'Missed & Fallbacks'}
            {activeTab === 'LOGS' && 'Post-Call CRM Log'}
            {activeTab === 'SETTINGS' && 'Dialer Settings'}
          </h1>
          <p className="text-[11px] text-slate-500 truncate tabular-nums">
            {deviceEnv.platform === 'ANDROID'
              ? 'Android Exact Alarm'
              : 'iOS Rich Notification'}{' '}
            · {upcomingReminders.length} queued
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNewReminder}
          aria-label="Add call reminder"
          className="hidden md:flex min-h-[36px] px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold items-center gap-1 whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          New
        </button>
      </div>

      {/* OS Guardrail Banner (Active Call / DND) */}
      {(deviceEnv.isOnActiveCall || deviceEnv.isDndActive || guardrailNotice) && (
        <div
          role="status"
          className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-950 flex items-start gap-2 shrink-0"
        >
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="min-w-0">
            {guardrailNotice ? (
              <p className="font-medium">{guardrailNotice}</p>
            ) : deviceEnv.isOnActiveCall ? (
              <p className="font-medium">
                Active call in progress: auto-dialing paused until current call ends.
              </p>
            ) : (
              <p className="font-medium">
                DND / Meeting mode active: Normal calls paused; High Priority overrides alert.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Scrollable Main Content */}
      <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3 pb-6">
        {activeTab === 'SCHEDULE' && (
          <>
            {/* Search & Segmented Tag Filter */}
            <div className="space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                <input
                  type="search"
                  aria-label="Search scheduled reminders"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search contact, note, or number..."
                  className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
                {(['ALL', 'VIP Client', 'Payment', 'Lead', 'Vendor'] as const).map(
                  (t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTagFilter(t)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        tagFilter === t
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {t === 'ALL' ? 'All' : t}
                    </button>
                  )
                )}
              </div>
            </div>

            {upcomingReminders.length === 0 ? (
              <div className="p-6 rounded-2xl bg-white border border-slate-200 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-900">
                  No scheduled calls match this filter
                </p>
                <p className="text-xs text-slate-500">
                  Schedule an outbound call with talking points so no client follow-up is missed.
                </p>
                <button
                  type="button"
                  onClick={onOpenNewReminder}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-700 text-white text-xs font-semibold"
                >
                  Schedule Call Reminder
                </button>
              </div>
            ) : (
              <div className="space-y-2.5" data-testid="upcoming-list">
                {upcomingReminders.map((rem) => (
                  <article
                    key={rem.id}
                    className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-[11px] flex-wrap">
                          <span className={`font-semibold ${TAG_TEXT_COLOR[rem.tag]}`}>
                            {rem.tag}
                          </span>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span
                            className={
                              rem.priority === 'HIGH'
                                ? 'font-semibold text-red-700'
                                : 'text-slate-500'
                            }
                          >
                            {rem.priority === 'HIGH' ? 'High Priority' : 'Normal'}
                          </span>
                          {rem.recurrence !== 'NONE' && (
                            <>
                              <span aria-hidden="true" className="text-slate-300">
                                ·
                              </span>
                              <span className="text-slate-600 font-medium">
                                {rem.recurrence === 'CUSTOM'
                                  ? `Every ${rem.customIntervalDays}d`
                                  : rem.recurrence.charAt(0) +
                                    rem.recurrence.slice(1).toLowerCase()}
                              </span>
                            </>
                          )}
                        </div>
                        <h2 className="text-sm font-bold text-slate-900 mt-0.5 truncate">
                          {rem.contactName}
                        </h2>
                        <p className="text-xs font-mono text-slate-500 tabular-nums">
                          {rem.phoneNumber} · {formatScheduleTime(rem.scheduledAt)}
                        </p>
                      </div>

                      {rem.status === 'SNOOZED' && (
                        <span className="text-[11px] font-semibold text-amber-800 whitespace-nowrap shrink-0">
                          Snoozed ({rem.retryCount}/{settings.maxRetries})
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 rounded-xl p-2.5">
                      {rem.note}
                    </p>

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onTriggerReminder(rem)}
                        aria-label={`Trigger call for ${rem.contactName}`}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        Trigger Now
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onExportCalendar(rem)}
                          aria-label={`Add calendar alarm for ${rem.contactName}`}
                          title="Add iPhone / Calendar Alarm (.ics)"
                          className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 hover:bg-blue-50 hover:text-blue-700 flex items-center justify-center text-slate-600"
                        >
                          <CalendarPlus className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditReminder(rem)}
                          aria-label={`Edit reminder for ${rem.contactName}`}
                          className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-600"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteReminder(rem.id)}
                          aria-label={`Delete reminder for ${rem.contactName}`}
                          className="min-h-[38px] min-w-[38px] rounded-lg border border-slate-200 hover:bg-red-50 hover:text-red-700 flex items-center justify-center text-slate-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'DIALER' && (
          <div className="space-y-3.5">
            {activePowerList && (
              <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-amber-300">
                      Power Dialer Active
                    </p>
                    <h2 className="text-sm font-bold">{activePowerList.name}</h2>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-300">
                    {Math.min(
                      powerDialerState.currentIndex + 1,
                      activePowerQueue.length
                    )}{' '}
                    / {activePowerQueue.length}
                  </span>
                </div>

                {nextPowerItem ? (
                  <div className="p-3 rounded-xl bg-slate-800 border border-slate-700 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-white">
                        Next: {nextPowerItem.contactName}
                      </span>
                      {powerDialerState.restSecondsRemaining !== null && (
                        <span
                          data-testid="power-rest-countdown"
                          className="text-xs font-mono tabular-nums text-amber-300"
                        >
                          Rest gap: {powerDialerState.restSecondsRemaining}s
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-slate-300">
                      {nextPowerItem.phoneNumber}
                    </p>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {nextPowerItem.note}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-emerald-300">
                    All contacts in this list have been dialed.
                  </p>
                )}

                <div className="flex items-center gap-2">
                  {nextPowerItem && (
                    <button
                      type="button"
                      onClick={onDialNextInPowerDialer}
                      className="flex-1 min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      Dial Next Now
                    </button>
                  )}
                  {nextPowerItem && (
                    <button
                      type="button"
                      onClick={onSkipPowerDialer}
                      aria-label="Skip current contact in power dialer"
                      className="min-h-[40px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      Skip
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onPausePowerDialer}
                    aria-label="Stop power dialer session"
                    className="min-h-[40px] px-3 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    Stop
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {callLists.map((list) => {
                const items = list.reminderIds
                  .map((id) => reminders.find((r) => r.id === id))
                  .filter((r): r is CallReminder => Boolean(r));
                const isRunning = powerDialerState.activeListId === list.id;

                return (
                  <div
                    key={list.id}
                    className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">
                          {list.name}
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {list.description}
                        </p>
                        <p className="text-[11px] font-mono text-slate-600 mt-1 tabular-nums">
                          {items.length} contacts · {settings.powerDialerRestSeconds}s
                          rest gap
                        </p>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100 border-t border-slate-100 pt-1">
                      {items.map((item, idx) => (
                        <div
                          key={item.id}
                          className="py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-medium text-slate-800 truncate">
                            {idx + 1}. {item.contactName}
                          </span>
                          <span className="text-slate-500 font-mono shrink-0">
                            {item.tag}
                          </span>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={items.length === 0 || isRunning}
                      onClick={() => onStartPowerDialer(list.id)}
                      className="w-full min-h-[42px] rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-slate-200 disabled:text-slate-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {isRunning ? 'Session Active Above' : `Start ${list.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'MISSED' && (
          <div className="space-y-3">
            {missedReminders.length === 0 ? (
              <div className="p-6 rounded-2xl bg-white border border-slate-200 text-center space-y-2">
                <CheckCircle2 className="w-6 h-6 text-emerald-700 mx-auto" />
                <p className="text-sm font-semibold text-slate-900">
                  No Pending or Missed Triggers
                </p>
                <p className="text-xs text-slate-500">
                  Missed countdowns or exhausted retries appear here with 1-tap WhatsApp and SMS fallback buttons.
                </p>
              </div>
            ) : (
              missedReminders.map((rem) => (
                <article
                  key={rem.id}
                  className="p-3.5 rounded-2xl bg-white border border-red-200 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-semibold text-red-700">
                        Pending / Missed · {rem.retryCount}/{settings.maxRetries}{' '}
                        retries
                      </p>
                      <h2 className="text-sm font-bold text-slate-900 mt-0.5">
                        {rem.contactName}
                      </h2>
                      <p className="text-xs font-mono text-slate-500">
                        {rem.phoneNumber}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDismissMissed(rem.id)}
                      className="text-xs text-slate-500 hover:text-slate-800 px-2 py-1"
                    >
                      Dismiss
                    </button>
                  </div>

                  <p className="text-xs text-slate-700 bg-slate-50 rounded-xl p-2.5">
                    {rem.note}
                  </p>

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => onTriggerReminder(rem)}
                      className="min-h-[40px] rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      Dial
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTriggerFallback(rem, 'WhatsApp')}
                      className="min-h-[40px] rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTriggerFallback(rem, 'SMS')}
                      className="min-h-[40px] rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center justify-center gap-1"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      SMS
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        )}

        {activeTab === 'LOGS' && (
          <div className="space-y-2.5" data-testid="call-logs-list">
            {callLogs.map((log) => (
              <div
                key={log.id}
                className="p-3.5 rounded-2xl bg-white border border-slate-200 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900">
                    {log.contactName}
                  </span>
                  <span
                    className={`font-semibold ${
                      log.outcome === 'COMPLETED'
                        ? 'text-emerald-700'
                        : log.outcome === 'FOLLOW_UP'
                        ? 'text-blue-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {log.outcome === 'COMPLETED'
                      ? 'Completed'
                      : log.outcome === 'FOLLOW_UP'
                      ? 'Follow-Up Set'
                      : 'No Answer'}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                  {formatScheduleTime(log.dialedAt)} · {log.durationSeconds}s ·
                  Attempt #{log.attemptNumber}
                </p>
                <p className="text-xs text-slate-700">{log.note}</p>
                {log.outcomeNote && (
                  <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-2.5 py-1.5">
                    Outcome: {log.outcomeNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {activeTab === 'SETTINGS' && (
          <div className="space-y-4">
            <PWAInstallControl variant="compact" />
            {/* Missed-Trigger Fallback Mode */}
            <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Missed-Trigger Handling
                </h2>
                <p className="text-xs text-slate-500">
                  Behavior when pre-call countdown expires without response
                </p>
              </div>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ fallbackMode: 'AUTO_SNOOZE' })}
                  className={`py-2 px-2.5 rounded-md text-xs font-semibold transition-colors ${
                    settings.fallbackMode === 'AUTO_SNOOZE'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Auto-Snooze
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ fallbackMode: 'MANUAL' })}
                  className={`py-2 px-2.5 rounded-md text-xs font-semibold transition-colors ${
                    settings.fallbackMode === 'MANUAL'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Manual Queue
                </button>
              </div>

              {settings.fallbackMode === 'AUTO_SNOOZE' && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label
                      htmlFor="setting-snooze-interval"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      Snooze Interval
                    </label>
                    <select
                      id="setting-snooze-interval"
                      value={settings.snoozeMinutes}
                      onChange={(e) =>
                        onUpdateSettings({
                          snoozeMinutes: Number(e.target.value) as 5 | 10 | 15,
                        })
                      }
                      className="w-full h-9 px-2 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value={5}>5 minutes</option>
                      <option value={10}>10 minutes</option>
                      <option value={15}>15 minutes</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="setting-max-retries"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      Max Retry Attempts
                    </label>
                    <select
                      id="setting-max-retries"
                      value={settings.maxRetries}
                      onChange={(e) =>
                        onUpdateSettings({ maxRetries: Number(e.target.value) })
                      }
                      className="w-full h-9 px-2 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value={1}>1 attempt</option>
                      <option value={2}>2 attempts</option>
                      <option value={3}>3 attempts</option>
                      <option value={5}>5 attempts</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Power Dialer & DND Override */}
            <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="setting-rest-gap"
                    className="text-xs font-bold text-slate-900"
                  >
                    Power Dialer Rest Gap
                  </label>
                  <span className="text-xs font-mono tabular-nums text-blue-700 font-semibold">
                    {settings.powerDialerRestSeconds}s
                  </span>
                </div>
                <input
                  id="setting-rest-gap"
                  type="range"
                  min={5}
                  max={30}
                  step={5}
                  value={settings.powerDialerRestSeconds}
                  onChange={(e) =>
                    onUpdateSettings({
                      powerDialerRestSeconds: Number(e.target.value),
                    })
                  }
                  className="w-full mt-1.5 accent-blue-700"
                />
              </div>

              <label className="flex items-center justify-between gap-3 pt-1 cursor-pointer">
                <span className="text-xs font-medium text-slate-800">
                  High Priority overrides Silent / DND mode
                </span>
                <input
                  type="checkbox"
                  checked={settings.highPriorityOverridesSilent}
                  onChange={(e) =>
                    onUpdateSettings({
                      highPriorityOverridesSilent: e.target.checked,
                    })
                  }
                  className="w-4 h-4 accent-blue-700"
                />
              </label>
            </div>

            {/* WhatsApp / SMS Template */}
            <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2">
              <label
                htmlFor="setting-fallback-template"
                className="block text-xs font-bold text-slate-900"
              >
                WhatsApp / SMS Fallback Template
              </label>
              <textarea
                id="setting-fallback-template"
                rows={3}
                value={settings.fallbackTemplate}
                onChange={(e) =>
                  onUpdateSettings({ fallbackTemplate: e.target.value })
                }
                className="w-full p-2.5 rounded-xl border border-slate-300 text-xs text-slate-900"
              />
              <p className="text-[11px] text-slate-500">
                Supported tokens: [Name], [Note]
              </p>
            </div>

            {/* Permissions Audit */}
            <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold text-slate-900">
                  OS Permission Status
                </h2>
                <button
                  type="button"
                  onClick={onReopenOnboarding}
                  className="text-xs font-semibold text-blue-700 hover:underline"
                >
                  Open Wizard
                </button>
              </div>
              {(
                [
                  ['callPhone', 'CALL_PHONE (Auto-Dial)'],
                  ['systemAlertWindow', 'SYSTEM_ALERT_WINDOW (Overlay)'],
                  ['readPhoneState', 'READ_PHONE_STATE (Busy/End)'],
                  ['readContacts', 'READ_CONTACTS (Phonebook)'],
                  ['notifications', 'POST_NOTIFICATIONS (Call Alerts)'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between text-xs text-slate-700 py-1 cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={permissions[key]}
                    onChange={() => onTogglePermission(key)}
                    className="w-4 h-4 accent-blue-700"
                  />
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Fixed Bottom Thumb Navigation Bar (60px) */}
      <nav
        aria-label="Mobile app sections"
        className="fixed bottom-0 left-0 right-0 md:static h-[60px] shrink-0 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center px-1 z-30"
      >
        {(
          [
            { id: 'SCHEDULE', label: 'Calls', icon: CalendarClock },
            { id: 'DIALER', label: 'Dialer', icon: ListChecks },
            {
              id: 'MISSED',
              label: `Missed${missedReminders.length ? ` (${missedReminders.length})` : ''}`,
              icon: AlertTriangle,
            },
            { id: 'LOGS', label: 'Logs', icon: History },
            { id: 'SETTINGS', label: 'Settings', icon: SettingsIcon },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeTab(tab.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${
                active
                  ? 'text-blue-700 font-semibold'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className="text-[10px] tracking-tight whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
