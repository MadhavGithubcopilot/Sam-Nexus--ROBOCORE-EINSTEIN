/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  Bot,
  BrainCircuit,
  Code2,
  LogOut,
  Menu,
  Mic,
  Network,
  Settings,
  X,
} from 'lucide-react';
import { auth } from './lib/firebase';
import {
  ensureUserSettings,
  subscribeAgents,
  subscribeConversations,
  subscribeMemories,
  subscribeOrchestrations,
  subscribeProjects,
  type ConversationDoc,
  type GeneratedAppProjectDoc,
  type MemoryItemDoc,
  type OrchestrationRunDoc,
  type SpecialistAgentDoc,
  type UserSettingsDoc,
} from './lib/firestoreStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { AssistantView } from './views/AssistantView';
import { MemoryView } from './views/MemoryView';
import { StudioView } from './views/StudioView';
import { OrchestratorView } from './views/OrchestratorView';
import { AppBuilderView } from './views/AppBuilderView';
import { SettingsView } from './views/SettingsView';

type ActiveTab = 'assistant' | 'memory' | 'studio' | 'orchestrator' | 'builder' | 'settings';

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'assistant', label: 'Assistant', icon: Mic },
  { id: 'memory', label: 'Memory Vault', icon: BrainCircuit },
  { id: 'studio', label: 'Creator Studio', icon: Bot },
  { id: 'orchestrator', label: 'Orchestrator', icon: Network },
  { id: 'builder', label: 'App Builder', icon: Code2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const EMBLEM_URL = '/src/assets/images/sam_nexus_emblem_1796654031522.jpg';

function NexusShell() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('assistant');
  const [selectedAgentId, setSelectedAgentId] = useState<string>('sam-core');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<UserSettingsDoc | null>(null);
  const [memories, setMemories] = useState<MemoryItemDoc[]>([]);
  const [agents, setAgents] = useState<SpecialistAgentDoc[]>([]);
  const [conversations, setConversations] = useState<ConversationDoc[]>([]);
  const [orchestrations, setOrchestrations] = useState<OrchestrationRunDoc[]>([]);
  const [projects, setProjects] = useState<GeneratedAppProjectDoc[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!authReady || !user) {
      setSettings(null);
      setMemories([]);
      setAgents([]);
      setConversations([]);
      setOrchestrations([]);
      setProjects([]);
      return;
    }

    let cancelled = false;
    const uid = user.uid;

    ensureUserSettings(uid, user.displayName || 'Nexus User')
      .then((loaded) => {
        if (!cancelled) setSettings(loaded);
      })
      .catch((err) => {
        if (!cancelled) setSyncError(err instanceof Error ? err.message : 'Failed to initialize settings.');
      });

    const unsubMem = subscribeMemories(uid, setMemories, (e) => setSyncError(e.message));
    const unsubAgents = subscribeAgents(uid, setAgents, (e) => setSyncError(e.message));
    const unsubConv = subscribeConversations(uid, setConversations, (e) => setSyncError(e.message));
    const unsubOrch = subscribeOrchestrations(uid, setOrchestrations, (e) => setSyncError(e.message));
    const unsubProj = subscribeProjects(uid, setProjects, (e) => setSyncError(e.message));

    return () => {
      cancelled = true;
      unsubMem();
      unsubAgents();
      unsubConv();
      unsubOrch();
      unsubProj();
    };
  }, [authReady, user]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#060911] flex items-center justify-center text-sm text-slate-400">
        Initializing SAM NEXUS...
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  const effectiveSettings: UserSettingsDoc = settings ?? {
    ownerId: user.uid,
    displayName: user.displayName || 'Nexus User',
    voiceName: 'Zephyr',
    autoSpeak: true,
    memoryEnabled: true,
    responseStyle: 'balanced',
  };

  return (
    <div className="min-h-screen bg-[#060911] text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 border-r border-slate-800/80 bg-[#080C16] p-5 justify-between">
        <div className="space-y-8">
          <div className="flex items-center gap-3">
            <img
              src={EMBLEM_URL}
              alt="SAM NEXUS core"
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-cover border border-cyan-500/30 bg-[#0C1220]"
            />
            <span className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap">
              SAM NEXUS
            </span>
          </div>

          <nav className="space-y-1" aria-label="Primary workspace navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40 border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-4 pt-6 border-t border-slate-800/80">
          <div className="text-xs space-y-0.5">
            <div className="font-medium text-slate-200 truncate">
              {effectiveSettings.displayName}
            </div>
            <div className="text-slate-500 truncate">{user.email}</div>
          </div>

          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-slate-800 text-xs font-medium text-slate-300 hover:text-white hover:border-slate-700 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>

          <p className="text-[11px] text-slate-500 leading-snug">
            MADE BY ROBOCORE EINSTEIN · FOUNDER MADHAV
          </p>
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#080C16]/95 backdrop-blur border-b border-slate-800/80 px-4 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <img
            src={EMBLEM_URL}
            alt="SAM NEXUS core"
            referrerPolicy="no-referrer"
            className="w-7 h-7 rounded-md object-cover border border-cyan-500/30 bg-[#0C1220]"
          />
          <span className="font-display text-base font-semibold text-white">
            SAM NEXUS
          </span>
        </div>

        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
          className="p-2 rounded-lg bg-[#0C1220] border border-slate-800 text-slate-200 min-w-[44px] min-h-[44px] flex items-center justify-center cursor-pointer"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </header>

      {/* Mobile Slide-Down Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-x-0 top-[69px] bottom-0 z-20 bg-[#060911]/95 backdrop-blur p-4 flex flex-col justify-between">
          <nav className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-300 hover:bg-slate-800/40'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-slate-800 space-y-3">
            <div className="text-xs text-slate-400">
              {effectiveSettings.displayName} · {user.email}
            </div>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-slate-800 text-sm text-slate-200"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
            <div className="text-[11px] text-slate-500 text-center">
              MADE BY ROBOCORE EINSTEIN · FOUNDER MADHAV
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 overflow-y-auto">
        {syncError && (
          <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center justify-between gap-2">
            <span>{syncError}</span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="text-red-300 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {activeTab === 'assistant' && (
          <AssistantView
            uid={user.uid}
            settings={effectiveSettings}
            memories={memories}
            agents={agents}
            conversations={conversations}
            selectedAgentId={selectedAgentId}
            onSelectAgentId={setSelectedAgentId}
            onNavigateTab={setActiveTab}
          />
        )}
        {activeTab === 'memory' && (
          <MemoryView
            uid={user.uid}
            memories={memories}
            memoryEnabled={effectiveSettings.memoryEnabled}
          />
        )}
        {activeTab === 'studio' && (
          <StudioView
            uid={user.uid}
            agents={agents}
            onOpenInAssistant={(agentId) => {
              setSelectedAgentId(agentId);
              setActiveTab('assistant');
            }}
          />
        )}
        {activeTab === 'orchestrator' && (
          <OrchestratorView
            uid={user.uid}
            agents={agents}
            memories={memories}
            orchestrations={orchestrations}
          />
        )}
        {activeTab === 'builder' && (
          <AppBuilderView uid={user.uid} projects={projects} />
        )}
        {activeTab === 'settings' && (
          <SettingsView
            uid={user.uid}
            email={user.email || ''}
            settings={effectiveSettings}
          />
        )}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <NexusShell />
    </ErrorBoundary>
  );
}
