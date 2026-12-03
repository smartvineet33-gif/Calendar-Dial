import React, { useState } from 'react';
import { Check, Copy, Cpu, Database, FileCode2, Smartphone } from 'lucide-react';
import {
  CORE_CODE_ARTIFACTS,
  ROOM_SCHEMA_KOTLIN,
  SCHEMA_TABLES,
  TECH_STACK_DECISION,
  WIREFRAME_SPECS,
} from '../data/architectureArtifacts';

function useClipboardCopy() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 1800);
  };

  return { copiedId, copy };
}

export const UserFlowsView: React.FC<{
  onJumpToPrototype: () => void;
}> = ({ onJumpToPrototype }) => {
  const [selectedWireframeId, setSelectedWireframeId] = useState(
    WIREFRAME_SPECS[0].id
  );
  const activeSpec =
    WIREFRAME_SPECS.find((w) => w.id === selectedWireframeId) ??
    WIREFRAME_SPECS[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Architecture & Tech Stack Decision */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-blue-700">
            <Cpu className="w-5 h-5" />
            <h2 className="text-base font-bold text-slate-900">
              Recommended Tech Stack & OS Architecture
            </h2>
          </div>
          <p className="text-sm font-semibold text-slate-900">
            {TECH_STACK_DECISION.recommended}
          </p>
          <p className="text-xs text-slate-500">
            Cross-platform alternative: {TECH_STACK_DECISION.alternative}
          </p>
          <ul className="space-y-2 pt-1">
            {TECH_STACK_DECISION.rationale.map((line, i) => (
              <li
                key={i}
                className="text-sm text-slate-700 leading-relaxed flex items-start gap-2.5"
              >
                <span className="font-mono text-xs text-slate-400 mt-1">
                  0{i + 1}.
                </span>
                <span>{line}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-5 bg-slate-900 text-white rounded-2xl p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-amber-300">
              <Smartphone className="w-5 h-5" />
              <h3 className="text-base font-bold text-white">
                iOS OS Restriction & Fallback Plan
              </h3>
            </div>
            <ul className="space-y-2.5">
              {TECH_STACK_DECISION.iosConstraints.map((item, idx) => (
                <li
                  key={idx}
                  className="text-xs text-slate-200 leading-relaxed"
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <button
            type="button"
            onClick={onJumpToPrototype}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white text-slate-900 text-xs font-semibold hover:bg-slate-100 transition-colors self-start"
          >
            Test Both Modes in Live Prototype
          </button>
        </div>
      </section>

      {/* 6-Screen User Flow & Wireframe Structure */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            User Flow & 6-Screen Wireframe Structure
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            End-to-end journey from exact alarm trigger to floating in-call notes
            and post-call CRM logging.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 space-y-2">
            {WIREFRAME_SPECS.map((wf) => {
              const selected = wf.id === activeSpec.id;
              return (
                <button
                  key={wf.id}
                  type="button"
                  onClick={() => setSelectedWireframeId(wf.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-colors ${
                    selected
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-900 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <p className="text-sm font-bold">{wf.title}</p>
                  <p
                    className={`text-xs mt-1 ${
                      selected ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {wf.trigger}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div>
              <p className="text-xs font-semibold text-blue-700">
                Trigger: {activeSpec.trigger}
              </p>
              <h3 className="text-xl font-bold text-slate-900 mt-1">
                {activeSpec.title}
              </h3>
              <p className="text-sm text-slate-700 mt-2 leading-relaxed">
                {activeSpec.primaryGoal}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                <h4 className="text-xs font-bold text-slate-900">
                  Android Native Execution
                </h4>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {activeSpec.androidBehavior}
                </p>
              </div>
              <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                <h4 className="text-xs font-bold text-amber-950">
                  iOS Compliant Fallback
                </h4>
                <p className="text-xs text-amber-900 leading-relaxed">
                  {activeSpec.iosFallback}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-bold text-slate-900 mb-2">
                Wireframe Component Hierarchy
              </h4>
              <ul className="space-y-2">
                {activeSpec.keyElements.map((el, idx) => (
                  <li
                    key={idx}
                    className="text-sm text-slate-700 flex items-start gap-2.5 py-1.5 border-b border-slate-100 last:border-b-0"
                  >
                    <span className="font-mono text-xs text-slate-400 mt-0.5">
                      0{idx + 1}
                    </span>
                    <span>{el}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export const DbSchemaView: React.FC = () => {
  const { copiedId, copy } = useClipboardCopy();
  const [selectedTable, setSelectedTable] = useState(SCHEMA_TABLES[0].name);
  const activeTable =
    SCHEMA_TABLES.find((t) => t.name === selectedTable) ?? SCHEMA_TABLES[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-blue-700">
            <Database className="w-5 h-5" />
            <span className="text-xs font-semibold">
              Local Persistence · SQLite / Android Room / Isar
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 mt-1">
            Relational Database Schema
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 bg-slate-200/70 rounded-xl">
          {SCHEMA_TABLES.map((tbl) => (
            <button
              key={tbl.name}
              type="button"
              onClick={() => setSelectedTable(tbl.name)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors ${
                selectedTable === tbl.name
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tbl.name}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold font-mono text-slate-900">
              {activeTable.name}
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {activeTable.purpose}
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {activeTable.columns.length} columns
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="py-3 px-6">Column</th>
                <th className="py-3 px-4">SQLite Type</th>
                <th className="py-3 px-4">Constraints / Index</th>
                <th className="py-3 px-6">Purpose</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {activeTable.columns.map((col) => (
                <tr key={col.name} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-mono font-semibold text-slate-900">
                    {col.name}
                  </td>
                  <td className="py-3 px-4 font-mono text-blue-800">
                    {col.type}
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-600">
                    {col.constraints}
                  </td>
                  <td className="py-3 px-6 text-slate-700">{col.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-800 flex items-center justify-between">
          <span className="text-xs font-mono text-slate-300">
            ReminderEntities.kt (Android Room)
          </span>
          <button
            type="button"
            onClick={() => copy('room-kt', ROOM_SCHEMA_KOTLIN)}
            className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 flex items-center gap-1.5"
          >
            {copiedId === 'room-kt' ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Kotlin
              </>
            )}
          </button>
        </div>
        <pre className="p-5 text-xs font-mono text-slate-100 overflow-x-auto leading-relaxed">
          <code>{ROOM_SCHEMA_KOTLIN}</code>
        </pre>
      </div>
    </div>
  );
};

export const NativeCodeView: React.FC = () => {
  const { copiedId, copy } = useClipboardCopy();
  const [selectedId, setSelectedId] = useState(CORE_CODE_ARTIFACTS[0].id);
  const artifact =
    CORE_CODE_ARTIFACTS.find((a) => a.id === selectedId) ??
    CORE_CODE_ARTIFACTS[0];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-blue-700">
            <FileCode2 className="w-5 h-5" />
            <span className="text-xs font-semibold">
              Production Native Implementation
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 mt-1">
            AlarmManager, Auto-Dialer Service & Snooze Fallback
          </h2>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 bg-slate-200/70 rounded-xl">
          {CORE_CODE_ARTIFACTS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono font-semibold transition-colors ${
                selectedId === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.filename}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-1.5">
        <p className="text-xs font-bold text-blue-950">
          Build Free Android APK &amp; iOS IPA for Closed-App Triggering
        </p>
        <p className="text-xs text-blue-900 leading-relaxed">
          This repository includes both <span className="font-mono">android-app/</span> (Kotlin <span className="font-mono">AlarmManager</span> APK via <span className="font-mono">build-android-apk.yml</span>) and <span className="font-mono">ios-app/</span> (Swift <span className="font-mono">UNUserNotificationCenter</span> unsigned <span className="font-mono">.ipa</span> via <span className="font-mono">build-ios-ipa.yml</span> for Sideloadly / AltStore). Push to GitHub and download either build artifact from the Actions tab.
        </p>
      </div>

      <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-mono font-semibold text-white">
              {artifact.filename}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">{artifact.summary}</p>
          </div>
          <button
            type="button"
            onClick={() => copy(artifact.id, artifact.code)}
            className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 flex items-center gap-1.5 self-start sm:self-auto shrink-0"
          >
            {copiedId === artifact.id ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy File
              </>
            )}
          </button>
        </div>

        <pre className="p-5 text-xs font-mono text-slate-100 overflow-x-auto leading-relaxed">
          <code>{artifact.code}</code>
        </pre>
      </div>
    </div>
  );
};
