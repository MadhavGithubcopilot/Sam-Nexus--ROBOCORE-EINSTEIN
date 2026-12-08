import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Camera,
  CameraOff,
  Check,
  Copy,
  FileText,
  Image as ImageIcon,
  Mic,
  MicOff,
  Monitor,
  Paperclip,
  PhoneOff,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SamCharacter, type SamVisualState } from '../components/SamCharacter';
import { MarkdownBlock } from '../components/MarkdownBlock';
import { apiRequest } from '../lib/api';
import {
  appendChatTurn,
  createConversation,
  createMemory,
  deleteConversation,
  subscribeMessages,
  type ChatMessageDoc,
  type ConversationDoc,
  type MemoryItemDoc,
  type SpecialistAgentDoc,
  type UserSettingsDoc,
} from '../lib/firestoreStore';
import { useLiveVoice } from '../hooks/useLiveVoice';
import { useVoiceRecorder } from '../hooks/useVoiceRecorder';
import type {
  AttachmentInput,
  ChatResponse,
  MemoryCategory,
  SamAction,
  WorkspaceTab,
} from '../shared/schemas';

interface AssistantViewProps {
  uid: string;
  settings: UserSettingsDoc;
  memories: MemoryItemDoc[];
  agents: SpecialistAgentDoc[];
  conversations: ConversationDoc[];
  selectedAgentId: string;
  onSelectAgentId: (id: string) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
}

interface PendingAttachment extends AttachmentInput {
  previewUrl?: string;
}

const STARTER_PROMPTS = [
  'Run a quick check and explain what you can do with voice, video, and code.',
  'Design a clean TypeScript + React architecture for a real-time robotics dashboard.',
  'Open App Builder so we can generate a complete project.',
];

const QUICK_GESTURES: Array<{ label: string; action: SamAction; note: string }> = [
  { label: 'Wave', action: 'greeting', note: 'Friendly wave' },
  { label: 'Present', action: 'presenting', note: 'Explaining concepts' },
  { label: 'Analyze', action: 'analyzing', note: 'Scanning telemetry' },
  { label: 'Celebrate', action: 'excited', note: 'Energized response' },
];

