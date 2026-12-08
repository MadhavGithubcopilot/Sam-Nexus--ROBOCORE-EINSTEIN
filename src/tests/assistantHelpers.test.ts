import { describe, expect, it } from 'vitest';
import {
  buildGeminiContents,
  inferExpressionFromText,
  parseAssistantModelOutput,
} from '../../server/routes/assistant';

describe('Assistant Chat History & Response Resilience', () => {
  it('merges consecutive user messages and drops leading model turns', () => {
    const contents = buildGeminiContents(
      [
        { role: 'assistant', content: 'Orphaned greeting' },
        { role: 'user', content: 'Hi' },
        { role: 'user', content: 'Are you there?' },
        { role: 'assistant', content: 'Yes, I am ready!' },
      ],
      [{ text: 'Let us build something.' }],
    );

    expect(contents).toHaveLength(3);
    expect(contents[0].role).toBe('user');
    expect(contents[0].parts).toEqual([{ text: 'Hi' }, { text: 'Are you there?' }]);
    expect(contents[1].role).toBe('model');
    expect(contents[2].role).toBe('user');
    expect(contents[2].parts).toEqual([{ text: 'Let us build something.' }]);
  });

  it('merges current turn into trailing user turn when history ends with unanswered user message', () => {
    const contents = buildGeminiContents(
      [{ role: 'user', content: 'First message that failed earlier' }],
      [{ text: 'Hi again' }],
    );

    expect(contents).toHaveLength(1);
    expect(contents[0].role).toBe('user');
    expect(contents[0].parts).toHaveLength(2);
  });

  it('sanitizes fenced JSON, invalid navigateTo strings, and empty suggestedMemory', () => {
    const raw = [
      '```json',
      JSON.stringify({
        reply: 'Hey Madhav! Ready to launch.',
        action: {
          expression: 'excited',
          speechStyle: 'Energetic and upbeat',
          navigateTo: 'null',
        },
        suggestedMemory: {
          category: 'fact',
          content: '',
        },
      }),
      '```',
    ].join('\n');

    const parsed = parseAssistantModelOutput(raw, 'gemini-4-hydrogen');
    expect(parsed.reply).toBe('Hey Madhav! Ready to launch.');
    expect(parsed.action?.expression).toBe('excited');
    expect(parsed.action?.navigateTo).toBeNull();
    expect(parsed.suggestedMemory).toBeNull();
    expect(parsed.modelUsed).toBe('gemini-4-hydrogen');
  });

  it('falls back cleanly when model returns plain text instead of JSON', () => {
    const parsed = parseAssistantModelOutput(
      'Hello! Here is the step-by-step plan you asked for.',
      'gemini-3.1-flash-lite',
    );
    expect(parsed.reply).toBe('Hello! Here is the step-by-step plan you asked for.');
    expect(parsed.action?.expression).toBe('greeting');
    expect(parsed.action?.navigateTo).toBeNull();
    expect(parsed.suggestedMemory).toBeNull();
  });

  it('infers expressive robot actions from plain replies', () => {
    expect(inferExpressionFromText('Awesome! That worked on the first try!')).toBe('excited');
    expect(inferExpressionFromText('Let me analyze and inspect the logs.')).toBe('analyzing');
    expect(inferExpressionFromText('Got it, understood completely.')).toBe('nodding');
  });
});
