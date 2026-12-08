import { Router } from 'express';
import { Type } from '@google/genai';
import {
  ChatRequestSchema,
  ChatResponseSchema,
  MEMORY_CATEGORIES,
  SAM_ACTIONS,
  TranscribeRequestSchema,
  TtsRequestSchema,
  WORKSPACE_TABS,
  type ChatResponse,
  type MemoryCategory,
  type SamAction,
  type WorkspaceTab,
} from '../../src/shared/schemas.ts';
import {
  generateWithModelFallback,
  getAiClient,
  getTtsAiClient,
  mapGeminiError,
  withRetry,
} from '../aiClient.ts';
import { apiLimiter } from '../rateLimiters.ts';

export const assistantRouter = Router();

assistantRouter.use(apiLimiter);

export interface GeminiContentTurn {
  role: 'user' | 'model';
  parts: Array<Record<string, unknown>>;
}

export function buildGeminiContents(
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  currentParts: Array<Record<string, unknown>>,
): GeminiContentTurn[] {
  const normalized: GeminiContentTurn[] = [];

  for (const turn of history) {
    const trimmed = turn.content.trim();
    if (!trimmed) continue;
    const role: 'user' | 'model' = turn.role === 'user' ? 'user' : 'model';
    if (normalized.length === 0 && role === 'model') {
      continue;
    }
    const prev = normalized[normalized.length - 1];
    if (prev && prev.role === role) {
      prev.parts.push({ text: trimmed });
    } else {
      normalized.push({ role, parts: [{ text: trimmed }] });
    }
  }

  const last = normalized[normalized.length - 1];
  if (last && last.role === 'user') {
    last.parts.push(...currentParts);
  } else {
    normalized.push({ role: 'user', parts: currentParts });
  }

  return normalized;
}

