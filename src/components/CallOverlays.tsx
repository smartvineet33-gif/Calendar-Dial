import React, { useState } from 'react';
import {
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Grid,
  MessageSquare,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Volume2,
  X,
} from 'lucide-react';
import type {
  CallOutcome,
  CallReminder,
  FollowUpPreset,
  OsPlatform,
} from '../core/dialerEngine';

interface PreCallCountdownProps {
  reminder: CallReminder;
  secondsRemaining: number;
  totalSeconds: number;
  platform: OsPlatform;
  overridesSilent: boolean;
  snoozeMinutes: number;
  onCallNow: () => void;
  onSnooze: () => void;
  onCancel: () => void;
  onSimulateTimeout: () => void;
}

export const PreCallCountdownOverlay: React.FC<PreCallCountdownProps> = ({
  reminder,
  secondsRemaining,
  totalSeconds,
  platform,
  overridesSilent,
  snoozeMinutes,
  onCallNow,
  onSnooze,
  onCancel,
  onSimulateTimeout,
}) => {
  const progressPct = Math.max(
    0,
    Math.min(100, (secondsRemaining / Math.max(1, totalSeconds)) * 100)
  );

  if (platform === 'IOS') {
    return (
      <div
        className="fixed inset-0 z-50 md:absolute bg-slate-950/85 backdrop-blur-sm flex flex-col justify-start p-4 pt-8"
        role="dialog"
        aria-modal="true"
        aria-label="iOS Rich Call Notification"
      >
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
          <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <BellRing className="w-4 h-4 text-amber-400" />
              <span>Time-Sensitive Call Alert (iOS)</span>
            </div>
            <span className="text-[11px] font-mono text-slate-300">
              UNNotificationCategory
            </span>
          </div>

          <div className="p-4 space-y-3">
            <div>
              <p className="text-xs font-medium text-amber-700">
                iOS blocks silent auto-dialing · Tap to initiate tel:// call
              </p>
              <h3 className="text-lg font-bold text-slate-900 mt-1">
                {reminder.contactName}
              </h3>
              <p className="text-xs font-mono text-slate-500">
                {reminder.phoneNumber}
                {reminder.company ? ` · ${reminder.company}` : ''}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[11px] font-semibold text-slate-500 mb-1">
                Call Agenda
              </p>
              <p className="text-xs text-slate-800 leading-relaxed">
                {reminder.note}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 pt-1">
              <button
                type="button"
                onClick={onCallNow}
                className="w-full min-h-[44px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <Phone className="w-4 h-4" />
                Dial Now
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onSnooze}
                  className="min-h-[42px] rounded-xl border border-slate-300 text-slate-800 text-xs font-semibold hover:bg-slate-50"
                >
                  Snooze {snoozeMinutes}m
                </button>
                <button
                  type="button"
                  onClick={onCancel}
                  className="min-h-[42px] rounded-xl border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 md:absolute bg-slate-950 text-white flex flex-col justify-between p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Pre-Call Safety Countdown"
    >
      <div className="space-y-3 pt-2">
        <div className="flex items-center justify-between text-xs text-slate-300">
          <span className="font-semibold text-amber-300">
            Pre-Call Safety Buffer
          </span>
          <span className="font-mono tabular-nums">
            {overridesSilent ? 'DND Override Active' : 'Chime & Haptic Active'}
          </span>
        </div>

        <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-amber-400 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      <div className="text-center space-y-4 my-auto py-4">
        <div className="inline-flex flex-col items-center justify-center w-28 h-28 rounded-full border-4 border-amber-400/90 bg-slate-900">
          <span
            data-testid="countdown-seconds"
            className="text-4xl font-bold font-mono tabular-nums text-white"
          >
            {secondsRemaining}
          </span>
          <span className="text-[11px] text-slate-400">seconds</span>
        </div>

        <div>
          <p className="text-xs text-slate-400">
            {reminder.tag} ·{' '}
            {reminder.priority === 'HIGH' ? 'High Priority' : 'Normal Priority'}
          </p>
          <h3 className="text-xl font-bold text-white mt-1">
            {reminder.contactName}
          </h3>
          <p className="text-sm font-mono text-slate-300 mt-0.5">
            {reminder.phoneNumber}
          </p>
        </div>

        <div className="p-3.5 rounded-2xl bg-slate-900 border border-slate-800 text-left">
          <p className="text-[11px] font-semibold text-slate-400 mb-1">
            Talking Points Preview
          </p>
          <p className="text-sm text-slate-100 leading-relaxed">
            {reminder.note}
          </p>
        </div>
      </div>

      <div className="space-y-2.5 pb-1">
        <button
          type="button"
          onClick={onCallNow}
          className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
        >
          <Phone className="w-4 h-4" />
          Call Now
        </button>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onSnooze}
            className="min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-xs flex items-center justify-center gap-1.5"
          >
            <Clock className="w-3.5 h-3.5" />
            Snooze {snoozeMinutes}m
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] rounded-xl bg-slate-900 border border-slate-700 hover:bg-slate-800 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5"
          >
            <X className="w-3.5 h-3.5" />
            Cancel
          </button>
        </div>

        <button
          type="button"
          onClick={onSimulateTimeout}
          className="w-full py-1.5 text-[11px] text-slate-400 hover:text-slate-200 underline underline-offset-2"
        >
          Simulate No Response (Timeout)
        </button>
      </div>
    </div>
  );
};

