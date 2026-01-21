import type { FastifyPluginAsync } from 'fastify';
import fp from 'fastify-plugin';

const rateLimitPlugin: FastifyPluginAsync = async (app) => {
  const mod = await import('@fastify/rate-limit');
  const rateLimit = (mod as { default?: unknown }).default ?? mod;
  await app.register(rateLimit as any, { max: 100, timeWindow: '1 minute' });
};

export default fp(rateLimitPlugin);
