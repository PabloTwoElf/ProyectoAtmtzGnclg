import { NextRequest } from 'next/server';
import { logger } from './logger';
import crypto from 'crypto';

export function verifyAdminAuth(request: NextRequest): boolean {
  const apiKey = process.env.ADMIN_API_KEY;
  
  if (!apiKey) {
    logger.warn('ADMIN_API_KEY not configured');
    return false;
  }

  const authHeader = request.headers.get('authorization');
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return false;
  }

  const token = Buffer.from(authHeader.substring(7));
  const expected = Buffer.from(apiKey);
  return token.length === expected.length && crypto.timingSafeEqual(token, expected);
}

export function generateIdempotencyKey(...data: string[]): string {
  return crypto.createHash('sha256').update(data.join('-')).digest('hex');
}
