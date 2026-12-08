import React, { useMemo, useState } from 'react';
import { Loader2, Network, Play } from 'lucide-react';
import { apiRequest } from '../lib/api';
import {
  saveOrchestrationRun,
  type MemoryItemDoc,
  type OrchestrationRunDoc,
  type SpecialistAgentDoc,
} from '../lib/firestoreStore';
import { SamCharacter } from '../components/SamCharacter';
import { MarkdownBlock } from '../components/MarkdownBlock';
import type { OrchestrationResult } from '../shared/schemas';

interface OrchestratorViewProps {
  uid: string;
  agents: SpecialistAgentDoc[];
  memories: MemoryItemDoc[];
  orchestrations: OrchestrationRunDoc[];
}

const BUILTIN_SPECIALISTS = [
  {
    id: 'builtin-architect',
    name: 'Atlas Architect',
    role: 'Systems & Software Architect',
    systemPrompt:
      'You are a Principal Systems Architect. Design resilient module boundaries, data flows, scalability strategies, and trade-offs.',
  },
  {
    id: 'builtin-security',
    name: 'Vanguard Security',
    role: 'Application & Data Security Lead',
    systemPrompt:
      'You are a Security Engineer. Identify threat vectors, authentication gaps, input validation rules, and least-privilege controls.',
  },
  {
    id: 'builtin-product',
    name: 'Nova Strategist',
    role: 'Product & UX Strategist',
    systemPrompt:
      'You are a Product Strategist. Clarify user journeys, prioritization, MVP scope, edge-case UX, and measurable success criteria.',
  },
  {
    id: 'builtin-qa',
    name: 'Vector QA',
    role: 'Verification & Reliability Engineer',
    systemPrompt:
      'You are a Reliability & QA Lead. Define test matrices, failure-mode recovery, observability, and acceptance assertions.',
  },
];

export const OrchestratorView: React.FC<OrchestratorViewProps> = ({
  uid,
  agents,
  memories,
  orchestrations,
}) => {
  const roster = useMemo(
    () => [
      ...BUILTIN_SPECIALISTS,
      ...agents.map((a) => ({
        id: a.id,
        name: a.name,
        role: a.role,
        systemPrompt: a.systemPrompt,
      })),
    ],
    [agents],
  );

  const [selectedIds, setSelectedIds] = useState<string[]>([
    'builtin-architect',
    'builtin-security',
    'builtin-product',
  ]);
  const [goal, setGoal] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OrchestrationResult | null>(null);

  const toggleAgent = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 2 ? prev.filter((item) => item !== id) : prev;
      }
      if (prev.length >= 5) return prev;
      return [...prev, id];
    });
  };

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (goal.trim().length < 5 || selectedIds.length < 2 || running) return;

    setRunning(true);
    setError(null);
    setResult(null);

    try {
      const selectedAgents = roster
        .filter((r) => selectedIds.includes(r.id))
        .map(({ name, role, systemPrompt }) => ({ name, role, systemPrompt }));

      const activeMem = memories
        .filter((m) => m.active)
        .map((m) => `[${m.category}] ${m.content}`);

      const res = await apiRequest<OrchestrationResult>('/api/orchestrator/run', {
        goal: goal.trim(),
        agents: selectedAgents,
        memories: activeMem,
      });

      setResult(res);
      await saveOrchestrationRun(uid, {
        goal: goal.trim(),
        agentNames: selectedAgents.map((a) => a.name),
        finalSynthesis: res.finalSynthesis,
        status: 'completed',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Orchestration run failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">
            Multi-Agent Orchestrator
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Decompose complex goals across 2–5 specialist agents running in parallel, then
            synthesize an integrated executive deliverable.
          </p>
        </div>
        <SamCharacter
          state={running ? 'orchestrating' : 'idle'}
          size="sm"
          ariaLabel="Orchestrator Core"
        />
      </div>

      <form
        onSubmit={handleRun}
        className="p-5 rounded-xl bg-[#0C1220] border border-slate-800/80 space-y-5"
      >
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-slate-400">
              Select 2–5 Collaborating Agents ({selectedIds.length} selected)
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {roster.map((agent) => {
              const active = selectedIds.includes(agent.id);
              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => toggleAgent(agent.id)}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-cyan-500/10 border-cyan-500/40 text-white'
                      : 'bg-[#060911] border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="text-sm font-medium truncate">{agent.name}</div>
                  <div className="text-xs text-slate-400 truncate mt-0.5">{agent.role}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1.5" htmlFor="orch-goal">
            Mission Objective
          </label>
          <textarea
            id="orch-goal"
            rows={3}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="e.g., Design a multi-tenant AI voice customer support architecture with strict data isolation, latency budgets, and automated QA benchmarks."
            className="w-full px-3.5 py-2.5 rounded-lg bg-[#060911] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={running || goal.trim().length < 5 || selectedIds.length < 2}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white text-sm font-medium transition-colors disabled:opacity-50 cursor-pointer"
        >
          {running ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Orchestrating Agents...</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4" />
              <span>Run Multi-Agent Collaboration</span>
            </>
          )}
        </button>
      </form>

      {result && (
        <div className="space-y-6">
          <div className="p-5 rounded-xl bg-[#0C1220] border border-slate-800/80 space-y-2">
            <div className="text-xs font-medium text-cyan-300">Coordinator Decomposition</div>
            <MarkdownBlock content={result.coordinatorPlan} />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {result.agentTurns.map((turn, idx) => (
              <div
                key={`${turn.agentName}-${idx}`}
                className="p-5 rounded-xl bg-[#0C1220] border border-slate-800/80 space-y-3"
              >
                <div className="flex items-start justify-between gap-2 border-b border-slate-800/80 pb-3">
                  <div>
                    <div className="font-medium text-white text-sm">{turn.agentName}</div>
                    <div className="text-xs text-slate-400">{turn.role}</div>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {(turn.durationMs / 1000).toFixed(2)}s
                  </span>
                </div>
                <div className="text-xs text-cyan-300">Task: {turn.assignedTask}</div>
                <MarkdownBlock content={turn.output} />
              </div>
            ))}
          </div>

          <div className="p-6 rounded-xl bg-[#090E1A] border border-cyan-500/35 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-cyan-300">
              <Network className="w-4 h-4" />
              <span>Executive Synthesis</span>
            </div>
            <MarkdownBlock content={result.finalSynthesis} />
          </div>
        </div>
      )}

      {orchestrations.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display text-base font-semibold text-white">
            Saved Orchestration Runs ({orchestrations.length})
          </h2>
          <div className="divide-y divide-slate-800/80 border border-slate-800/80 rounded-xl bg-[#0C1220]">
            {orchestrations.map((run) => (
              <details key={run.id} className="group p-4">
                <summary className="cursor-pointer list-none flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-100">{run.goal}</span>
                  <span className="text-xs text-slate-400">
                    {run.agentNames.join(' · ')}
                  </span>
                </summary>
                <div className="mt-4 pt-4 border-t border-slate-800/80">
                  <MarkdownBlock content={run.finalSynthesis} />
                </div>
              </details>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
