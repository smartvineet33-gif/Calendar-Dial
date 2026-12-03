import type { CallReminder, DialerSettings } from './dialerEngine';

export interface NativeCallbackAction {
  type: 'callNow' | 'snooze' | 'whatsapp' | 'cancel';
  reminderId: string;
  snoozeMinutes?: number;
}

interface NativeBridgeWindow {
  __CADENCE_IOS_NATIVE__?: boolean;
  AndroidDialer?: {
    syncReminders?: (payloadJson: string) => void;
    requestNativePermissions?: () => void;
  };
  webkit?: {
    messageHandlers?: {
      iosDialer?: {
        postMessage: (message: Record<string, unknown>) => void;
      };
    };
  };
  __cadenceDialNativeAction?: (action: NativeCallbackAction) => void;
}

export function serializeNativeSyncPayload(
  reminders: CallReminder[],
  settings: DialerSettings
): string {
  return JSON.stringify({
    reminders: reminders.filter((r) => !r.isSample),
    settings,
  });
}

export function isIosNativeShell(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as NativeBridgeWindow;
  return Boolean(
    win.__CADENCE_IOS_NATIVE__ || win.webkit?.messageHandlers?.iosDialer
  );
}

export function syncToNativeShell(
  reminders: CallReminder[],
  settings: DialerSettings
): void {
  if (typeof window === 'undefined') return;
  const payloadJson = serializeNativeSyncPayload(reminders, settings);
  const win = window as unknown as NativeBridgeWindow;

  win.AndroidDialer?.syncReminders?.(payloadJson);
  win.webkit?.messageHandlers?.iosDialer?.postMessage({
    type: 'syncReminders',
    payloadJson,
  });
}

export function requestNativeShellPermissions(): void {
  if (typeof window === 'undefined') return;
  const win = window as unknown as NativeBridgeWindow;

  win.AndroidDialer?.requestNativePermissions?.();
  win.webkit?.messageHandlers?.iosDialer?.postMessage({
    type: 'requestPermissions',
  });
}

export function openNativePhoneDialer(phoneNumber: string): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as NativeBridgeWindow;
  const iosHandler = win.webkit?.messageHandlers?.iosDialer;
  if (!iosHandler) return false;

  iosHandler.postMessage({
    type: 'openPhoneDialer',
    phoneNumber,
  });
  return true;
}

export function registerNativeActionListener(
  handler: (action: NativeCallbackAction) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const win = window as unknown as NativeBridgeWindow;
  win.__cadenceDialNativeAction = handler;
  return () => {
    if (win.__cadenceDialNativeAction === handler) {
      delete win.__cadenceDialNativeAction;
    }
  };
}
