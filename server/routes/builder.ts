import { Router } from 'express';
import { Type } from '@google/genai';
import {
  AppBuilderRequestSchema,
  AppBuilderResultSchema,
  AppInspectRequestSchema,
  AppInspectResultSchema,
} from '../../src/shared/schemas.ts';
import { generateWithModelFallback, getAiClient, mapGeminiError } from '../aiClient.ts';
import { heavyAiLimiter } from '../rateLimiters.ts';

export const builderRouter = Router();

builderRouter.use(heavyAiLimiter);

builderRouter.post('/generate', async (req, res) => {
  const parsed = AppBuilderRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid app builder request.', details: parsed.error.flatten() });
    return;
  }

  try {
    const ai = getAiClient();
    const { prompt, stack } = parsed.data;

    const { result: response } = await generateWithModelFallback((model) =>
      ai.models.generateContent({
        model,
        contents: `Generate a complete, clean, modular software project for:\n"${prompt}"\n\nTarget Stack: ${stack}`,
        config: {
          systemInstruction:
            'You are the AI Application Builder inside SAM NEXUS by ROBOCORE EINSTEIN. Generate complete, well-structured, runnable source files (including package.json, core modules, UI/API entry points, and at least one unit test file). Never use placeholder TODO stubs.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              stack: { type: Type.STRING },
              architectureNotes: { type: Type.STRING },
              files: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    path: { type: Type.STRING },
                    language: { type: Type.STRING },
                    content: { type: Type.STRING },
                  },
                  required: ['path', 'language', 'content'],
                },
              },
            },
            required: ['title', 'description', 'stack', 'architectureNotes', 'files'],
          },
        },
      }),
    );

    const raw = JSON.parse((response.text ?? '{}').trim());
    const validated = AppBuilderResultSchema.parse(raw);
    res.json(validated);
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

builderRouter.post('/inspect', async (req, res) => {
  const parsed = AppInspectRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid code inspection request.', details: parsed.error.flatten() });
    return;
  }

  try {
    const ai = getAiClient();
    const { action, files, prompt } = parsed.data;

    const fileBundle = files
      .map((f) => `--- ${f.path} (${f.language}) ---\n${f.content}`)
      .join('\n\n');

    const instructionByAction =
      action === 'explain'
        ? 'Explain the architecture, module boundaries, data flow, and execution lifecycle clearly.'
        : action === 'test'
          ? 'Perform a thorough static verification and write or verify executable unit test cases in testReport, listing any edge-case gaps in findings.'
          : 'Diagnose bugs, type mismatches, security issues, or runtime errors, and return concrete corrected full-file patches in patches.';

    const { result: response } = await generateWithModelFallback((model) =>
      ai.models.generateContent({
        model,
        contents: `Action: ${action.toUpperCase()}\n${prompt ? `User Context / Error Log: ${prompt}\n` : ''}\nProject Files:\n${fileBundle}`,
        config: {
          systemInstruction: `You are the Senior Code Reviewer & Debugger for SAM NEXUS. ${instructionByAction}`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              findings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    severity: { type: Type.STRING, enum: ['info', 'warning', 'error'] },
                    file: { type: Type.STRING },
                    message: { type: Type.STRING },
                  },
                  required: ['severity', 'file', 'message'],
                },
              },
              patches: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    path: { type: Type.STRING },
                    language: { type: Type.STRING },
                    updatedContent: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                  },
                  required: ['path', 'language', 'updatedContent', 'explanation'],
                },
              },
              testReport: { type: Type.STRING },
            },
            required: ['summary', 'findings', 'patches'],
          },
        },
      }),
    );

    const raw = JSON.parse((response.text ?? '{}').trim());
    const validated = AppInspectResultSchema.parse(raw);
    res.json(validated);
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
