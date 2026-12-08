import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, Mic, Layers, Cpu, Code2, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { SamCharacter } from './SamCharacter';

const BACKDROP_URL = '/src/assets/images/sam_nexus_backdrop_1796654032148.jpg';
const EMBLEM_URL = '/src/assets/images/sam_nexus_emblem_1796654031522.jpg';

export const AuthGate: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Google sign-in was cancelled or blocked.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060911] text-slate-100 flex flex-col justify-between relative overflow-hidden">
      {/* Subtle architectural backdrop with dark contrast scrim */}
      {!imgError && (
        <div className="absolute inset-0 pointer-events-none">
          <img
            src={BACKDROP_URL}
            alt="ROBOCORE EINSTEIN architectural research workspace"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover opacity-20"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#060911]/85 via-[#060911]/80 to-[#060911]" />
        </div>
      )}

      <header className="relative z-10 max-w-6xl w-full mx-auto px-6 py-6 flex items-center justify-between gap-8 border-b border-slate-800/70">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <img
            src={EMBLEM_URL}
            alt="SAM NEXUS optical core emblem"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover border border-cyan-500/30 bg-[#0C1220]"
          />
          <span className="font-display text-lg font-semibold tracking-tight text-white">
            SAM NEXUS
          </span>
        </div>
        <div className="hidden sm:flex items-center gap-4 text-xs text-slate-400 whitespace-nowrap">
          <span>Voice &amp; Multimodal</span>
          <span aria-hidden="true">·</span>
          <span>Creator Studio</span>
          <span aria-hidden="true">·</span>
          <span>Agent Orchestrator</span>
          <span aria-hidden="true">·</span>
          <span>App Builder</span>
        </div>
        <button
          type="button"
          onClick={handleSignIn}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
        >
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
      </header>

      <main className="relative z-10 max-w-6xl w-full mx-auto px-6 py-12 lg:py-20 grid lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-sm font-medium text-cyan-400 tracking-wide">
            ROBOCORE EINSTEIN · Voice-First AI Platform
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight text-white leading-[1.08] [text-wrap:balance]">
            One intelligence core for voice, memory, agents, and code.
          </h1>
          <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
            Speak naturally with real-time audio streaming, analyze images and documents,
            control your persistent memory, synthesize custom specialist assistants,
            orchestrate multi-agent workflows, and build full software projects.
          </p>

          {error && (
            <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-300">
              {error}
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={handleSignIn}
              disabled={loading}
              className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-medium text-sm transition-all shadow-lg shadow-cyan-500/15 disabled:opacity-60 cursor-pointer"
            >
              <span>{loading ? 'Connecting Account...' : 'Continue with Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <span className="text-xs text-slate-400">
              Isolated per-user workspace and server-side model execution
            </span>
          </div>

          <div className="pt-6 border-t border-slate-800/80 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-slate-300">
            <div className="flex items-start gap-3">
              <Mic className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
              <div>
                <div className="font-medium text-slate-100">Live Voice &amp; Speech</div>
                <div className="text-xs text-slate-400">Bidirectional audio streaming and neural speech synthesis</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Layers className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
              <div>
                <div className="font-medium text-slate-100">Creator &amp; Orchestrator</div>
                <div className="text-xs text-slate-400">Build custom agents and run multi-agent collaboration</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Code2 className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
              <div>
                <div className="font-medium text-slate-100">AI App Builder</div>
                <div className="text-xs text-slate-400">Generate, explain, test, and patch multi-file codebases</div>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
              <div>
                <div className="font-medium text-slate-100">User-Controlled Memory</div>
                <div className="text-xs text-slate-400">Inspect, toggle, edit, or delete every saved memory</div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col items-center justify-center p-8 rounded-2xl bg-[#0C1220]/90 border border-slate-800/80">
          <SamCharacter
            state="idle"
            size="lg"
            onClick={handleSignIn}
            ariaLabel="Sign in to activate SAM NEXUS"
          />
          <div className="mt-6 text-center space-y-1.5">
            <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
              <Cpu className="w-3.5 h-3.5 text-cyan-400" />
              <span>Articulated Robot Interface</span>
            </div>
            <p className="text-xs text-slate-500 max-w-xs">
              Sign in with Google to initialize your private memory vault, agents, and session history.
            </p>
          </div>
        </div>
      </main>

      <footer className="relative z-10 max-w-6xl w-full mx-auto px-6 py-5 border-t border-slate-800/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
        <span>MADE BY ROBOCORE EINSTEIN · FOUNDER MADHAV</span>
        <span>SAM NEXUS Platform</span>
      </footer>
    </div>
  );
};
