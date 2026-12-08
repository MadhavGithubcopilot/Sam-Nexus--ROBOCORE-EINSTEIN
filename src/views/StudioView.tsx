import React, { useState } from 'react';
import { Bot, Check, Loader2, Sparkles, Trash2 } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  createSpecialistAgent,
  deleteSpecialistAgent,
  type SpecialistAgentDoc,
} from '../lib/firestoreStore';
import {
  VOICE_NAMES,
  type GeneratedAgentBlueprint,
  type VoiceName,
} from '../shared/schemas';

interface StudioViewProps {
  uid: string;
  agents: SpecialistAgentDoc[];
  onOpenInAssistant: (agentId: string) => void;
}

const STUDIO_PRESETS = [
  {
    label: 'Robotics Architect',
    prompt:
      'A principal robotics and embedded systems architect who reviews C++ firmware, real-time control loops, sensor fusion, and safety checklists.',
  },
  {
    label: 'Full-Stack Reviewer',
    prompt:
      'A senior TypeScript and Node.js security and architecture engineer who audits API routes, database rules, and performance bottlenecks.',
  },
  {
    label: 'Voice Tutor',
    prompt:
      'An encouraging STEM and AI mentor who explains complex algorithms clearly in bite-sized voice-friendly steps with concrete examples.',
  },
];

export const StudioView: React.FC<StudioViewProps> = ({
  uid,
  agents,
  onOpenInAssistant,
}) => {
  const [description, setDescription] = useState('');
  const [preferredVoice, setPreferredVoice] = useState<VoiceName>('Zephyr');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<GeneratedAgentBlueprint | null>(null);

  const handleSynthesize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (description.trim().length < 10 || generating) return;
    setError(null);
    setGenerating(true);
    try {
      const blueprint = await apiRequest<GeneratedAgentBlueprint>(
        '/api/studio/create-agent',
        {
          description: description.trim(),
          preferredVoice,
        },
      );
      setDraft(blueprint);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to synthesize specialist agent.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveAgent = async () => {
    if (!draft || saving) return;
    setSaving(true);
    setError(null);
    try {
      await createSpecialistAgent(uid, draft);
      setDraft(null);
      setDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save agent.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      <div className="border-b border-slate-800/80 pb-5">
        <h1 className="font-display text-2xl font-semibold text-white">
          AI Creator Studio
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Describe a specialist AI assistant in plain language. SAM NEXUS generates its system
          instructions, domain boundaries, capabilities, and voice profile.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Blueprint Generator */}
        <form
          onSubmit={handleSynthesize}
          className="lg:col-span-5 p-5 rounded-xl bg-[#0C1220] border border-slate-800/80 space-y-4 h-fit"
        >
          <h2 className="font-display text-base font-semibold text-white">
            Create Specialist Blueprint
          </h2>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5" htmlFor="studio-desc">
              Natural-Language Description
            </label>
            <textarea
              id="studio-desc"
              rows={5}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., A principal robotics and embedded systems architect who reviews C++ firmware, real-time control loops, and power budgets with concise safety checklists."
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#060911] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {STUDIO_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setDescription(preset.prompt)}
                  className="px-2.5 py-1 rounded bg-[#060911] border border-slate-800 hover:border-cyan-500/40 text-[11px] text-slate-300 hover:text-cyan-300 transition-colors cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5" htmlFor="studio-voice">
              Assigned Voice
            </label>
            <select
              id="studio-voice"
              value={preferredVoice}
              onChange={(e) => setPreferredVoice(e.target.value as VoiceName)}
              className="w-full px-3 py-2.5 rounded-lg bg-[#060911] border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
            >
              {VOICE_NAMES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={generating || description.trim().length < 10}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Synthesizing Blueprint...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Generate Specialist Agent</span>
              </>
            )}
          </button>
        </form>

        {/* Preview & Edit Draft OR Saved Agents */}
        <div className="lg:col-span-7 space-y-6">
          {draft && (
            <div className="p-5 rounded-xl bg-[#090E1A] border border-cyan-500/40 space-y-4">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display text-base font-semibold text-cyan-300">
                  Generated Blueprint Preview
                </h2>
                <button
                  type="button"
                  onClick={() => setDraft(null)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Discard
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Name</label>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#060911] border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Domain</label>
                  <input
                    type="text"
                    value={draft.domain}
                    onChange={(e) => setDraft({ ...draft, domain: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#060911] border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Role</label>
                <input
                  type="text"
                  value={draft.role}
                  onChange={(e) => setDraft({ ...draft, role: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#060911] border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">System Instructions</label>
                <textarea
                  rows={5}
                  value={draft.systemPrompt}
                  onChange={(e) => setDraft({ ...draft, systemPrompt: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#060911] border border-slate-800 text-xs font-mono text-slate-200 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="text-xs text-slate-400">
                Capabilities: {draft.capabilities.join(' · ')}
              </div>

              <button
                type="button"
                onClick={handleSaveAgent}
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-sm font-medium transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'Saving...' : 'Save to Studio Library'}</span>
              </button>
            </div>
          )}

          <div className="space-y-3">
            <h2 className="font-display text-base font-semibold text-white">
              Your Specialist Agents ({agents.length})
            </h2>

            {agents.length === 0 ? (
              <div className="p-8 rounded-xl bg-[#0C1220] border border-slate-800/80 text-center text-sm text-slate-500">
                No custom specialist agents saved yet. Describe one on the left to build your roster.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {agents.map((agent) => (
                  <div
                    key={agent.id}
                    className="p-4 rounded-xl bg-[#0C1220] border border-slate-800/80 flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className="p-2 rounded-lg bg-blue-600/15 border border-blue-500/30 text-cyan-300 shrink-0">
                          <Bot className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-medium text-white text-sm">{agent.name}</div>
                          <div className="text-xs text-slate-400">
                            {agent.role} · {agent.domain} · Voice: {agent.voiceName}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenInAssistant(agent.id)}
                          className="px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/20 text-xs font-medium cursor-pointer"
                        >
                          Use in Chat
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteSpecialistAgent(uid, agent.id)}
                          aria-label={`Delete ${agent.name}`}
                          className="p-1.5 text-slate-400 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-slate-300 line-clamp-2">{agent.systemPrompt}</p>
                    <div className="text-xs text-slate-500">
                      {agent.capabilities.join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
