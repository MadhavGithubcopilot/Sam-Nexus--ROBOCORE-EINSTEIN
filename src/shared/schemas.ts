import { z } from 'zod';

export const VOICE_NAMES = ['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir'] as const;
export type VoiceName = (typeof VOICE_NAMES)[number];

export const RESPONSE_STYLES = ['concise', 'balanced', 'technical'] as const;
export type ResponseStyle = (typeof RESPONSE_STYLES)[number];

export const MEMORY_CATEGORIES = ['preference', 'project', 'fact', 'constraint'] as const;
export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];

export const SAM_ACTIONS = [
  'calm',
  'greeting',
  'nodding',
  'analyzing',
  'excited',
  'thinking',
  'presenting',
] as const;
export type SamAction = (typeof SAM_ACTIONS)[number];

export const WORKSPACE_TABS = [
  'assistant',
  'memory',
  'studio',
  'orchestrator',
  'builder',
  'settings',
] as const;
export type WorkspaceTab = (typeof WORKSPACE_TABS)[number];

export const AttachmentSchema = z.object({
  name: z.string().min(1).max(200),
  mimeType: z.string().min(1).max(120),
  dataBase64: z.string().max(12_000_000).optional(),
  textContent: z.string().max(150_000).optional(),
});
export type AttachmentInput = z.infer<typeof AttachmentSchema>;

export const HistoryTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().min(1).max(32_000),
});

export const ChatRequestSchema = z.object({
  message: z.string().min(1).max(16_000),
  history: z.array(HistoryTurnSchema).max(24).default([]),
  attachments: z.array(AttachmentSchema).max(5).default([]),
  agentName: z.string().min(1).max(80).default('SAM NEXUS'),
  agentSystemPrompt: z.string().max(6_000).optional(),
  memories: z.array(z.string().min(1).max(1_000)).max(30).default([]),
  responseStyle: z.enum(RESPONSE_STYLES).default('balanced'),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const ChatResponseSchema = z.object({
  reply: z.string(),
  action: z
    .object({
      expression: z.enum(SAM_ACTIONS).default('calm'),
      speechStyle: z.string().max(160).optional(),
      navigateTo: z.enum(WORKSPACE_TABS).nullable().optional(),
    })
    .optional(),
  suggestedMemory: z
    .object({
      category: z.enum(MEMORY_CATEGORIES),
      content: z.string().min(1).max(500),
    })
    .nullable()
    .optional(),
  modelUsed: z.string(),
});
export type ChatResponse = z.infer<typeof ChatResponseSchema>;

export const TranscribeRequestSchema = z.object({
  audioBase64: z.string().min(8).max(14_000_000),
  mimeType: z.string().min(3).max(80).default('audio/webm'),
});

export const TtsRequestSchema = z.object({
  text: z.string().min(1).max(4_000),
  voiceName: z.enum(VOICE_NAMES).default('Zephyr'),
  style: z.string().max(160).optional(),
});

export const CreateAgentRequestSchema = z.object({
  description: z.string().min(10).max(2_000),
  preferredVoice: z.enum(VOICE_NAMES).optional(),
});

export const GeneratedAgentBlueprintSchema = z.object({
  name: z.string().min(1).max(80),
  role: z.string().min(1).max(120),
  domain: z.string().min(1).max(80),
  systemPrompt: z.string().min(10).max(6_000),
  voiceName: z.enum(VOICE_NAMES),
  capabilities: z.array(z.string().min(1).max(120)).min(1).max(8),
});
export type GeneratedAgentBlueprint = z.infer<typeof GeneratedAgentBlueprintSchema>;

export const OrchestratorAgentInputSchema = z.object({
  name: z.string().min(1).max(80),
  role: z.string().min(1).max(120),
  systemPrompt: z.string().min(5).max(6_000),
});

export const OrchestrateRequestSchema = z.object({
  goal: z.string().min(5).max(1_000),
  agents: z.array(OrchestratorAgentInputSchema).min(2).max(5),
  memories: z.array(z.string().min(1).max(1_000)).max(20).default([]),
});

export const AgentTurnResultSchema = z.object({
  agentName: z.string(),
  role: z.string(),
  assignedTask: z.string(),
  output: z.string(),
  durationMs: z.number(),
});

export const OrchestrationResultSchema = z.object({
  coordinatorPlan: z.string(),
  agentTurns: z.array(AgentTurnResultSchema),
  finalSynthesis: z.string(),
});
export type OrchestrationResult = z.infer<typeof OrchestrationResultSchema>;

export const AppBuilderRequestSchema = z.object({
  prompt: z.string().min(10).max(4_000),
  stack: z.string().min(2).max(120).default('TypeScript + React + Node.js'),
});

export const GeneratedFileSchema = z.object({
  path: z.string().min(1).max(240),
  language: z.string().min(1).max(40),
  content: z.string().min(1).max(64_000),
});
export type GeneratedFile = z.infer<typeof GeneratedFileSchema>;

export const AppBuilderResultSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().min(1).max(2_000),
  stack: z.string().min(1).max(120),
  architectureNotes: z.string().min(1).max(8_000),
  files: z.array(GeneratedFileSchema).min(1).max(12),
});
export type AppBuilderResult = z.infer<typeof AppBuilderResultSchema>;

export const AppInspectRequestSchema = z.object({
  action: z.enum(['explain', 'test', 'debug']),
  files: z
    .array(
      z.object({
        path: z.string().min(1).max(240),
        language: z.string().min(1).max(40),
        content: z.string().min(1).max(64_000),
      }),
    )
    .min(1)
    .max(15),
  prompt: z.string().max(2_000).optional(),
});

export const AppInspectResultSchema = z.object({
  summary: z.string(),
  findings: z.array(
    z.object({
      severity: z.enum(['info', 'warning', 'error']),
      file: z.string(),
      message: z.string(),
    }),
  ),
  patches: z
    .array(
      z.object({
        path: z.string(),
        language: z.string(),
        updatedContent: z.string(),
        explanation: z.string(),
      }),
    )
    .default([]),
  testReport: z.string().optional(),
});
export type AppInspectResult = z.infer<typeof AppInspectResultSchema>;
