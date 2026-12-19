import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-sky-200 border border-sky-400/40 bg-sky-500/10 hover:bg-sky-500/20 transition-colors whitespace-nowrap shrink-0"
      >
        <Smartphone className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Install App</span>
        <span className="sm:hidden">Install</span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-sky-500/35 bg-[#08142a] p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="Hunter AI logo"
                  className="w-10 h-10 rounded-xl border border-white/15"
                />
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    Install HUNTER AI VIDEO MAKER
                  </h3>
                  <p className="text-xs text-zinc-400">Free full-screen phone app (No PC needed)</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setShowGuide(false)}
                className="p-1 text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="text-xs text-zinc-300 space-y-2 leading-relaxed">
                <p>1. Safari mein neeche <strong>Share</strong> icon dabao.</p>
                <p>2. Scroll karke <strong>Add to Home Screen</strong> select karo.</p>
                <p>3. <strong>Add</strong> dabao — Hunter AI app icon aa jayega!</p>
              </div>
            ) : (
              <div className="text-xs text-zinc-300 space-y-2 leading-relaxed">
                <p>
                  <strong>Android Phone par install karne ke liye:</strong>
                </p>
                <p>1. Is page ko <strong>Google Chrome</strong> mein kholo.</p>
                <p>2. Upar right corner mein <strong>3 Dots (⋮)</strong> menu dabao.</p>
                <p>3. <strong>&ldquo;Install app&rdquo;</strong> ya <strong>&ldquo;Add to Home screen&rdquo;</strong> par tap karo.</p>
                <p className="text-zinc-400 pt-1">
                  Note: Direct <span className="font-mono">.apk</span> file sirf Android Studio se compile hoti hai, lekin PWA install karne par ye phone par bilkul native full-screen app ki tarah kaam karta hai — 100% free aur safe!
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 text-xs font-semibold text-white"
            >
              <Download className="w-3.5 h-3.5" />
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