interface InCallFloatingOverlayProps {
  reminder: CallReminder;
  elapsedSeconds: number;
  platform: OsPlatform;
  overlayEnabled: boolean;
  onEndCall: () => void;
}

export const InCallFloatingOverlayScreen: React.FC<
  InCallFloatingOverlayProps
> = ({ reminder, elapsedSeconds, platform, overlayEnabled, onEndCall }) => {
  const [overlayExpanded, setOverlayExpanded] = useState(true);
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [showKeypad, setShowKeypad] = useState(false);
  const [dtmfDigits, setDtmfDigits] = useState('');

  const mins = String(Math.floor(elapsedSeconds / 60)).padStart(2, '0');
  const secs = String(elapsedSeconds % 60).padStart(2, '0');

  return (
    <div
      className="fixed inset-0 z-50 md:absolute bg-slate-950 text-white flex flex-col justify-between p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Active Call with Floating Call Note Overlay"
    >
      {/* Floating SYSTEM_ALERT_WINDOW / Dynamic Island Call Note Widget */}
      {overlayEnabled ? (
        <div
          data-testid="floating-note-overlay"
          className="rounded-2xl bg-amber-50 text-slate-900 border border-amber-300 shadow-xl overflow-hidden"
        >
          <div className="px-3.5 py-2.5 bg-amber-100/90 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-amber-900 truncate">
                {platform === 'ANDROID'
                  ? 'Floating Call Note Overlay'
                  : 'Dynamic Island Live Activity'}
              </p>
              <p className="text-xs font-bold text-slate-900 truncate">
                {reminder.contactName} · {reminder.tag}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOverlayExpanded((v) => !v)}
              aria-label={
                overlayExpanded
                  ? 'Minimize floating note overlay'
                  : 'Expand floating note overlay'
              }
              className="min-h-[34px] min-w-[34px] rounded-lg bg-white/80 border border-amber-200 flex items-center justify-center text-slate-800"
            >
              {overlayExpanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
          </div>
          {overlayExpanded && (
            <div className="px-3.5 py-3 text-xs text-slate-800 leading-relaxed">
              {reminder.note}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl bg-slate-900 border border-slate-700 p-3 text-xs text-slate-300">
          Floating overlay permission is disabled. Grant{' '}
          <span className="font-mono">SYSTEM_ALERT_WINDOW</span> in Settings to
          keep call notes visible over the dialer.
        </div>
      )}

      {/* Native Dialer Center Status or DTMF Keypad */}
      {showKeypad ? (
        <div className="my-auto py-2 space-y-3">
          <div className="text-center font-mono text-lg text-white min-h-[28px] tracking-widest">
            {dtmfDigits || 'Enter tone'}
          </div>
          <div className="grid grid-cols-3 gap-2 max-w-[230px] mx-auto">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map(
              (digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => setDtmfDigits((d) => `${d}${digit}`.slice(-16))}
                  className="h-11 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-mono text-sm font-semibold"
                >
                  {digit}
                </button>
              )
            )}
          </div>
        </div>
      ) : (
        <div className="text-center my-auto py-4 space-y-2">
          <p className="text-xs text-emerald-400 font-semibold">
            Connected via Native Dialer
          </p>
          <h3 className="text-2xl font-bold text-white">
            {reminder.contactName}
          </h3>
          <p className="text-sm font-mono text-slate-300">
            {reminder.phoneNumber}
          </p>
          <p className="text-xl font-mono tabular-nums text-slate-200 pt-1">
            {mins}:{secs}
          </p>
        </div>
      )}

      {/* Native Dialer Controls */}
      <div className="space-y-4 pb-2">
        <div className="grid grid-cols-3 gap-3 max-w-[260px] mx-auto">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-pressed={muted}
            className={`min-h-[54px] rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              muted
                ? 'bg-white text-slate-900'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <MicOff className="w-4 h-4" />
            Mute
          </button>
          <button
            type="button"
            onClick={() => setShowKeypad((k) => !k)}
            aria-pressed={showKeypad}
            className={`min-h-[54px] rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              showKeypad
                ? 'bg-white text-slate-900'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Grid className="w-4 h-4" />
            Keypad
          </button>
          <button
            type="button"
            onClick={() => setSpeaker((s) => !s)}
            aria-pressed={speaker}
            className={`min-h-[54px] rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              speaker
                ? 'bg-white text-slate-900'
                : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
            }`}
          >
            <Volume2 className="w-4 h-4" />
            Speaker
          </button>
        </div>

        <a
          href={`tel:${reminder.phoneNumber.replace(/[^\d+]/g, '')}`}
          className="w-full min-h-[44px] rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
        >
          <Phone className="w-3.5 h-3.5" />
          Open Native Phone Dialer ({reminder.phoneNumber})
        </a>

        <button
          type="button"
          onClick={onEndCall}
          className="w-full min-h-[48px] rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
        >
          <PhoneOff className="w-4 h-4" />
          End Call & Open Summary
        </button>
      </div>
    </div>
  );
};

interface PostCallSummaryModalProps {
  reminder: CallReminder;
  durationSeconds: number;
  onSubmitOutcome: (params: {
    outcome: CallOutcome;
    outcomeNote: string;
    followUpPreset?: FollowUpPreset;
    customFollowUpIso?: string;
  }) => void;
  onDismiss: () => void;
}

export const PostCallSummaryModal: React.FC<PostCallSummaryModalProps> = ({
  reminder,
  durationSeconds,
  onSubmitOutcome,
  onDismiss,
}) => {
  const [outcomeNote, setOutcomeNote] = useState('');
  const [showFollowUpPicker, setShowFollowUpPicker] = useState(false);
  const [customDate, setCustomDate] = useState(() => {
    const d = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
    d.setHours(10, 0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
      d.getDate()
    )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });

  return (
    <div
      className="fixed inset-0 z-50 md:absolute bg-slate-950/70 backdrop-blur-xs flex items-end justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-call-title"
    >
      <div className="w-full bg-white rounded-t-3xl border-t border-slate-200 p-5 space-y-4 max-h-[88%] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-emerald-700">
              Call Ended · {durationSeconds}s logged
            </p>
            <h3
              id="post-call-title"
              className="text-lg font-bold text-slate-900 mt-0.5"
            >
              How did the call go?
            </h3>
            <p className="text-xs text-slate-500">
              {reminder.contactName} · {reminder.phoneNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close post-call summary"
            className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
          <p className="text-[11px] font-medium text-slate-500 mb-0.5">
            Original Agenda
          </p>
          <p className="text-xs text-slate-800">{reminder.note}</p>
        </div>

        <div>
          <label
            htmlFor="post-call-outcome-note"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            Post-Call Outcome Note (Optional)
          </label>
          <textarea
            id="post-call-outcome-note"
            rows={2}
            value={outcomeNote}
            onChange={(e) => setOutcomeNote(e.target.value)}
            placeholder="e.g. Approved Q4 renewal, send revised PO Friday..."
            className="w-full p-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          />
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() =>
              onSubmitOutcome({ outcome: 'COMPLETED', outcomeNote })
            }
            className="w-full min-h-[46px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <CheckCircle2 className="w-4 h-4" />
            Mark as Completed
            {reminder.recurrence !== 'NONE' && (
              <span className="text-xs font-normal text-emerald-100">
                (Schedules next {reminder.recurrence.toLowerCase()})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowFollowUpPicker((v) => !v)}
            className="w-full min-h-[46px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Schedule Follow-Up (Carries Note)
          </button>

          {showFollowUpPicker && (
            <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5">
              <p className="text-xs font-semibold text-blue-950">
                1-Tap Follow-Up Presets
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onSubmitOutcome({
                      outcome: 'FOLLOW_UP',
                      outcomeNote,
                      followUpPreset: 'TOMORROW',
                    })
                  }
                  className="min-h-[40px] rounded-lg bg-white border border-blue-200 text-xs font-semibold text-blue-900 hover:bg-blue-100"
                >
                  Tomorrow 10 AM
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSubmitOutcome({
                      outcome: 'FOLLOW_UP',
                      outcomeNote,
                      followUpPreset: 'NEXT_WEEK',
                    })
                  }
                  className="min-h-[40px] rounded-lg bg-white border border-blue-200 text-xs font-semibold text-blue-900 hover:bg-blue-100"
                >
                  Next Week
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="datetime-local"
                  aria-label="Custom follow-up date and time"
                  value={customDate}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="flex-1 h-9 px-2 rounded-lg border border-blue-200 bg-white text-xs font-mono text-slate-900"
                />
                <button
                  type="button"
                  onClick={() =>
                    onSubmitOutcome({
                      outcome: 'FOLLOW_UP',
                      outcomeNote,
                      followUpPreset: 'CUSTOM',
                      customFollowUpIso: new Date(customDate).toISOString(),
                    })
                  }
                  className="min-h-[36px] px-3 rounded-lg bg-blue-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  Set Custom
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() =>
              onSubmitOutcome({ outcome: 'NO_ANSWER', outcomeNote })
            }
            className="w-full min-h-[44px] rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <MessageSquare className="w-4 h-4" />
            No Answer / Busy (Retry in 30m)
          </button>
        </div>
      </div>
    </div>
  );
};
