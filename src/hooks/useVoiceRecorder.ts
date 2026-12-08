import { useCallback, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';

export function useVoiceRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordError, setRecordError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);

  const startRecording = useCallback(async () => {
    setRecordError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.start();
      setIsRecording(true);
    } catch (err) {
      setRecordError(
        err instanceof Error ? err.message : 'Unable to access microphone.',
      );
    }
  }, []);

  const stopAndTranscribe = useCallback(async (): Promise<string | null> => {
    const recorder = recorderRef.current;
    if (!recorder) return null;

    return new Promise((resolve) => {
      recorder.onstop = async () => {
        setIsRecording(false);
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;

        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size === 0) {
          resolve(null);
          return;
        }

        setIsTranscribing(true);
        try {
          const base64 = await new Promise<string>((res, rej) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const result = String(reader.result || '');
              res(result.split(',')[1] || '');
            };
            reader.onerror = rej;
            reader.readAsDataURL(blob);
          });

          const data = await apiRequest<{ transcript: string }>(
            '/api/assistant/transcribe',
            {
              audioBase64: base64,
              mimeType: (recorder.mimeType || 'audio/webm').split(';')[0],
            },
          );
          resolve(data.transcript || null);
        } catch (err) {
          setRecordError(
            err instanceof Error ? err.message : 'Transcription failed.',
          );
          resolve(null);
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.stop();
    });
  }, []);

  return {
    isRecording,
    isTranscribing,
    recordError,
    startRecording,
    stopAndTranscribe,
  };
}
