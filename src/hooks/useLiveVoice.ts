import { useCallback, useEffect, useRef, useState } from 'react';
import { auth } from '../lib/firebase';
import {
  MEMORY_CATEGORIES,
  SAM_ACTIONS,
  WORKSPACE_TABS,
  type MemoryCategory,
  type SamAction,
  type VoiceName,
  type WorkspaceTab,
} from '../shared/schemas';

export type LiveStatus = 'disconnected' | 'connecting' | 'connected' | 'speaking' | 'error';
export type VideoMode = 'none' | 'camera' | 'screen';

export interface LiveTranscriptLine {
  id: string;
  speaker: 'user' | 'assistant';
  text: string;
}

export interface LiveActionCallbacks {
  onNavigate?: (tab: WorkspaceTab) => void;
  onSaveMemory?: (category: MemoryCategory, content: string) => Promise<void> | void;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = bytes.byteLength / 2;
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
}

export function useLiveVoice(callbacks?: LiveActionCallbacks) {
  const [status, setStatus] = useState<LiveStatus>('disconnected');
  const [error, setError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [transcripts, setTranscripts] = useState<LiveTranscriptLine[]>([]);
  const [videoMode, setVideoMode] = useState<VideoMode>('none');
  const [videoStream, setVideoStream] = useState<MediaStream | null>(null);
  const [currentAction, setCurrentAction] = useState<{ expression: SamAction; note?: string }>({
    expression: 'calm',
  });
  const [lastActionBanner, setLastActionBanner] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const videoTimerRef = useRef<number | null>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const hiddenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const isActiveRef = useRef(false);
  const callbacksRef = useRef<LiveActionCallbacks | undefined>(callbacks);
  callbacksRef.current = callbacks;

  const stopVideo = useCallback(() => {
    if (videoTimerRef.current !== null) {
      window.clearInterval(videoTimerRef.current);
      videoTimerRef.current = null;
    }
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((t) => t.stop());
      videoStreamRef.current = null;
    }
    if (hiddenVideoRef.current) {
      hiddenVideoRef.current.srcObject = null;
    }
    setVideoStream(null);
    setVideoMode('none');
  }, []);

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore stopped source
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    }
  }, []);

  const disconnect = useCallback(() => {
    isActiveRef.current = false;
    stopPlaybackQueue();
    stopVideo();

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
      outputAnalyserRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setAudioLevel(0);
    setCurrentAction({ expression: 'calm' });
    setStatus('disconnected');
  }, [stopPlaybackQueue, stopVideo]);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  const startVideoStreamLoop = useCallback((stream: MediaStream, mode: VideoMode) => {
    stopVideo();
    videoStreamRef.current = stream;
    setVideoStream(stream);
    setVideoMode(mode);

    const videoEl = hiddenVideoRef.current ?? document.createElement('video');
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.srcObject = stream;
    void videoEl.play().catch(() => {});
    hiddenVideoRef.current = videoEl;

    const canvas = hiddenCanvasRef.current ?? document.createElement('canvas');
    hiddenCanvasRef.current = canvas;

    stream.getVideoTracks().forEach((track) => {
      track.onended = () => {
        stopVideo();
      };
    });

    // Stream JPEG frames at 1 FPS when Live WebSocket is open
    videoTimerRef.current = window.setInterval(() => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN || videoEl.readyState < 2) return;
      const targetWidth = 480;
      const ratio = videoEl.videoHeight > 0 ? videoEl.videoHeight / videoEl.videoWidth : 0.75;
      canvas.width = targetWidth;
      canvas.height = Math.round(targetWidth * ratio);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.68);
      const base64 = dataUrl.split(',')[1];
      if (base64) {
        ws.send(JSON.stringify({ type: 'video', data: base64 }));
      }
    }, 1000);
  }, [stopVideo]);

  const toggleCamera = useCallback(async () => {
    setError(null);
    if (videoMode === 'camera') {
      stopVideo();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
      });
      startVideoStreamLoop(stream, 'camera');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to access camera.');
    }
  }, [startVideoStreamLoop, stopVideo, videoMode]);

  const toggleScreenShare = useCallback(async () => {
    setError(null);
    if (videoMode === 'screen') {
      stopVideo();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      startVideoStreamLoop(stream, 'screen');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Screen sharing was cancelled or blocked.');
    }
  }, [startVideoStreamLoop, stopVideo, videoMode]);

  const captureSnapshot = useCallback((): { name: string; mimeType: string; dataBase64: string; previewUrl: string } | null => {
    const videoEl = hiddenVideoRef.current;
    if (!videoEl || videoEl.readyState < 2) return null;
    const canvas = document.createElement('canvas');
    canvas.width = videoEl.videoWidth || 640;
    canvas.height = videoEl.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const base64 = dataUrl.split(',')[1] || '';
    return {
      name: `camera-snap-${Date.now()}.jpg`,
      mimeType: 'image/jpeg',
      dataBase64: base64,
      previewUrl: dataUrl,
    };
  }, []);

  const scheduleOutputAudio = useCallback((base64Pcm: string) => {
    const ctx = outputCtxRef.current;
    const analyser = outputAnalyserRef.current;
    if (!ctx) return;
    const samples = base64Pcm16ToFloat32(base64Pcm);
    if (samples.length === 0) return;

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    if (analyser) {
      source.connect(analyser);
      analyser.connect(ctx.destination);
    } else {
      source.connect(ctx.destination);
    }

    const now = ctx.currentTime;
    if (nextStartTimeRef.current < now) {
      nextStartTimeRef.current = now + 0.02;
    }
    const startAt = nextStartTimeRef.current;
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(source);
    setStatus('speaking');
    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0 && isActiveRef.current) {
        setStatus('connected');
      }
    };
    source.start(startAt);
  }, []);

  const connect = useCallback(
    async (options: {
      voiceName: VoiceName;
      systemInstruction: string;
      withCamera?: boolean;
    }) => {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        setError('Please sign in first to start Live Video & Voice.');
        return;
      }

      disconnect();
      setError(null);
      setTranscripts([]);
      setLastActionBanner(null);
      setStatus('connecting');

      try {
        const token = await currentUser.getIdToken();
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = audioStream;

        if (options.withCamera) {
          try {
            const camStream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
            });
            startVideoStreamLoop(camStream, 'camera');
          } catch {
            // Continue with audio even if camera permission is denied
          }
        }

        const inputCtx = new AudioContext({ sampleRate: 16000 });
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        const analyser = outputCtx.createAnalyser();
        analyser.fftSize = 256;
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;
        outputAnalyserRef.current = analyser;
        nextStartTimeRef.current = outputCtx.currentTime;

        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(
          `${protocol}//${window.location.host}/ws/live?token=${encodeURIComponent(token)}`,
        );
        wsRef.current = ws;
        isActiveRef.current = true;

        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: 'config',
              voiceName: options.voiceName,
              systemInstruction: options.systemInstruction,
            }),
          );

          const source = inputCtx.createMediaStreamSource(audioStream);
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          source.connect(processor);
          processor.connect(inputCtx.destination);

          const freqData = new Uint8Array(analyser.frequencyBinCount);

          processor.onaudioprocess = (event) => {
            if (!isActiveRef.current || ws.readyState !== WebSocket.OPEN) return;
            const channel = event.inputBuffer.getChannelData(0);
            let micSum = 0;
            for (let i = 0; i < channel.length; i++) {
              micSum += Math.abs(channel[i]);
            }
            const micLevel = Math.min(1, (micSum / channel.length) * 6);

            let outLevel = 0;
            if (activeSourcesRef.current.size > 0) {
              analyser.getByteFrequencyData(freqData);
              let sum = 0;
              for (let i = 0; i < freqData.length; i++) sum += freqData[i];
              outLevel = Math.min(1, (sum / freqData.length) / 90);
            }

            setAudioLevel(Math.max(micLevel, outLevel));
            const pcmBase64 = float32ToPcm16Base64(channel);
            ws.send(JSON.stringify({ type: 'audio', data: pcmBase64 }));
          };
        };

        ws.onmessage = (event) => {
          const msg = JSON.parse(event.data as string) as {
            type: string;
            data?: string;
            text?: string;
            message?: string;
            name?: string;
            args?: Record<string, unknown>;
          };

          if (msg.type === 'ready') {
            setStatus('connected');
            setCurrentAction({ expression: 'greeting', note: 'Live Video & Voice ready' });
          } else if (msg.type === 'audio' && msg.data) {
            scheduleOutputAudio(msg.data);
          } else if (msg.type === 'interrupted') {
            stopPlaybackQueue();
            setStatus('connected');
          } else if (msg.type === 'action' && msg.name) {
            const args = msg.args ?? {};
            if (msg.name === 'perform_action') {
              const expr = String(args.expression ?? 'calm') as SamAction;
              const safeExpr = SAM_ACTIONS.includes(expr) ? expr : 'calm';
              const note = args.note ? String(args.note) : undefined;
              setCurrentAction({ expression: safeExpr, note });
              if (note) setLastActionBanner(`Action: ${note}`);
            } else if (msg.name === 'navigate_workspace') {
              const tab = String(args.tab ?? '') as WorkspaceTab;
              if (WORKSPACE_TABS.includes(tab)) {
                setCurrentAction({ expression: 'presenting', note: `Opening ${tab}` });
                setLastActionBanner(`Switched workspace to ${tab}`);
                callbacksRef.current?.onNavigate?.(tab);
              }
            } else if (msg.name === 'save_memory') {
              const rawCat = String(args.category ?? 'fact') as MemoryCategory;
              const category = MEMORY_CATEGORIES.includes(rawCat) ? rawCat : 'fact';
              const content = String(args.content ?? '').trim();
              if (content) {
                setCurrentAction({ expression: 'nodding', note: 'Saved to Memory Vault' });
                setLastActionBanner(`Saved memory: "${content.slice(0, 60)}"`);
                void callbacksRef.current?.onSaveMemory?.(category, content);
              }
            }
          } else if (msg.type === 'inputTranscript' && msg.text) {
            const text = msg.text;
            setTranscripts((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.speaker === 'user') {
                return [...prev.slice(0, -1), { ...last, text: `${last.text}${text}` }];
              }
              return [...prev, { id: `${Date.now()}-u`, speaker: 'user', text }];
            });
          } else if (msg.type === 'outputTranscript' && msg.text) {
            const text = msg.text;
            setTranscripts((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.speaker === 'assistant') {
                return [...prev.slice(0, -1), { ...last, text: `${last.text}${text}` }];
              }
              return [...prev, { id: `${Date.now()}-a`, speaker: 'assistant', text }];
            });
          } else if (msg.type === 'error') {
            setError(msg.message || 'Live voice & video session encountered an error.');
            setStatus('error');
          }
        };

        ws.onerror = () => {
          setError('Live WebSocket connection failed.');
          setStatus('error');
        };

        ws.onclose = () => {
          if (isActiveRef.current) {
            disconnect();
          }
        };
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Microphone or camera permission setup failed.',
        );
        disconnect();
        setStatus('error');
      }
    },
    [disconnect, scheduleOutputAudio, startVideoStreamLoop, stopPlaybackQueue],
  );

  const sendText = useCallback((text: string) => {
    const trimmed = text.trim();
    const ws = wsRef.current;
    if (!trimmed || !ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ type: 'text', text: trimmed }));
    setTranscripts((prev) => [
      ...prev,
      { id: `${Date.now()}-u`, speaker: 'user', text: trimmed },
    ]);
    return true;
  }, []);

  return {
    status,
    error,
    audioLevel,
    transcripts,
    videoMode,
    videoStream,
    currentAction,
    lastActionBanner,
    connect,
    disconnect,
    toggleCamera,
    toggleScreenShare,
    stopVideo,
    captureSnapshot,
    sendText,
  };
}
