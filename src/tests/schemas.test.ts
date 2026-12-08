import { describe, expect, it } from 'vitest';
import {
  AppBuilderRequestSchema,
  ChatRequestSchema,
  ChatResponseSchema,
  CreateAgentRequestSchema,
  OrchestrateRequestSchema,
  TtsRequestSchema,
} from '../shared/schemas';

describe('SAM NEXUS Shared Zod Schemas', () => {
  it('validates a well-formed multimodal chat request', () => {
    const parsed = ChatRequestSchema.safeParse({
      message: 'Summarize this architecture diagram.',
      history: [{ role: 'user', content: 'Hello SAM' }],
      attachments: [
        {
          name: 'diagram.png',
          mimeType: 'image/png',
          dataBase64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
        },
      ],
      memories: ['[preference] Prefer concise TypeScript examples'],
      responseStyle: 'technical',
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects empty chat messages and oversized history', () => {
    const empty = ChatRequestSchema.safeParse({ message: '' });
    expect(empty.success).toBe(false);

    const tooManyTurns = ChatRequestSchema.safeParse({
      message: 'Hi',
      history: Array.from({ length: 30 }, () => ({ role: 'user', content: 'turn' })),
    });
    expect(tooManyTurns.success).toBe(false);
  });

  it('validates TTS voice selection against supported voices', () => {
    expect(TtsRequestSchema.safeParse({ text: 'Hello', voiceName: 'Zephyr' }).success).toBe(true);
    expect(TtsRequestSchema.safeParse({ text: 'Hello', voiceName: 'UnknownVoice' }).success).toBe(false);
  });

  it('enforces minimum description length in AI Creator Studio', () => {
    expect(CreateAgentRequestSchema.safeParse({ description: 'Too short' }).success).toBe(false);
    expect(
      CreateAgentRequestSchema.safeParse({
        description: 'A cloud infrastructure security auditor for Kubernetes workloads.',
        preferredVoice: 'Charon',
      }).success,
    ).toBe(true);
  });

  it('requires 2 to 5 agents in Multi-Agent Orchestrator', () => {
    const oneAgent = OrchestrateRequestSchema.safeParse({
      goal: 'Design a resilient payment gateway',
      agents: [{ name: 'Solo', role: 'Architect', systemPrompt: 'Design systems carefully.' }],
    });
    expect(oneAgent.success).toBe(false);

    const twoAgents = OrchestrateRequestSchema.safeParse({
      goal: 'Design a resilient payment gateway',
      agents: [
        { name: 'Architect', role: 'Systems Lead', systemPrompt: 'Design scalable systems.' },
        { name: 'Security', role: 'AppSec Lead', systemPrompt: 'Audit threats and controls.' },
      ],
    });
    expect(twoAgents.success).toBe(true);
  });

  it('validates App Builder prompt length', () => {
    expect(AppBuilderRequestSchema.safeParse({ prompt: 'short' }).success).toBe(false);
    expect(
      AppBuilderRequestSchema.safeParse({
        prompt: 'Build a TypeScript task queue with retries and tests.',
        stack: 'TypeScript + Express',
      }).success,
    ).toBe(true);
  });

  it('validates assistant chat response actions and expressions', () => {
    const valid = ChatResponseSchema.safeParse({
      reply: 'Opening your Memory Vault now.',
      action: {
        expression: 'presenting',
        speechStyle: 'Helpful and upbeat',
        navigateTo: 'memory',
      },
      suggestedMemory: null,
      modelUsed: 'gemini-4-hydrogen',
    });
    expect(valid.success).toBe(true);
  });
});