export function inferExpressionFromText(text: string): SamAction {
  const lower = text.toLowerCase();
  if (/^(hey|hi|hello|greetings|welcome|good (morning|afternoon|evening))\b/.test(lower)) {
    return 'greeting';
  }
  if (/(awesome|amazing|brilliant|excited|let's go|ready|boom|great news|!)/.test(lower)) {
    return 'excited';
  }
  if (/(analyz|inspect|debug|check|audit|metric|compare|architecture)/.test(lower)) {
    return 'analyzing';
  }
  if (/(here is|here's|step|plan|summary|overview|walkthrough)/.test(lower)) {
    return 'presenting';
  }
  if (/(got it|understood|agreed|sure thing|absolutely|definitely)/.test(lower)) {
    return 'nodding';
  }
  return 'presenting';
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) {
    return fenceMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

interface RawAssistantPayload {
  reply?: unknown;
  action?: {
    expression?: unknown;
    speechStyle?: unknown;
    navigateTo?: unknown;
  };
  suggestedMemory?: {
    category?: unknown;
    content?: unknown;
  } | null;
}

export function parseAssistantModelOutput(rawText: string, modelUsed: string): ChatResponse {
  const cleaned = stripJsonFences(rawText);
  let parsedOutput: RawAssistantPayload | null = null;

  try {
    if (cleaned.startsWith('{')) {
      parsedOutput = JSON.parse(cleaned) as RawAssistantPayload;
    }
  } catch {
    parsedOutput = null;
  }

  const replyText =
    typeof parsedOutput?.reply === 'string' && parsedOutput.reply.trim().length > 0
      ? parsedOutput.reply.trim()
      : rawText.trim() || 'I processed your request, but no text output was returned.';

  const rawExpr = parsedOutput?.action?.expression;
  const expression: SamAction =
    typeof rawExpr === 'string' && (SAM_ACTIONS as readonly string[]).includes(rawExpr)
      ? (rawExpr as SamAction)
      : inferExpressionFromText(replyText);

  const rawNav = parsedOutput?.action?.navigateTo;
  const navigateTo: WorkspaceTab | null =
    typeof rawNav === 'string' && (WORKSPACE_TABS as readonly string[]).includes(rawNav)
      ? (rawNav as WorkspaceTab)
      : null;

  const speechStyle =
    typeof parsedOutput?.action?.speechStyle === 'string' &&
    parsedOutput.action.speechStyle.trim().length > 0
      ? parsedOutput.action.speechStyle.trim().slice(0, 160)
      : undefined;

  const rawMem = parsedOutput?.suggestedMemory;
  const suggestedMemory =
    rawMem &&
    typeof rawMem.category === 'string' &&
    (MEMORY_CATEGORIES as readonly string[]).includes(rawMem.category) &&
    typeof rawMem.content === 'string' &&
    rawMem.content.trim().length > 0 &&
    rawMem.content.trim().toLowerCase() !== 'null'
      ? {
          category: rawMem.category as MemoryCategory,
          content: rawMem.content.trim().slice(0, 500),
        }
      : null;

  return ChatResponseSchema.parse({
    reply: replyText,
    action: {
      expression,
      speechStyle,
      navigateTo,
    },
    suggestedMemory,
    modelUsed,
  });
}

function isSchemaOrPayloadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('INVALID_ARGUMENT') ||
    msg.includes('400') ||
    msg.includes('Schema') ||
    msg.includes('JSON')
  );
}

assistantRouter.post('/chat', async (req, res) => {
  const parsed = ChatRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid chat payload.', details: parsed.error.flatten() });
    return;
  }

  try {
    const ai = getAiClient();
    const { message, history, attachments, agentName, agentSystemPrompt, memories, responseStyle } =
      parsed.data;

    const styleGuidance =
      responseStyle === 'concise'
        ? 'Be crisp, energetic, direct, and under 140 words unless code or structured output is explicitly requested.'
        : responseStyle === 'technical'
          ? 'Provide thorough engineering precision, edge cases, and concrete technical explanations with crisp clarity.'
          : 'Speak with sharp intelligence, lively human-like energy, warmth, and actionable clarity suited for both voice and text.';

    const memoryBlock =
      memories.length > 0
        ? `\n\nActive User Memories (respect these facts and preferences):\n${memories
            .map((m, i) => `${i + 1}. ${m}`)
            .join('\n')}`
        : '';

    const systemInstruction = [
      `You are ${agentName}, an embodied humanoid AI companion in SAM NEXUS by ROBOCORE EINSTEIN (Founder: Madhav).`,
      agentSystemPrompt ||
        'You are a voice-first multimodal AI assistant capable of reasoning over images, documents, code, and natural conversation.',
      `Response Style: ${styleGuidance}`,
      'You have an expressive animated humanoid body with moving arms and hands. Always pick an energetic action.expression matching your reply (greeting, nodding, analyzing, excited, thinking, presenting, or calm) and a short speechStyle cue.',
      'Only set action.navigateTo to one of [assistant, memory, studio, orchestrator, builder, settings] if the user explicitly asks to open that module; otherwise set it to empty string "".',
      'If the user shares a durable preference, ongoing project goal, or constraint worth remembering long-term, populate suggestedMemory; otherwise leave suggestedMemory.content empty "".',
      memoryBlock,
    ]
      .filter(Boolean)
      .join('\n');

    const currentParts: Array<Record<string, unknown>> = [];
    for (const att of attachments) {
      if (att.dataBase64 && (att.mimeType.startsWith('image/') || att.mimeType === 'application/pdf')) {
        currentParts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: att.dataBase64,
          },
        });
      } else if (att.textContent) {
        currentParts.push({
          text: `[Attached File: ${att.name} (${att.mimeType})]\n${att.textContent.slice(0, 40_000)}`,
        });
      }
    }
    currentParts.push({ text: message });

    const contents = buildGeminiContents(history, currentParts);

    let rawText = '';
    let modelUsed = 'gemini-4-hydrogen';

    try {
      const structured = await generateWithModelFallback((model) =>
        ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: {
                  type: Type.STRING,
                  description: 'The assistant response in clean Markdown.',
                },
                action: {
                  type: Type.OBJECT,
                  properties: {
                    expression: {
                      type: Type.STRING,
                      enum: [...SAM_ACTIONS],
                    },
                    speechStyle: {
                      type: Type.STRING,
                      description: 'Short vocal delivery cue, e.g. Energetic and warm.',
                    },
                    navigateTo: {
                      type: Type.STRING,
                      description:
                        'Optional workspace tab name (memory, studio, orchestrator, builder, settings) or empty string.',
                    },
                  },
                  required: ['expression'],
                },
                suggestedMemory: {
                  type: Type.OBJECT,
                  properties: {
                    category: {
                      type: Type.STRING,
                      description: 'One of: preference, project, fact, constraint.',
                    },
                    content: {
                      type: Type.STRING,
                      description: 'Concise memory summary, or empty string if none.',
                    },
                  },
                },
              },
              required: ['reply', 'action'],
            },
          },
        }),
      );
      rawText = structured.result.text ?? '';
      modelUsed = structured.modelUsed;
    } catch (structuredErr) {
      if (!isSchemaOrPayloadError(structuredErr)) {
        throw structuredErr;
      }
      // Resilient fallback: plain text response without structured schema constraints
      const plain = await generateWithModelFallback((model) =>
        ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction: `${systemInstruction}\nRespond directly in clean Markdown.`,
          },
        }),
      );
      rawText = plain.result.text ?? '';
      modelUsed = plain.modelUsed;
    }

    const validated = parseAssistantModelOutput(rawText, modelUsed);
    res.json(validated);
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

assistantRouter.post('/transcribe', async (req, res) => {
  const parsed = TranscribeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid audio transcription payload.', details: parsed.error.flatten() });
    return;
  }

  try {
    const ai = getAiClient();
    const { audioBase64, mimeType } = parsed.data;
    const response = await withRetry(() =>
      ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: audioBase64 } },
            { text: 'Transcribe this spoken audio accurately into clean plain text.' },
          ],
        },
      }),
    );

    res.json({ transcript: (response.text ?? '').trim() });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

assistantRouter.post('/tts', async (req, res) => {
  const parsed = TtsRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid speech synthesis payload.', details: parsed.error.flatten() });
    return;
  }

  try {
    const ttsAi = getTtsAiClient();
    const { text, voiceName, style } = parsed.data;
    const stripped = text.replace(/[#*`>_]/g, '').trim();
    const cleanText = (stripped || text.trim()).slice(0, 2500);

    const response = await withRetry(() =>
      ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: cleanText,
                speechMetadata: {
                  style: style || 'Calm, articulate, confident futuristic AI assistant',
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      }),
    );

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(502).json({ error: 'TTS model returned no audio data.' });
      return;
    }

    res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
