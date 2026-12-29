import type { FastifyReply, FastifyRequest } from 'fastify';
import jwt from 'jsonwebtoken';

function secret(): string {
  const value = process.env.JWT_SECRET;
  // No built-in fallback: anyone who knew it could sign themselves in as the owner.
  if (!value || value.length < 16) throw new Error('Set JWT_SECRET in .env to a random value of at least 16 characters');
  return value;
}
const JWT_SECRET = secret();

export interface AuthPayload {
  id: string;
  name: string;
  role: 'owner' | 'manager' | 'worker';
}

export const signToken = (payload: AuthPayload): string => jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });

/** Route hook (use as `onRequest`): checks the bearer token and sets req.user, or answers 401. */
export const ensureAuthenticated = async (req: FastifyRequest, reply: FastifyReply) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  try {
    if (scheme !== 'Bearer') throw new Error('no token');
    req.user = jwt.verify(token, JWT_SECRET) as AuthPayload;
  } catch {
    return reply.status(401).send({ message: 'Please sign in again' });
  }
};
