import React, { useEffect, useState } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import { updateUserSettings, type UserSettingsDoc } from '../lib/firestoreStore';
import {
  RESPONSE_STYLES,
  VOICE_NAMES,
  type ResponseStyle,
  type VoiceName,
} from '../shared/schemas';

interface SettingsViewProps {
  uid: string;
  email: string;
  settings: UserSettingsDoc;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ uid, email, settings }) => {
  const [displayName, setDisplayName] = useState(settings.displayName);
  const [voiceName, setVoiceName] = useState<VoiceName>(settings.voiceName);
  const [autoSpeak, setAutoSpeak] = useState(settings.autoSpeak);
  const [memoryEnabled, setMemoryEnabled] = useState(settings.memoryEnabled);
  const [responseStyle, setResponseStyle] = useState<ResponseStyle>(settings.responseStyle);
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    setDisplayName(settings.displayName);
    setVoiceName(settings.voiceName);
    setAutoSpeak(settings.autoSpeak);
    setMemoryEnabled(settings.memoryEnabled);
    setResponseStyle(settings.responseStyle);
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedBanner(false);
    try {
      await updateUserSettings(uid, {
        displayName: displayName.trim() || 'Nexus User',
        voiceName,
        autoSpeak,
        memoryEnabled,
        responseStyle,
      });
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <div className="border-b border-slate-800/80 pb-5">
        <h1 className="font-display text-2xl font-semibold text-white">
          Workspace Settings &amp; Architecture
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Configure voice behavior, memory injection, response style, and inspect platform
          capabilities.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="p-6 rounded-xl bg-[#0C1220] border border-slate-800/80 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1.5" htmlFor="set-name">
              Display Name
            </label>
            <input
              id="set-name"
              type="text"
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#060911] border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Authenticated Account
            </label>
            <div className="px-3.5 py-2.5 rounded-lg bg-[#060911] border border-slate-800/70 text-sm text-slate-400 truncate">
              {email}
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5" htmlFor="set-voice">
              Default Neural Voice
            </label>
            <select
              id="set-voice"
              value={voiceName}
              onChange={(e) => setVoiceName(e.target.value as VoiceName)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#060911] border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-500"
            >
              {VOICE_NAMES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5" htmlFor="set-style">
              Response Style
            </label>
            <select
              id="set-style"
              value={responseStyle}
              onChange={(e) => setResponseStyle(e.target.value as ResponseStyle)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#060911] border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-500"
            >
              {RESPONSE_STYLES.map((s) => (
                <option key={s} value={s}>
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-slate-800/80">
          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-white">Auto-Speak Assistant Replies</div>
              <div className="text-xs text-slate-400">
                Automatically synthesize and play WAV audio after each text reply.
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              className="w-4 h-4 accent-cyan-400"
            />
          </label>

          <label className="flex items-center justify-between gap-4 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-white">Persistent Memory Injection</div>
              <div className="text-xs text-slate-400">
                Include active Memory Vault entries in assistant and orchestrator prompts.
              </div>
            </div>
            <input
              type="checkbox"
              checked={memoryEnabled}
              onChange={(e) => setMemoryEnabled(e.target.checked)}
              className="w-4 h-4 accent-cyan-400"
            />
          </label>
        </div>

        <div className="flex items-center gap-4 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Preferences'}</span>
          </button>
          {savedBanner && (
            <span className="text-xs text-cyan-300">Preferences saved to your account.</span>
          )}
        </div>
      </form>

      {/* Honest Platform Architecture & Roadmap Disclosure */}
      <div className="p-6 rounded-xl bg-[#0C1220] border border-slate-800/80 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <ShieldCheck className="w-4 h-4 text-cyan-400" />
          <span>Platform Capabilities &amp; Technical Transparency</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs leading-relaxed">
          <div className="p-4 rounded-lg bg-[#060911] border border-slate-800 space-y-1.5">
            <div className="font-semibold text-cyan-300">Implemented in This Build</div>
            <p className="text-slate-400">
              Google Sign-In with verified Firestore per-user data isolation, server-side
              Gemini API orchestration, real-time WebSocket bidirectional audio streaming,
              push-to-transcribe speech input, neural WAV TTS, multimodal image/PDF/text analysis,
              Creator Studio, and multi-file App Builder.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-[#060911] border border-slate-800 space-y-1.5">
            <div className="font-semibold text-blue-300">External Model Dependencies</div>
            <p className="text-slate-400">
              All reasoning, live voice streaming, audio transcription, and TTS synthesis run
              through server-side Gemini model endpoints using your configured server secret
              (<span className="font-mono">GEMINI_API_KEY</span>) and per-user rate limiting.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-[#060911] border border-slate-800 space-y-1.5">
            <div className="font-semibold text-slate-200">Future Training &amp; Scale Stages</div>
            <p className="text-slate-400">
              Custom proprietary foundation model weights, bespoke voice-cloning fine-tuning, and
              isolated ephemeral cloud sandboxes for executing untrusted generated code require
              dedicated GPU training pipelines and container runners beyond this MVP.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
