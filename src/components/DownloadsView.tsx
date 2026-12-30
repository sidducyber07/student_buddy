import React, { useState } from 'react';
import { CheckCircle2, Download, Laptop, Monitor, Smartphone, Terminal } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

const CAPACITOR_CONFIG = `{
  "appId": "app.prepcard.student",
  "appName": "PrepCard",
  "webDir": "dist",
  "bundledWebRuntime": false,
  "server": {
    "androidScheme": "https"
  }
}
`;

const TAURI_CONFIG = `{
  "$schema": "https://schema.tauri.app/config/2",
  "productName": "PrepCard",
  "version": "1.0.0",
  "identifier": "app.prepcard.desktop",
  "build": {
    "beforeBuildCommand": "npm run build",
    "frontendDist": "../dist"
  },
  "bundle": {
    "active": true,
    "targets": ["dmg", "app", "deb", "rpm", "appimage"]
  }
}
`;

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const DownloadsView: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, platformLabel, install } = usePWAInstall();
  const [showIOSModal, setShowIOSModal] = useState(false);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
          Android, iOS, macOS & Linux apps
        </h2>
        <p className="text-sm text-slate-500 mt-1">
          PrepCard ships as an installable Progressive Web App across all four platforms today, plus ready-to-compile native packaging blueprints for store binaries.
        </p>
      </div>

      {/* Live Install Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 mb-1">Detected platform: <span className="capitalize font-medium text-slate-800">{platformLabel}</span></p>
          <h3 className="text-base font-semibold text-slate-900">
            {isInstalled
              ? 'PrepCard is already installed on this device'
              : 'Install PrepCard directly as a standalone app'}
          </h3>
          <p className="text-xs text-slate-600 mt-1 max-w-xl">
            Works offline with cached exam drafts, service-worker assets, and full standalone windowing (no browser chrome) on Android, iOS, macOS, and Linux desktops.
          </p>
        </div>
        <div className="shrink-0">
          {isInstalled ? (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              Installed
            </span>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={install}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-900 text-white text-sm font-medium hover:bg-indigo-800 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              Install PrepCard
            </button>
          ) : isIOS ? (
            <button
              type="button"
              onClick={() => setShowIOSModal(true)}
              className="px-4 py-2.5 rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-900 text-sm font-medium hover:bg-indigo-100 cursor-pointer whitespace-nowrap"
            >
              iOS Safari install steps
            </button>
          ) : (
            <span className="text-xs text-slate-500">Use your browser’s Install App icon in the address bar</span>
          )}
        </div>
      </section>

      {/* Platform Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <article className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <Smartphone className="w-5 h-5 text-indigo-800" aria-hidden="true" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">Android</h3>
              <p className="text-xs text-slate-500">PWA install + Capacitor APK / AAB packaging</p>
            </div>
          </div>
          <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
            <li>Instant install: Open PrepCard in Chrome on Android and tap <strong>Install PrepCard</strong>.</li>
            <li>Native APK/AAB: Build with the downloadable Capacitor config in the project root:</li>
          </ol>
          <pre className="rounded-lg bg-slate-900 text-slate-100 p-3 text-[11px] font-mono overflow-x-auto">
{`npm run build
npx cap add android
npx cap sync android
npx cap open android`}
          </pre>
          <button
            type="button"
            onClick={() => downloadTextFile('capacitor.config.json', CAPACITOR_CONFIG)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:text-indigo-900 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download capacitor.config.json
          </button>
        </article>

        <article className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <Smartphone className="w-5 h-5 text-indigo-800" aria-hidden="true" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">iOS (iPhone & iPad)</h3>
              <p className="text-xs text-slate-500">Home Screen Web App + Capacitor Xcode IPA</p>
            </div>
          </div>
          <ol className="text-xs text-slate-600 space-y-1.5 list-decimal list-inside leading-relaxed">
            <li>Instant install: Open in Safari → tap <strong>Share</strong> → <strong>Add to Home Screen</strong> (uses bundled 180×180 PNG icon).</li>
            <li>App Store IPA (requires macOS + Xcode):</li>
          </ol>
          <pre className="rounded-lg bg-slate-900 text-slate-100 p-3 text-[11px] font-mono overflow-x-auto">
{`npm run build
npx cap add ios
npx cap sync ios
npx cap open ios`}
          </pre>
          <button
            type="button"
            onClick={() => setShowIOSModal(true)}
            className="text-xs font-medium text-indigo-700 hover:text-indigo-900 cursor-pointer"
          >
            Open iOS installation guide →
          </button>
        </article>

        <article className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <Laptop className="w-5 h-5 text-indigo-800" aria-hidden="true" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">macOS (.dmg / .app)</h3>
              <p className="text-xs text-slate-500">Safari/Chrome Web App + Tauri 2 native bundle</p>
            </div>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Add directly to your macOS Dock from Safari (<em>File → Add to Dock</em>) or Chrome. To build a signed native Apple Silicon/Intel <code className="font-mono">.dmg</code> bundle locally:
          </p>
          <pre className="rounded-lg bg-slate-900 text-slate-100 p-3 text-[11px] font-mono overflow-x-auto">
{`npm install -D @tauri-apps/cli
npx tauri build --target universal-apple-darwin`}
          </pre>
          <button
            type="button"
            onClick={() => downloadTextFile('tauri.conf.json', TAURI_CONFIG)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:text-indigo-900 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Download tauri.conf.json
          </button>
        </article>

        <article className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <Terminal className="w-5 h-5 text-indigo-800" aria-hidden="true" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">Linux (.AppImage / .deb / .rpm)</h3>
              <p className="text-xs text-slate-500">Chromium PWA + Tauri Linux desktop packages</p>
            </div>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Install via Chrome/Brave/Edge on Ubuntu, Fedora, Arch, or Debian for an isolated desktop launcher. To compile native <code className="font-mono">.AppImage</code>, <code className="font-mono">.deb</code>, and <code className="font-mono">.rpm</code> installers:
          </p>
          <pre className="rounded-lg bg-slate-900 text-slate-100 p-3 text-[11px] font-mono overflow-x-auto">
{`npx tauri build --bundles deb,rpm,appimage`}
          </pre>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => downloadTextFile('tauri.conf.json', TAURI_CONFIG)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-700 hover:text-indigo-900 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download tauri.conf.json
            </button>
          </div>
        </article>
      </div>

      <div className="flex items-start gap-3 bg-slate-100 border border-slate-200 rounded-xl p-4 text-xs text-slate-700">
        <Monitor className="w-4 h-4 shrink-0 mt-0.5 text-slate-500" aria-hidden="true" />
        <p className="leading-relaxed">
          Compiled store binaries (<code className="font-mono">.apk</code>, <code className="font-mono">.ipa</code>, <code className="font-mono">.dmg</code>, <code className="font-mono">.AppImage</code>) require the respective platform SDKs (Android Studio, Xcode on macOS, or Rust/Tauri toolchain on Linux) and signing certificates, so they cannot be compiled inside this browser sandbox. The bundled configs above (<code className="font-mono">capacitor.config.json</code> and <code className="font-mono">tauri.conf.json</code>) are also included in the repository root for immediate builds.
        </p>
      </div>

      {showIOSModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/40 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">Install PrepCard on iPhone / iPad</h3>
            <ol className="text-sm text-slate-600 space-y-2 list-decimal list-inside">
              <li>Open this PrepCard URL in <strong>Safari</strong>.</li>
              <li>Tap the <strong>Share</strong> icon in the toolbar.</li>
              <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
              <li>Tap <strong>Add</strong> to launch PrepCard full screen.</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSModal(false)}
              className="w-full py-2 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
