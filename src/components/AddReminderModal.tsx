import React, { useEffect, useState } from 'react';
import { Mic, MicOff, Phone, UserCheck, X } from 'lucide-react';
import {
  parseVoiceDictation,
  validateReminderInput,
  type CallList,
  type CallReminder,
  type OsPlatform,
  type PriorityLevel,
  type RecurrenceRule,
  type ReminderInput,
  type ReminderTag,
} from '../core/dialerEngine';
import { isIosNativeShell } from '../core/nativeBridge';
import { PHONEBOOK_CONTACTS } from '../data/seedData';

interface AddReminderModalProps {
  isOpen: boolean;
  editingReminder: CallReminder | null;
  callLists: CallList[];
  platform: OsPlatform;
  onClose: () => void;
  onSave: (
    input: ReminderInput,
    editingId?: string,
    options?: { exportCalendar?: boolean }
  ) => void;
}

const TAG_OPTIONS: ReminderTag[] = ['VIP Client', 'Payment', 'Lead', 'Vendor'];
const RECURRENCE_OPTIONS: Array<{ value: RecurrenceRule; label: string }> = [
  { value: 'NONE', label: 'One-time' },
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'CUSTOM', label: 'Custom' },
];

const SAMPLE_VOICE_SCRIPTS = [
  'Call Elena Rostova tomorrow at 2:30 PM about Q4 pricing and invoice 402 high priority',
  'Call Marcus Vance in 15 minutes regarding enterprise onboarding demo lead',
  'Call David Park weekly at 9:00 AM about vendor freight container ETA',
];

function toLocalDatetimeInputValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const AddReminderModal: React.FC<AddReminderModalProps> = ({
  isOpen,
  editingReminder,
  callLists,
  platform,
  onClose,
  onSave,
}) => {
  const [entryMode, setEntryMode] = useState<'PHONEBOOK' | 'RAW'>('PHONEBOOK');
  const [contactName, setContactName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [company, setCompany] = useState('');
  const [scheduledLocal, setScheduledLocal] = useState('');
  const [note, setNote] = useState('');
  const [tag, setTag] = useState<ReminderTag>('VIP Client');
  const [priority, setPriority] = useState<PriorityLevel>('HIGH');
  const [recurrence, setRecurrence] = useState<RecurrenceRule>('NONE');
  const [customIntervalDays, setCustomIntervalDays] = useState(3);
  const [callListId, setCallListId] = useState('');
  const [exportCalendar, setExportCalendar] = useState(
    platform === 'IOS' && !isIosNativeShell()
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [isListening, setIsListening] = useState(false);
  const [dictationTranscript, setDictationTranscript] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setDictationTranscript('');
    setIsListening(false);
    setExportCalendar(platform === 'IOS' && !isIosNativeShell());
    if (editingReminder) {
      setContactName(editingReminder.contactName);
      setPhoneNumber(editingReminder.phoneNumber);
      setCompany(editingReminder.company ?? '');
      setScheduledLocal(toLocalDatetimeInputValue(editingReminder.scheduledAt));
      setNote(editingReminder.note);
      setTag(editingReminder.tag);
      setPriority(editingReminder.priority);
      setRecurrence(editingReminder.recurrence);
      setCustomIntervalDays(editingReminder.customIntervalDays ?? 3);
      setCallListId(editingReminder.callListId ?? '');
      setEntryMode('RAW');
    } else {
      const defaultTime = new Date(Date.now() + 30 * 60 * 1000);
      setContactName('');
      setPhoneNumber('');
      setCompany('');
      setScheduledLocal(toLocalDatetimeInputValue(defaultTime.toISOString()));
      setNote('');
      setTag('VIP Client');
      setPriority('HIGH');
      setRecurrence('NONE');
      setCustomIntervalDays(3);
      setCallListId('');
      setEntryMode('PHONEBOOK');
    }
  }, [isOpen, editingReminder]);

  if (!isOpen) return null;

  const applyDictationText = (transcript: string) => {
    setDictationTranscript(transcript);
    const parsed = parseVoiceDictation(transcript, PHONEBOOK_CONTACTS);
    if (parsed.contactName) setContactName(parsed.contactName);
    if (parsed.phoneNumber) setPhoneNumber(parsed.phoneNumber);
    if (parsed.company) setCompany(parsed.company);
    if (parsed.scheduledAt) {
      setScheduledLocal(toLocalDatetimeInputValue(parsed.scheduledAt));
    }
    if (parsed.note) setNote(parsed.note);
    if (parsed.tag) setTag(parsed.tag);
    if (parsed.priority) setPriority(parsed.priority);
    if (parsed.recurrence) setRecurrence(parsed.recurrence);
    setEntryMode('RAW');
  };

  const handleVoiceToggle = () => {
    if (isListening) {
      setIsListening(false);
      return;
    }

    const SpeechRec =
      (
        window as unknown as {
          SpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            maxAlternatives: number;
            onresult: (event: {
              results: ArrayLike<ArrayLike<{ transcript: string }>>;
            }) => void;
            onerror: () => void;
            onend: () => void;
            start: () => void;
          };
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            maxAlternatives: number;
            onresult: (event: {
              results: ArrayLike<ArrayLike<{ transcript: string }>>;
            }) => void;
            onerror: () => void;
            onend: () => void;
            start: () => void;
          };
        }
      ).SpeechRecognition ||
      (
        window as unknown as {
          webkitSpeechRecognition?: new () => {
            lang: string;
            interimResults: boolean;
            maxAlternatives: number;
            onresult: (event: {
              results: ArrayLike<ArrayLike<{ transcript: string }>>;
            }) => void;
            onerror: () => void;
            onend: () => void;
            start: () => void;
          };
        }
      ).webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = 'en-US';
        rec.interimResults = false;
        rec.maxAlternatives = 1;
        setIsListening(true);
        rec.onresult = (event) => {
          const text = event.results[0]?.[0]?.transcript ?? '';
          if (text) applyDictationText(text);
          setIsListening(false);
        };
        rec.onerror = () => {
          setIsListening(false);
          applyDictationText(SAMPLE_VOICE_SCRIPTS[0]);
        };
        rec.onend = () => setIsListening(false);
        rec.start();
        return;
      } catch {
        setIsListening(false);
      }
    }

    // Fallback when browser lacks microphone hardware/SpeechRecognition
    applyDictationText(SAMPLE_VOICE_SCRIPTS[0]);
  };

  const handleQuickPreset = (minutesFromNow: number | 'TOMORROW_10') => {
    let target: Date;
    if (minutesFromNow === 'TOMORROW_10') {
      target = new Date();
      target.setDate(target.getDate() + 1);
      target.setHours(10, 0, 0, 0);
    } else {
      target = new Date(Date.now() + minutesFromNow * 60 * 1000);
    }
    setScheduledLocal(toLocalDatetimeInputValue(target.toISOString()));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const scheduledIso = scheduledLocal
      ? new Date(scheduledLocal).toISOString()
      : '';
    const payload: ReminderInput = {
      contactName,
      phoneNumber,
      company,
      scheduledAt: scheduledIso,
      note,
      tag,
      priority,
      recurrence,
      customIntervalDays:
        recurrence === 'CUSTOM' ? customIntervalDays : undefined,
      callListId: callListId || undefined,
    };

    const validation = validateReminderInput(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    onSave(payload, editingReminder?.id, { exportCalendar });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-reminder-title"
    >
      <div className="w-full max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2
              id="add-reminder-title"
              className="text-base font-bold text-slate-900"
            >
              {editingReminder ? 'Edit Call Reminder' : 'New Call Reminder'}
            </h2>
            <p className="text-xs text-slate-500">
              Attach talking points for the in-call floating overlay
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reminder modal"
            className="min-h-[40px] min-w-[40px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-5 py-4 space-y-4"
        >
          {/* Voice-to-Text Dictation Bar */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  Hands-Free Voice Dictation
                </p>
                <p className="text-[11px] text-slate-500">
                  Dictate contact, time, priority, and agenda in one phrase
                </p>
              </div>
              <button
                type="button"
                onClick={handleVoiceToggle}
                className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  isListening
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                {isListening ? (
                  <>
                    <MicOff className="w-3.5 h-3.5" />
                    Listening...
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5" />
                    Dictate Note
                  </>
                )}
              </button>
            </div>
            {dictationTranscript && (
              <p className="text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5">
                Parsed: “{dictationTranscript}”
              </p>
            )}
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_VOICE_SCRIPTS.map((script, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => applyDictationText(script)}
                  className="text-[11px] text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md px-2 py-1 text-left transition-colors"
                >
                  Try: “{script.slice(0, 42)}…”
                </button>
              ))}
            </div>
          </div>

          {/* Contact Source Switcher */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700">
                Contact Selection
              </span>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setEntryMode('PHONEBOOK')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    entryMode === 'PHONEBOOK'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Phonebook
                </button>
                <button
                  type="button"
                  onClick={() => setEntryMode('RAW')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                    entryMode === 'RAW'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Raw Number
                </button>
              </div>
            </div>

            {entryMode === 'PHONEBOOK' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto p-0.5">
                {PHONEBOOK_CONTACTS.map((c) => {
                  const selected =
                    contactName === c.name && phoneNumber === c.phoneNumber;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setContactName(c.name);
                        setPhoneNumber(c.phoneNumber);
                        setCompany(c.company);
                        setErrors((prev) => ({
                          ...prev,
                          contactName: '',
                          phoneNumber: '',
                        }));
                      }}
                      className={`p-2.5 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                        selected
                          ? 'border-blue-700 bg-blue-50/70'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {c.name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {c.company} · {c.phoneNumber}
                        </div>
                      </div>
                      {selected && (
                        <UserCheck className="w-4 h-4 text-blue-700 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2.5">
              <div>
                <label
                  htmlFor="reminder-contact-name"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Contact Name
                </label>
                <input
                  id="reminder-contact-name"
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="e.g. Elena Rostova"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                {errors.contactName && (
                  <p className="text-xs text-red-600 mt-1">
                    {errors.contactName}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="reminder-phone-number"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                  <input
                    id="reminder-phone-number"
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="+1 (415) 555-0192"
                    className="w-full h-10 pl-8 pr-3 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                {errors.phoneNumber && (
                  <p className="text-xs text-red-600 mt-1">
                    {errors.phoneNumber}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Schedule Date & Time */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="reminder-schedule-time"
                className="text-xs font-semibold text-slate-700"
              >
                Scheduled Date & Time
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleQuickPreset(1)}
                  className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                >
                  +1m
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPreset(15)}
                  className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                >
                  +15m
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPreset(60)}
                  className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                >
                  +1h
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPreset('TOMORROW_10')}
                  className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700"
                >
                  Tomorrow 10 AM
                </button>
              </div>
            </div>
            <input
              id="reminder-schedule-time"
              type="datetime-local"
              value={scheduledLocal}
              onChange={(e) => setScheduledLocal(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {errors.scheduledAt && (
              <p className="text-xs text-red-600 mt-1">{errors.scheduledAt}</p>
            )}
          </div>

          {/* Call Note / Agenda */}
          <div>
            <label
              htmlFor="reminder-call-note"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              Call Note / Talking Points (shown in floating overlay)
            </label>
            <textarea
              id="reminder-call-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Discuss Q4 pricing and invoice #402"
              className="w-full p-3 rounded-lg border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {errors.note && (
              <p className="text-xs text-red-600 mt-1">{errors.note}</p>
            )}
          </div>

          {/* Tag & Priority */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                Category Tag
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {TAG_OPTIONS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTag(t)}
                    className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      tag === t
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                Priority Level
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setPriority('HIGH')}
                  className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    priority === 'HIGH'
                      ? 'bg-red-700 text-white border-red-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  High (DND Bypass)
                </button>
                <button
                  type="button"
                  onClick={() => setPriority('NORMAL')}
                  className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    priority === 'NORMAL'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  Normal
                </button>
              </div>
            </div>
          </div>

          {/* Recurrence & Call List */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="reminder-recurrence"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Recurring Schedule
              </label>
              <select
                id="reminder-recurrence"
                value={recurrence}
                onChange={(e) =>
                  setRecurrence(e.target.value as RecurrenceRule)
                }
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {RECURRENCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {recurrence === 'CUSTOM' && (
                <div className="mt-2 flex items-center gap-2">
                  <label
                    htmlFor="custom-interval-days"
                    className="text-xs text-slate-600"
                  >
                    Every
                  </label>
                  <input
                    id="custom-interval-days"
                    type="number"
                    min={1}
                    max={365}
                    value={customIntervalDays}
                    onChange={(e) =>
                      setCustomIntervalDays(Number(e.target.value))
                    }
                    className="w-20 h-9 px-2 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                  <span className="text-xs text-slate-600">days</span>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="reminder-call-list"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Power Dialer List (Optional)
              </label>
              <select
                id="reminder-call-list"
                value={callListId}
                onChange={(e) => setCallListId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="">None (Standalone)</option>
                {callLists.map((list) => (
                  <option key={list.id} value={list.id}>
                    {list.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={exportCalendar}
              onChange={(e) => setExportCalendar(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-blue-700"
            />
            <span className="text-xs text-slate-700 leading-relaxed">
              <strong className="text-slate-900">
                Add to iPhone / Calendar Alarm (.ics)
              </strong>{' '}
              — triggers a native Lock Screen alert with Call Note & 1-tap dial link even when the app is closed.
            </span>
          </label>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
            >
              {editingReminder ? 'Update Reminder' : 'Save Reminder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
