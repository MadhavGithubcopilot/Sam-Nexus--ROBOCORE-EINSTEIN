import { Router } from 'express';
import { Type } from '@google/genai';
import {
  CreateAgentRequestSchema,
  GeneratedAgentBlueprintSchema,
  VOICE_NAMES,
} from '../../src/shared/schemas.ts';
import { generateWithModelFallback, getAiClient, mapGeminiError } from '../aiClient.ts';
import { apiLimiter } from '../rateLimiters.ts';

export const studioRouter = Router();

studioRouter.use(apiLimiter);

studioRouter.post('/create-agent', async (req, res) => {
  const parsed = CreateAgentRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid agent blueprint description.', details: parsed.error.flatten() });
    return;
  }

  try {
    const ai = getAiClient();
    const { description, preferredVoice } = parsed.data;

    const { result: response } = await generateWithModelFallback((model) =>
      ai.models.generateContent({
        model,
        contents: `Design a specialized AI assistant profile from this natural-language brief:\n\n"${description}"\n${preferredVoice ? `Preferred voice: ${preferredVoice}` : ''}`,
        config: {
          systemInstruction:
            'You are the AI Creator Studio architect for SAM NEXUS by ROBOCORE EINSTEIN. Produce focused, production-grade specialist assistant blueprints with clear operational instructions, guardrails, and realistic capabilities.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              role: { type: Type.STRING },
              domain: { type: Type.STRING },
              systemPrompt: { type: Type.STRING },
              voiceName: { type: Type.STRING, enum: [...VOICE_NAMES] },
              capabilities: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['name', 'role', 'domain', 'systemPrompt', 'voiceName', 'capabilities'],
          },
        },
      }),
    );

    const json = JSON.parse((response.text ?? '{}').trim());
    if (preferredVoice) {
      json.voiceName = preferredVoice;
    }
    const validated = GeneratedAgentBlueprintSchema.parse(json);
    res.json(validated);
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
