import { createHash, timingSafeEqual } from 'node:crypto';
import type { MiddlewareHandler } from 'hono';

function constantTimeMatch(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

/**
 * Protects write endpoints when API_KEY is configured.
 * Accepts `Authorization: Bearer <key>` or `X-API-Key: <key>`.
 */
export function requireApiKey(expectedApiKey?: string): MiddlewareHandler {
  return async (c, next) => {
    if (!expectedApiKey) {
      await next();
      return;
    }

    const authHeader = c.req.header('authorization') || '';
    const bearer = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const headerKey = (c.req.header('x-api-key') || '').trim();
    const candidate = bearer || headerKey;

    if (!candidate || !constantTimeMatch(candidate, expectedApiKey)) {
      return c.json(
        {
          success: false,
          error: 'Unauthorized: valid API key required',
        },
        401
      );
    }

    await next();
    return;
  };
}
