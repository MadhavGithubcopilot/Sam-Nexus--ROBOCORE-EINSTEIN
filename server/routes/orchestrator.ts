import { Router } from 'express';
import { Type } from '@google/genai';
import {
  OrchestrateRequestSchema,
  OrchestrationResultSchema,
} from '../../src/shared/schemas.ts';
import { generateWithModelFallback, getAiClient, mapGeminiError } from '../aiClient.ts';
import { heavyAiLimiter } from '../rateLimiters.ts';

export const orchestratorRouter = Router();

orchestratorRouter.use(heavyAiLimiter);

orchestratorRouter.post('/run', async (req, res) => {
  const parsed = OrchestrateRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid orchestration request.', details: parsed.error.flatten() });
    return;
  }

  try {
    const ai = getAiClient();
    const { goal, agents, memories } = parsed.data;
    const memoryContext =
      memories.length > 0 ? `\nUser Context & Constraints:\n- ${memories.join('\n- ')}` : '';

    // Stage 1: Coordinator decomposes the goal into specialist assignments
    const { result: planResp } = await generateWithModelFallback((model) =>
      ai.models.generateContent({
        model,
        contents: `Goal: ${goal}${memoryContext}\n\nAvailable Specialist Agents:\n${agents
          .map((a, idx) => `${idx + 1}. ${a.name} (${a.role})`)
          .join('\n')}`,
        config: {
          systemInstruction:
            'You are the Lead Orchestrator for SAM NEXUS. Break the goal into distinct, non-overlapping specialist sub-tasks—one per listed agent.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              coordinatorPlan: { type: Type.STRING },
              assignments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    agentName: { type: Type.STRING },
                    assignedTask: { type: Type.STRING },
                  },
                  required: ['agentName', 'assignedTask'],
                },
              },
            },
            required: ['coordinatorPlan', 'assignments'],
          },
        },
      }),
    );

    const planData = JSON.parse((planResp.text ?? '{}').trim()) as {
      coordinatorPlan?: string;
      assignments?: Array<{ agentName: string; assignedTask: string }>;
    };

    const coordinatorPlan =
      planData.coordinatorPlan || `Decomposed goal across ${agents.length} specialist agents.`;

    // Stage 2: Parallel execution by each specialist agent
    const agentTurns = await Promise.all(
      agents.map(async (agent, idx) => {
        const start = Date.now();
        const match =
          planData.assignments?.find(
            (a) => a.agentName.toLowerCase() === agent.name.toLowerCase(),
          ) ?? planData.assignments?.[idx];
        const assignedTask =
          match?.assignedTask || `Analyze the goal from the perspective of ${agent.role}: ${goal}`;

        const { result: resp } = await generateWithModelFallback((model) =>
          ai.models.generateContent({
            model,
            contents: `Overall Mission: ${goal}${memoryContext}\n\nYour Assigned Task: ${assignedTask}\n\nDeliver a concrete, actionable specialist contribution in Markdown.`,
            config: {
              systemInstruction: `${agent.systemPrompt}\nStay strictly focused on your specialty (${agent.role}) and avoid duplicating general fluff.`,
            },
          }),
        );

        return {
          agentName: agent.name,
          role: agent.role,
          assignedTask,
          output: (resp.text ?? '').trim() || 'No output generated.',
          durationMs: Date.now() - start,
        };
      }),
    );

    // Stage 3: Executive synthesis across all specialist outputs
    const { result: synthesisResp } = await generateWithModelFallback((model) =>
      ai.models.generateContent({
        model,
        contents: `Mission Goal: ${goal}\n\nCoordinator Plan: ${coordinatorPlan}\n\nSpecialist Contributions:\n${agentTurns
          .map((t) => `### ${t.agentName} (${t.role})\nTask: ${t.assignedTask}\n${t.output}`)
          .join('\n\n')}`,
        config: {
          systemInstruction:
            'You are the Executive Synthesizer for SAM NEXUS. Integrate all specialist contributions into one cohesive, conflict-resolved, actionable master plan in Markdown.',
        },
      }),
    );

    const validated = OrchestrationResultSchema.parse({
      coordinatorPlan,
      agentTurns,
      finalSynthesis: (synthesisResp.text ?? '').trim() || 'Synthesis unavailable.',
    });

    res.json(validated);
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});
