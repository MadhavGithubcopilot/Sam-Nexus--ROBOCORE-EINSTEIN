import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import type { Request } from 'express';

function keyByUserOrIp(req: Request): string {
  if (req.user?.uid) {
    return `uid:${req.user.uid}`;
  }
  return `ip:${ipKeyGenerator(req.ip ?? '127.0.0.1')}`;
}

export const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: keyByUserOrIp,
  message: { error: 'Too many requests. Please wait a minute before sending more requests.' },
});

export const heavyAiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: keyByUserOrIp,
  message: { error: 'Rate limit reached for orchestration/generation endpoints. Please wait a minute.' },
});
