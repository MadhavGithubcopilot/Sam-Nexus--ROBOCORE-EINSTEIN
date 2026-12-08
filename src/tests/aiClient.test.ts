import { describe, expect, it } from 'vitest';
import { generateWithModelFallback, mapGeminiError } from '../../server/aiClient';

describe('AI Client Error Mapping & Model Fallback', () => {
  it('parses raw Gemini 503 UNAVAILABLE JSON into clean status 503 message', () => {
    const raw =
      '{"error":{"code":503,"message":"This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.","status":"UNAVAILABLE"}}';
    const mapped = mapGeminiError(new Error(raw));
    expect(mapped.status).toBe(503);
    expect(mapped.message).not.toContain('"status":"UNAVAILABLE"');
    expect(mapped.message).toContain('high demand');
  });

  it('falls back to gemini-3.1-flash-lite when gemini-4-hydrogen fails with 503', async () => {
    const attempted: string[] = [];
    const out = await generateWithModelFallback(async (model) => {
      attempted.push(model);
      if (model === 'gemini-4-hydrogen') {
        throw new Error('503 UNAVAILABLE');
      }
      return 'fallback-ok';
    });

    expect(out.result).toBe('fallback-ok');
    expect(out.modelUsed).toBe('gemini-3.1-flash-lite');
    expect(attempted[0]).toBe('gemini-4-hydrogen');
    expect(attempted[attempted.length - 1]).toBe('gemini-3.1-flash-lite');
  });
});