export const AssistantView: React.FC<AssistantViewProps> = ({
  uid,
  settings,
  memories,
  agents,
  conversations,
  selectedAgentId,
  onSelectAgentId,
  onNavigateTab,
}) => {
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageDoc[]>([]);
  const [inputText, setInputText] = useState('');
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isSpeakingTts, setIsSpeakingTts] = useState(false);
  const [ttsAudioLevel, setTtsAudioLevel] = useState(0);
  const [isReplyGestureActive, setIsReplyGestureActive] = useState(false);
  const [showRobotStage, setShowRobotStage] = useState(true);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [savingTranscript, setSavingTranscript] = useState(false);
  const [ttsAction, setTtsAction] = useState<{ expression: SamAction; note?: string }>({
    expression: 'calm',
  });
  const [error, setError] = useState<string | null>(null);
  const [retryPayload, setRetryPayload] = useState<{
    convId: string;
    body: Record<string, unknown>;
    agentName: string;
  } | null>(null);
  const [suggestedMemory, setSuggestedMemory] = useState<{
    category: MemoryCategory;
    content: string;
  } | null>(null);
  const [historySearch, setHistorySearch] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const userVideoRef = useRef<HTMLVideoElement | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const ttsCtxRef = useRef<AudioContext | null>(null);
  const ttsRafRef = useRef<number | null>(null);
  const replyGestureTimerRef = useRef<number | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const liveVoice = useLiveVoice({
    onNavigate: (tab) => onNavigateTab(tab),
    onSaveMemory: async (category, content) => {
      await createMemory(uid, { category, content });
    },
  });

  const recorder = useVoiceRecorder();

  const activeAgent = useMemo(() => {
    if (selectedAgentId === 'sam-core') {
      return {
        id: 'sam-core',
        name: 'SAM NEXUS',
        role: 'Primary Voice, Video & Multimodal Core',
        systemPrompt:
          'You are SAM NEXUS, the flagship voice-first multimodal AI assistant built by ROBOCORE EINSTEIN (Founder: Madhav).',
        voiceName: settings.voiceName,
      };
    }
    return (
      agents.find((a) => a.id === selectedAgentId) ?? {
        id: 'sam-core',
        name: 'SAM NEXUS',
        role: 'Primary Voice, Video & Multimodal Core',
        systemPrompt: '',
        voiceName: settings.voiceName,
      }
    );
  }, [agents, selectedAgentId, settings.voiceName]);

  const activeMemories = useMemo(
    () =>
      settings.memoryEnabled
        ? memories.filter((m) => m.active).map((m) => `[${m.category}] ${m.content}`)
        : [],
    [memories, settings.memoryEnabled],
  );

  useEffect(() => {
    if (!activeConvId && conversations.length > 0) {
      setActiveConvId(conversations[0].id);
    }
  }, [activeConvId, conversations]);

  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeMessages(
      uid,
      activeConvId,
      (items) => setMessages(items),
      (err) => setError(err.message),
    );
    return unsub;
  }, [uid, activeConvId]);

  useEffect(() => {
    if (userVideoRef.current) {
      userVideoRef.current.srcObject = liveVoice.videoStream;
    }
  }, [liveVoice.videoStream]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, liveVoice.transcripts.length]);

  const cleanupTtsMeter = () => {
    if (ttsRafRef.current !== null) {
      cancelAnimationFrame(ttsRafRef.current);
      ttsRafRef.current = null;
    }
    if (ttsCtxRef.current) {
      void ttsCtxRef.current.close().catch(() => {});
      ttsCtxRef.current = null;
    }
    setTtsAudioLevel(0);
  };

  useEffect(() => {
    return () => {
      if (replyGestureTimerRef.current) {
        window.clearTimeout(replyGestureTimerRef.current);
      }
      cleanupTtsMeter();
    };
  }, []);

  const triggerReplyGestureBurst = (expression: SamAction, note?: string) => {
    if (replyGestureTimerRef.current) {
      window.clearTimeout(replyGestureTimerRef.current);
    }
    setTtsAction({ expression, note });
    setIsReplyGestureActive(true);
    replyGestureTimerRef.current = window.setTimeout(() => {
      setIsReplyGestureActive(false);
    }, 2800);
  };

  const stopTtsPlayback = () => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    cleanupTtsMeter();
    setIsSpeakingTts(false);
    setIsReplyGestureActive(false);
    setTtsAction({ expression: 'calm' });
  };

  const speakText = async (
    text: string,
    action?: { expression: SamAction; speechStyle?: string },
    options?: { silentOnFail?: boolean },
  ) => {
    if (audioPlayerRef.current) {
      audioPlayerRef.current.pause();
      audioPlayerRef.current = null;
    }
    cleanupTtsMeter();
    try {
      setIsSpeakingTts(true);
      setTtsAction({
        expression: action?.expression ?? 'presenting',
        note: action?.speechStyle,
      });
      const data = await apiRequest<{ audioBase64: string; mimeType: string }>(
        '/api/assistant/tts',
        {
          text,
          voiceName: activeAgent.voiceName || settings.voiceName,
          style: action?.speechStyle,
        },
      );
      const audio = new Audio(`data:${data.mimeType};base64,${data.audioBase64}`);
      audioPlayerRef.current = audio;

      try {
        const AudioCtx = window.AudioContext;
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(audio);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        source.connect(analyser);
        analyser.connect(ctx.destination);
        ttsCtxRef.current = ctx;

        const bins = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          if (!audioPlayerRef.current || audioPlayerRef.current.paused) return;
          analyser.getByteFrequencyData(bins);
          let sum = 0;
          for (let i = 0; i < bins.length; i++) sum += bins[i];
          setTtsAudioLevel(Math.min(1, sum / bins.length / 85));
          ttsRafRef.current = requestAnimationFrame(tick);
        };
        audio.onplay = () => {
          void ctx.resume().catch(() => {});
          ttsRafRef.current = requestAnimationFrame(tick);
        };
      } catch {
        // Fallback amplitude handled by effectiveAudioLevel
      }

      audio.onended = () => {
        cleanupTtsMeter();
        setIsSpeakingTts(false);
        setTtsAction({ expression: 'calm' });
      };
      audio.onerror = () => {
        cleanupTtsMeter();
        setIsSpeakingTts(false);
        setTtsAction({ expression: 'calm' });
      };
      await audio.play();
    } catch (err) {
      cleanupTtsMeter();
      setIsSpeakingTts(false);
      if (!options?.silentOnFail) {
        setTtsAction({ expression: 'calm' });
        setError(err instanceof Error ? err.message : 'Speech playback failed.');
      }
    }
  };

  const handleStartLive = async (withCamera: boolean) => {
    if (
      liveVoice.status === 'connected' ||
      liveVoice.status === 'speaking' ||
      liveVoice.status === 'connecting'
    ) {
      liveVoice.disconnect();
      return;
    }
    stopTtsPlayback();
    const memorySuffix =
      activeMemories.length > 0
        ? `\n\nActive User Memories:\n${activeMemories.join('\n')}`
        : '';
    await liveVoice.connect({
      voiceName: activeAgent.voiceName || settings.voiceName,
      systemInstruction: `${activeAgent.systemPrompt}${memorySuffix}`,
      withCamera,
    });
  };

  const handleSnapFrameToChat = () => {
    const snap = liveVoice.captureSnapshot();
    if (!snap) {
      setError('Turn on your camera first to snap a frame into chat.');
      return;
    }
    setAttachments((prev) => [...prev.slice(0, 4), snap]);
  };

  const handleMicToggle = async () => {
    if (recorder.isRecording) {
      const transcript = await recorder.stopAndTranscribe();
      if (transcript) {
        setInputText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    } else {
      await recorder.startRecording();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 5 - attachments.length);
    for (const file of files) {
      if (file.size > 8 * 1024 * 1024) {
        setError(`File "${file.name}" exceeds the 8 MB limit.`);
        continue;
      }
      if (file.type.startsWith('image/') || file.type === 'application/pdf') {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || '').split(',')[1] || '');
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        setAttachments((prev) => [
          ...prev,
          {
            name: file.name,
            mimeType: file.type,
            dataBase64: base64,
            previewUrl: file.type.startsWith('image/') ? URL.createObjectURL(file) : undefined,
          },
        ]);
      } else {
        const text = await file.text();
        setAttachments((prev) => [
          ...prev,
          {
            name: file.name,
            mimeType: file.type || 'text/plain',
            textContent: text.slice(0, 120_000),
          },
        ]);
      }
    }
    e.target.value = '';
  };

  const handleNewConversation = async () => {
    setError(null);
    const id = await createConversation(uid, {
      title: 'New Session',
      agentId: activeAgent.id,
      agentName: activeAgent.name,
    });
    setActiveConvId(id);
  };

  const handleAssistantReplyActions = async (
    response: ChatResponse,
    convId: string,
    agentName: string,
  ) => {
    await appendChatTurn(uid, convId, {
      role: 'assistant',
      content: response.reply,
      agentName,
    });

    if (response.suggestedMemory) {
      setSuggestedMemory(response.suggestedMemory);
    }

    const expr = response.action?.expression ?? 'presenting';
    triggerReplyGestureBurst(expr, response.action?.speechStyle);

    if (response.action?.navigateTo && response.action.navigateTo !== 'assistant') {
      onNavigateTab(response.action.navigateTo);
    }

    if (settings.autoSpeak) {
      void speakText(
        response.reply,
        {
          expression: expr,
          speechStyle: response.action?.speechStyle,
        },
        { silentOnFail: true },
      );
    }
  };

  const handleSaveLiveTranscript = async () => {
    if (liveVoice.transcripts.length === 0 || savingTranscript) return;
    setSavingTranscript(true);
    setError(null);
    try {
      let convId = activeConvId;
      if (!convId) {
        convId = await createConversation(uid, {
          title: 'Live Video & Voice Session',
          agentId: activeAgent.id,
          agentName: activeAgent.name,
        });
        setActiveConvId(convId);
      }
      for (const line of liveVoice.transcripts) {
        const clean = line.text.trim();
        if (!clean) continue;
        await appendChatTurn(uid, convId, {
          role: line.speaker === 'user' ? 'user' : 'assistant',
          content: clean,
          agentName: activeAgent.name,
          titleIfFirst: clean.slice(0, 72),
        });
      }
      triggerReplyGestureBurst('nodding', 'Transcript saved to thread');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save live transcript.');
    } finally {
      setSavingTranscript(false);
    }
  };

  const handleSend = async (e?: React.FormEvent, overridePrompt?: string) => {
    e?.preventDefault();
    const trimmed = (overridePrompt ?? inputText).trim();
    const pendingFiles = overridePrompt ? [] : attachments;
    if (!trimmed && pendingFiles.length === 0) return;
    if (isSending) return;

    if (
      (liveVoice.status === 'connected' || liveVoice.status === 'speaking') &&
      pendingFiles.length === 0 &&
      trimmed &&
      liveVoice.sendText(trimmed)
    ) {
      setInputText('');
      triggerReplyGestureBurst('nodding', 'Sent to live call');
      return;
    }

    setError(null);
    setSuggestedMemory(null);
    setIsSending(true);

    try {
      let convId = activeConvId;
      if (!convId) {
        convId = await createConversation(uid, {
          title: trimmed.slice(0, 80) || 'Multimodal Session',
          agentId: activeAgent.id,
          agentName: activeAgent.name,
        });
        setActiveConvId(convId);
      }

      const outgoingMessage = trimmed || 'Please analyze the attached file(s).';
      const attachmentNames = pendingFiles.map((a) => a.name);
      const historyPayload = messages.slice(-16).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const cleanAttachments: AttachmentInput[] = pendingFiles.map(
        ({ name, mimeType, dataBase64, textContent }) => ({
          name,
          mimeType,
          dataBase64,
          textContent,
        }),
      );

      for (const att of pendingFiles) {
        if (att.previewUrl && att.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(att.previewUrl);
        }
      }

      if (!overridePrompt) {
        setInputText('');
        setAttachments([]);
      }

      await appendChatTurn(uid, convId, {
        role: 'user',
        content: outgoingMessage,
        agentName: activeAgent.name,
        attachmentNames,
        titleIfFirst: outgoingMessage.slice(0, 72),
      });

      const requestBody = {
        message: outgoingMessage,
        history: historyPayload,
        attachments: cleanAttachments,
        agentName: activeAgent.name,
        agentSystemPrompt: activeAgent.systemPrompt,
        memories: activeMemories,
        responseStyle: settings.responseStyle,
      };

      setRetryPayload({ convId, body: requestBody, agentName: activeAgent.name });

      const response = await apiRequest<ChatResponse>('/api/assistant/chat', requestBody);
      setRetryPayload(null);

      await handleAssistantReplyActions(response, convId, activeAgent.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setIsSending(false);
    }
  };

  const handleRetryLast = async () => {
    if (!retryPayload || isSending) return;
    setError(null);
    setIsSending(true);
    try {
      const response = await apiRequest<ChatResponse>('/api/assistant/chat', retryPayload.body);
      const targetConvId = retryPayload.convId;
      const targetAgentName = retryPayload.agentName;
      setRetryPayload(null);
      await handleAssistantReplyActions(response, targetConvId, targetAgentName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Retry failed.');
    } finally {
      setIsSending(false);
    }
  };

  const samVisualState: SamVisualState = useMemo(() => {
    if (liveVoice.status === 'speaking' || isSpeakingTts || isReplyGestureActive) return 'speaking';
    if (liveVoice.status === 'connected' || recorder.isRecording) return 'listening';
    if (isSending || recorder.isTranscribing || liveVoice.status === 'connecting') return 'thinking';
    return 'idle';
  }, [
    isReplyGestureActive,
    isSending,
    isSpeakingTts,
    liveVoice.status,
    recorder.isRecording,
    recorder.isTranscribing,
  ]);

  const effectiveAudioLevel =
    liveVoice.audioLevel > 0
      ? liveVoice.audioLevel
      : ttsAudioLevel > 0
        ? ttsAudioLevel
        : isSpeakingTts || isReplyGestureActive
          ? 0.55
          : 0;

  const isLiveActive =
    liveVoice.status === 'connected' ||
    liveVoice.status === 'speaking' ||
    liveVoice.status === 'connecting';

  const activeAction = isLiveActive ? liveVoice.currentAction : ttsAction;

  const filteredConversations = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.agentName.toLowerCase().includes(q) ||
        c.lastMessagePreview.toLowerCase().includes(q),
    );
  }, [conversations, historySearch]);

  const showVideoStage = isLiveActive || liveVoice.videoStream !== null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full min-h-[calc(100vh-8rem)]">
      {/* Left History & Specialist Rail */}
      <aside className="lg:col-span-3 flex flex-col bg-[#0C1220] border border-slate-800/80 rounded-xl p-4 gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-white">Conversations</h2>
          <button
            type="button"
            onClick={handleNewConversation}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs text-slate-400 block" htmlFor="agent-select">
            Active Assistant
          </label>
          <select
            id="agent-select"
            value={selectedAgentId}
            onChange={(e) => onSelectAgentId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-[#060911] border border-slate-800 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
          >
            <option value="sam-core">SAM NEXUS (Core)</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>
                {agent.name} — {agent.domain}
              </option>
            ))}
          </select>
        </div>

        <input
          type="search"
          value={historySearch}
          onChange={(e) => setHistorySearch(e.target.value)}
          placeholder="Search threads..."
          className="w-full px-3 py-2 rounded-lg bg-[#060911] border border-slate-800 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
        />

        <div className="flex-1 overflow-y-auto space-y-1.5 min-h-[160px] max-h-[420px] lg:max-h-none">
          {filteredConversations.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              No saved threads yet. Start speaking or typing below.
            </p>
          ) : (
            filteredConversations.map((conv) => {
              const selected = conv.id === activeConvId;
              return (
                <div
                  key={conv.id}
                  className={`group flex items-start justify-between gap-2 p-2.5 rounded-lg border transition-colors ${
                    selected
                      ? 'bg-cyan-500/10 border-cyan-500/35 text-white'
                      : 'bg-transparent border-transparent hover:bg-slate-800/40 text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveConvId(conv.id)}
                    className="flex-1 text-left min-w-0 cursor-pointer"
                  >
                    <div className="text-xs font-medium truncate">{conv.title}</div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {conv.agentName} · {conv.messageCount} msgs
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeConvId === conv.id) setActiveConvId(null);
                      void deleteConversation(uid, conv.id);
                    }}
                    aria-label={`Delete ${conv.title}`}
                    className="opacity-70 lg:opacity-0 lg:group-hover:opacity-100 p-1 text-slate-400 hover:text-red-400 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Main Voice, Video & Multimodal Workspace */}
      <section className="lg:col-span-9 flex flex-col bg-[#0C1220] border border-slate-800/80 rounded-xl overflow-hidden">
        {/* Top Interactive Core Header */}
        <div className="px-5 py-3.5 border-b border-slate-800/80 flex flex-col sm:flex-row items-center justify-between gap-3 bg-[#090E1A]">
          <div className="flex items-center gap-3.5">
            <SamCharacter
              state={samVisualState}
              action={activeAction.expression}
              audioLevel={liveVoice.audioLevel}
              size="sm"
              onClick={() => void handleStartLive(true)}
              ariaLabel={isLiveActive ? 'End Live Video & Voice' : 'Start Live Video & Voice'}
            />
            <div>
              <h2 className="font-display text-base font-semibold text-white">
                {activeAgent.name}
              </h2>
              <p className="text-xs text-slate-400">
                {activeAgent.role} · Voice: {activeAgent.voiceName || settings.voiceName} · Memory:{' '}
                {settings.memoryEnabled ? `${activeMemories.length} active` : 'Paused'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            {isSpeakingTts && (
              <button
                type="button"
                onClick={stopTtsPlayback}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-slate-200 hover:bg-slate-700 text-xs font-medium whitespace-nowrap cursor-pointer"
              >
                <VolumeX className="w-3.5 h-3.5 text-cyan-400" />
                <span>Stop Audio</span>
              </button>
            )}

            {!showVideoStage && (
              <button
                type="button"
                onClick={() => setShowRobotStage((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  showRobotStage
                    ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200'
                    : 'bg-[#0C1220] border-slate-800 text-slate-300 hover:border-cyan-500/40'
                }`}
              >
                <Bot className="w-3.5 h-3.5 text-cyan-400" />
                <span className="hidden sm:inline">{showRobotStage ? 'Robot On' : 'Robot Off'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void liveVoice.toggleCamera()}
              title={liveVoice.videoMode === 'camera' ? 'Turn off camera' : 'Turn on camera'}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                liveVoice.videoMode === 'camera'
                  ? 'bg-blue-600/20 border-blue-400/50 text-blue-200'
                  : 'bg-[#0C1220] border-slate-800 text-slate-300 hover:border-cyan-500/40'
              }`}
            >
              {liveVoice.videoMode === 'camera' ? (
                <CameraOff className="w-3.5 h-3.5 text-cyan-300" />
              ) : (
                <Camera className="w-3.5 h-3.5 text-cyan-400" />
              )}
              <span>{liveVoice.videoMode === 'camera' ? 'Camera On' : 'Camera'}</span>
            </button>

            <button
              type="button"
              onClick={() => void liveVoice.toggleScreenShare()}
              title="Share screen with SAM"
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                liveVoice.videoMode === 'screen'
                  ? 'bg-blue-600/20 border-blue-400/50 text-blue-200'
                  : 'bg-[#0C1220] border-slate-800 text-slate-300 hover:border-cyan-500/40'
              }`}
            >
              <Monitor className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">
                {liveVoice.videoMode === 'screen' ? 'Sharing' : 'Screen'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleStartLive(liveVoice.videoMode === 'none')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isLiveActive
                  ? 'bg-red-500/20 text-red-300 border border-red-500/40 hover:bg-red-500/30'
                  : 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white hover:from-blue-500 hover:to-cyan-400'
              }`}
            >
              {isLiveActive ? (
                <>
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>
                    {liveVoice.status === 'connecting' ? 'Connecting...' : 'End Live Call'}
                  </span>
                </>
              ) : (
                <>
                  <Video className="w-3.5 h-3.5" />
                  <span>Start Video &amp; Voice</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Dual Video Call Stage: SAM Character + User Video */}
        {showVideoStage && (
          <div className="p-4 sm:p-5 bg-[#070B14] border-b border-cyan-500/25 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-cyan-300">
                {isLiveActive && (
                  <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                )}
                <span className="font-medium">
                  {isLiveActive
                    ? `Live Session (${liveVoice.status}) · Voice + Video + Actions`
                    : 'Camera Preview Active'}
                </span>
              </div>
              {liveVoice.lastActionBanner && (
                <span className="text-blue-300 font-mono text-[11px]">
                  {liveVoice.lastActionBanner}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="relative rounded-xl bg-[#0B1222] border border-cyan-500/30 p-5 flex flex-col items-center justify-center min-h-[250px] overflow-hidden">
                <SamCharacter
                  state={samVisualState}
                  action={activeAction.expression}
                  actionNote={activeAction.note}
                  audioLevel={effectiveAudioLevel}
                  size="lg"
                />
                <div className="mt-2 text-[11px] text-slate-400 text-center">
                  SAM speaks with reactive voice gestures &amp; workspace actions
                </div>
              </div>

              <div className="relative rounded-xl bg-[#0B1222] border border-slate-800 overflow-hidden min-h-[250px] flex items-center justify-center">
                {liveVoice.videoStream ? (
                  <>
                    <video
                      ref={userVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className={`w-full h-full max-h-[290px] object-cover ${
                        liveVoice.videoMode === 'camera' ? '-scale-x-100' : ''
                      }`}
                    />
                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded bg-black/70 text-xs text-slate-200">
                        {settings.displayName} · {liveVoice.videoMode === 'camera' ? 'Camera' : 'Screen'}
                      </span>
                      <button
                        type="button"
                        onClick={handleSnapFrameToChat}
                        className="px-3 py-1 rounded bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-medium cursor-pointer"
                      >
                        Snap to Chat
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="p-6 text-center space-y-3">
                    <Camera className="w-8 h-8 text-slate-500 mx-auto" />
                    <div className="text-xs text-slate-400 max-w-xs">
                      Enable your camera or screen share so SAM can see you in real time.
                    </div>
                    <button
                      type="button"
                      onClick={() => void liveVoice.toggleCamera()}
                      className="px-3.5 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 text-xs font-medium hover:bg-cyan-500/25 cursor-pointer"
                    >
                      Enable Camera
                    </button>
                  </div>
                )}
              </div>
            </div>

            {liveVoice.transcripts.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-800/80">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-slate-400">
                    Live Transcript ({liveVoice.transcripts.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleSaveLiveTranscript()}
                    disabled={savingTranscript}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 hover:bg-cyan-500/25 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3 h-3" />
                    <span>{savingTranscript ? 'Saving...' : 'Save to Chat'}</span>
                  </button>
                </div>
                <div className="max-h-32 overflow-y-auto space-y-1.5 text-xs">
                  {liveVoice.transcripts.map((line) => (
                    <div
                      key={line.id}
                      className={
                        line.speaker === 'user' ? 'text-slate-300' : 'text-cyan-200'
                      }
                    >
                      <span className="font-semibold mr-2">
                        {line.speaker === 'user' ? 'You:' : `${activeAgent.name}:`}
                      </span>
                      <span>{line.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Body: Side Robot Companion Stage + Messages Stream */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {showRobotStage && !showVideoStage && (
            <div className="md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-slate-800/80 bg-[#080D18] p-4 flex flex-col items-center justify-center gap-3">
              <SamCharacter
                state={samVisualState}
                action={activeAction.expression}
                actionNote={activeAction.note}
                audioLevel={effectiveAudioLevel}
                size="md"
                onClick={() =>
                  triggerReplyGestureBurst(
                    activeAction.expression === 'greeting' ? 'excited' : 'greeting',
                    'Interactive gesture',
                  )
                }
                ariaLabel="SAM NEXUS Animated Robot"
              />
              <div className="grid grid-cols-2 gap-1.5 w-full max-w-[220px]">
                {QUICK_GESTURES.map((g) => (
                  <button
                    key={g.action}
                    type="button"
                    onClick={() => triggerReplyGestureBurst(g.action, g.note)}
                    className="px-2.5 py-1.5 rounded-md bg-[#0C1220] border border-slate-800 hover:border-cyan-500/40 text-[11px] text-slate-300 hover:text-cyan-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            {messages.length === 0 && !showVideoStage && (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-4 py-6">
                {!showRobotStage && (
                  <SamCharacter
                    state={samVisualState}
                    action={activeAction.expression}
                    actionNote={activeAction.note}
                    audioLevel={effectiveAudioLevel}
                    size="md"
                    onClick={() => void handleStartLive(true)}
                  />
                )}
                <div className="space-y-1.5">
                  <h3 className="font-display text-lg font-semibold text-white">
                    SAM NEXUS is ready
                  </h3>
                  <p className="text-sm text-slate-400">
                    Type a message, attach images or documents, or start a Live Video &amp; Voice
                    call so SAM can see you and reply with animated hand gestures.
                  </p>
                </div>
                <div className="flex flex-col gap-2 w-full">
                  {STARTER_PROMPTS.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => void handleSend(undefined, starter)}
                      className="px-3.5 py-2.5 rounded-lg bg-[#090E1A] border border-slate-800/90 hover:border-cyan-500/40 text-xs text-slate-300 hover:text-white text-left transition-colors cursor-pointer"
                    >
                      {starter}
                    </button>
                  ))}
                </div>
              </div>
            )}

          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              <div
                className={`max-w-3xl rounded-xl px-4 py-3.5 border ${
                  msg.role === 'user'
                    ? 'bg-blue-600/15 border-blue-500/30 text-slate-100'
                    : 'bg-[#090E1A] border-slate-800/90 text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-4 mb-1.5 text-xs text-slate-400">
                  <span className="font-medium text-slate-300">
                    {msg.role === 'user' ? settings.displayName : msg.agentName}
                  </span>
                  {msg.role === 'assistant' && (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(msg.content);
                          setCopiedMsgId(msg.id);
                          setTimeout(() => setCopiedMsgId(null), 1500);
                        }}
                        className="inline-flex items-center gap-1 text-slate-400 hover:text-white transition-colors cursor-pointer"
                      >
                        {copiedMsgId === msg.id ? (
                          <Check className="w-3.5 h-3.5 text-cyan-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedMsgId === msg.id ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void speakText(msg.content)}
                        className="inline-flex items-center gap-1 text-cyan-400 hover:text-cyan-300 transition-colors cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>Speak</span>
                      </button>
                    </div>
                  )}
                </div>

                {msg.attachmentNames.length > 0 && (
                  <div className="mb-2 text-xs text-cyan-300">
                    Attachments: {msg.attachmentNames.join(' · ')}
                  </div>
                )}

                <MarkdownBlock content={msg.content} />
              </div>
            </div>
          ))}

          {isSending && (
            <div className="flex items-center gap-2.5 text-xs text-cyan-300">
              <Sparkles className="w-4 h-4 animate-spin" />
              <span>{activeAgent.name} is processing your request...</span>
            </div>
          )}
          <div ref={bottomRef} />
          </div>
        </div>

        {/* Suggested Memory Capture Bar */}
        {suggestedMemory && (
          <div className="mx-5 mb-3 px-4 py-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="text-slate-200">
              <span className="text-cyan-300 font-medium">
                Suggested Memory ({suggestedMemory.category}):{' '}
              </span>
              <span>{suggestedMemory.content}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  await createMemory(uid, suggestedMemory);
                  setSuggestedMemory(null);
                }}
                className="px-3 py-1.5 rounded-md bg-cyan-500 text-slate-950 font-medium hover:bg-cyan-400 cursor-pointer"
              >
                Save Memory
              </button>
              <button
                type="button"
                onClick={() => setSuggestedMemory(null)}
                className="px-2.5 py-1.5 rounded-md text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {(error || liveVoice.error || recorder.recordError) && (
          <div className="mx-5 mb-3 px-4 py-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center justify-between gap-3">
            <span>{error || liveVoice.error || recorder.recordError}</span>
            <div className="flex items-center gap-2 shrink-0">
              {retryPayload && error && (
                <button
                  type="button"
                  onClick={() => void handleRetryLast()}
                  disabled={isSending}
                  className="px-2.5 py-1 rounded bg-red-500/20 hover:bg-red-500/30 text-red-100 font-medium cursor-pointer disabled:opacity-50"
                >
                  Retry
                </button>
              )}
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-red-300 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Composer */}
        <form onSubmit={handleSend} className="p-4 border-t border-slate-800/80 bg-[#090E1A] space-y-3">
          {attachments.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {attachments.map((att, idx) => (
                <div
                  key={`${att.name}-${idx}`}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#0C1220] border border-slate-700 text-xs text-slate-200"
                >
                  {att.previewUrl ? (
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      className="w-7 h-7 rounded object-cover border border-slate-700"
                    />
                  ) : att.mimeType.startsWith('image/') ? (
                    <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-blue-400" />
                  )}
                  <span className="max-w-[160px] truncate">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (att.previewUrl && att.previewUrl.startsWith('blob:')) {
                        URL.revokeObjectURL(att.previewUrl);
                      }
                      setAttachments((prev) => prev.filter((_, i) => i !== idx));
                    }}
                    className="text-slate-400 hover:text-red-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-end gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,application/pdf,.txt,.md,.json,.csv,.ts,.tsx,.js,.jsx,.py,.html,.css"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Attach image, PDF, or text file"
              className="p-3 rounded-lg bg-[#0C1220] border border-slate-800 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40 transition-colors shrink-0 cursor-pointer"
            >
              <Paperclip className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleMicToggle}
              disabled={recorder.isTranscribing}
              title={recorder.isRecording ? 'Stop and transcribe' : 'Dictate voice input'}
              className={`p-3 rounded-lg border transition-colors shrink-0 cursor-pointer ${
                recorder.isRecording
                  ? 'bg-red-500/20 border-red-500/50 text-red-300'
                  : 'bg-[#0C1220] border-slate-800 text-slate-300 hover:text-cyan-300 hover:border-cyan-500/40'
              }`}
            >
              {recorder.isRecording ? (
                <MicOff className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>

            <textarea
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={
                recorder.isTranscribing
                  ? 'Transcribing speech...'
                  : isLiveActive
                    ? `Send a silent message to ${activeAgent.name} during the live call...`
                    : `Message ${activeAgent.name} or attach images and documents...`
              }
              className="flex-1 min-h-[44px] max-h-36 px-3.5 py-2.5 rounded-lg bg-[#0C1220] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500 resize-y"
            />

            <button
              type="submit"
              disabled={isSending || (!inputText.trim() && attachments.length === 0)}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};
