import React, { useState } from 'react';
import { Check, Copy, Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { isIosNativeShell } from '../core/nativeBridge';

export const PWAInstallControl: React.FC<{
  variant?: 'card' | 'compact';
}> = ({ variant = 'card' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled || isIosNativeShell()) {
    return null;
  }

  const currentUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  const handlePrimaryInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuideModal(true);
  };

  const handleCopyUrl = () => {
    if (!currentUrl) return;
    navigator.clipboard?.writeText(currentUrl).catch(() => {});
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 1800);
  };

  return (
    <>
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={handlePrimaryInstallClick}
          className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <Download className="w-4 h-4" />
          {isInstallable ? 'Install App' : 'Install on Phone'}
        </button>
      ) : (
        <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Install Cadence Dial on Your Phone
              </h3>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Installable PWA with offline caching and standalone home-screen launch for Android & iPhone.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePrimaryInstallClick}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            {isInstallable ? 'Install App' : 'Install on Phone'}
          </button>
        </div>
      )}

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
        >
          <div className="w-full max-w-md bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="pwa-install-guide-title"
                  className="text-base font-bold text-slate-900"
                >
                  Install on Android or iPhone
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Open this app URL directly on your phone browser (outside preview frames) to install it to your home screen.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Close install guide"
                className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {currentUrl && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-slate-700 truncate">
                  {currentUrl}
                </span>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-100 flex items-center gap-1 shrink-0"
                >
                  {copiedUrl ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy URL
                    </>
                  )}
                </button>
              </div>
            )}

            <div className="space-y-2.5 text-xs text-slate-700">
              <div
                className={`p-3.5 rounded-xl border ${
                  !isIOS
                    ? 'border-blue-200 bg-blue-50/50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <p className="font-bold text-slate-900 mb-1">
                  Android (Chrome)
                </p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>Open the URL above in Chrome on your Android phone.</li>
                  <li>
                    Tap <strong>Install App</strong> when prompted, or open the{' '}
                    <strong>Menu (⋮)</strong> and tap{' '}
                    <strong>Add to Home screen → Install</strong>.
                  </li>
                </ol>
              </div>

              <div
                className={`p-3.5 rounded-xl border ${
                  isIOS
                    ? 'border-blue-200 bg-blue-50/50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <p className="font-bold text-slate-900 mb-1 flex items-center gap-1.5">
                  <Share className="w-3.5 h-3.5" />
                  iPhone / iPad (Safari)
                </p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>Open the URL above in Safari on your iPhone.</li>
                  <li>
                    Tap the <strong>Share</strong> icon in the bottom toolbar.
                  </li>
                  <li>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </li>
                </ol>
              </div>

              <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/60">
                <p className="font-bold text-amber-950 mb-1">
                  Need Closed-App Background Triggers?
                </p>
                <p className="text-amber-900 leading-relaxed">
                  Browser PWAs pause timers when closed. Build the included{' '}
                  <span className="font-mono">android-app/</span> APK or{' '}
                  <span className="font-mono">ios-app/</span> unsigned{' '}
                  <span className="font-mono">.ipa</span> (for Sideloadly / AltStore) via GitHub Actions (free) for true closed-app notifications and triggers.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full min-h-[42px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-16 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-700 px-3 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline Mode — Cached reminders active</span>
    </div>
  );
};
