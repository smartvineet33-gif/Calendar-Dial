import React from 'react';
import {
  Bell,
  Check,
  Layers,
  PhoneCall,
  PhoneForwarded,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { OsPlatform, PermissionState } from '../core/dialerEngine';

interface OnboardingFlowProps {
  permissions: PermissionState;
  platform: OsPlatform;
  onTogglePermission: (key: keyof PermissionState) => void;
  onSelectPlatform: (platform: OsPlatform) => void;
  onComplete: () => void;
}

const PERMISSION_ITEMS: Array<{
  key: keyof PermissionState;
  codeName: string;
  title: string;
  rationale: string;
  iosNote: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    key: 'callPhone',
    codeName: 'CALL_PHONE',
    title: 'Direct Auto-Dialing',
    rationale:
      'Allows the Foreground Service to initiate scheduled calls directly via ACTION_CALL after the 10-second safety countdown.',
    iosNote:
      'Not available on iOS. Replaced by actionable rich notifications with 1-tap dial.',
    icon: PhoneCall,
  },
  {
    key: 'systemAlertWindow',
    codeName: 'SYSTEM_ALERT_WINDOW',
    title: 'In-Call Note Overlay',
    rationale:
      'Draws your talking points and invoice notes on top of the native Android dialer screen while you speak.',
    iosNote:
      'Not available on iOS. Replaced by Dynamic Island & Lock Screen Live Activities.',
    icon: Layers,
  },
  {
    key: 'readPhoneState',
    codeName: 'READ_PHONE_STATE',
    title: 'Call State Detection',
    rationale:
      'Detects if you are already on another call to pause auto-dialing, and opens the Post-Call CRM modal when the call ends.',
    iosNote:
      'Handled via CallKit CXCallObserver for active call detection.',
    icon: PhoneForwarded,
  },
  {
    key: 'readContacts',
    codeName: 'READ_CONTACTS',
    title: 'Phonebook Contact Picker',
    rationale:
      'Quickly attach client names and verified phone numbers when scheduling or dictating a reminder.',
    iosNote:
      'Uses CNContactPickerViewController without requiring full address book export.',
    icon: Users,
  },
  {
    key: 'notifications',
    codeName: 'POST_NOTIFICATIONS + EXACT_ALARM',
    title: 'Doze-Proof Alarms & Missed Queue',
    rationale:
      'Wakes the device reliably via AlarmManager during Doze mode and delivers persistent alerts for missed triggers.',
    iosNote:
      'Uses UNCalendarNotificationTrigger with Time-Sensitive interruption level.',
    icon: Bell,
  },
];

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  permissions,
  platform,
  onTogglePermission,
  onSelectPlatform,
  onComplete,
}) => {
  const allGranted = Object.values(permissions).every(Boolean);

  return (
    <div className="flex flex-col h-full bg-white text-slate-900">
      <div className="px-5 pt-5 pb-4 border-b border-slate-200">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-tight">
                Permissions & OS Setup
              </h2>
              <p className="text-xs text-slate-500">
                Required for reliable background dialing
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => onSelectPlatform('ANDROID')}
            className={`flex-1 py-1.5 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              platform === 'ANDROID'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Android Mode
          </button>
          <button
            type="button"
            onClick={() => onSelectPlatform('IOS')}
            className={`flex-1 py-1.5 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              platform === 'IOS'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            iOS Fallback Mode
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
        {platform === 'IOS' && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed">
            <strong className="font-semibold block mb-0.5">
              Apple iOS OS Restriction Notice
            </strong>
            iOS blocks silent background auto-dialing. In iOS mode, Cadence Dial
            delivers time-sensitive actionable notifications with a 1-tap Call Now
            button and Live Activity note previews.
          </div>
        )}

        {PERMISSION_ITEMS.map((item) => {
          const Icon = item.icon;
          const granted = permissions[item.key];
          return (
            <div
              key={item.key}
              className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 flex items-start gap-3"
            >
              <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center shrink-0 mt-0.5 text-slate-700">
                <Icon className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 leading-snug">
                    {item.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => onTogglePermission(item.key)}
                    aria-label={`Toggle ${item.title} permission`}
                    aria-pressed={granted}
                    className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
                      granted
                        ? 'bg-emerald-700 text-white'
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {granted && <Check className="w-3.5 h-3.5" />}
                    {granted ? 'Granted' : 'Grant'}
                  </button>
                </div>
                <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                  {item.codeName}
                </p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {platform === 'ANDROID' ? item.rationale : item.iosNote}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="p-4 border-t border-slate-200 bg-white">
        <button
          type="button"
          onClick={onComplete}
          className="w-full min-h-[46px] rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm transition-colors flex items-center justify-center gap-2"
        >
          {allGranted ? 'Enter Cadence Dial' : 'Continue with Current Permissions'}
        </button>
      </div>
    </div>
  );
};
