import { createHmac, createHash, timingSafeEqual } from 'node:crypto';
import type { ApiRequest, ApiResponse } from './supabase';

const COOKIE_NAME = 'atrito_access';
const SESSION_SECONDS = 60 * 60 * 24 * 7;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;
const attempts = new Map<string, { count: number; expiresAt: number }>();

function sessionKey(): string {
  const key = process.env.ATRI_TO_SESSION_SECRET;
  if (!key || key.length < 32) throw new Error('Session secret is not configured.');
  return key;
}

function cookieValue(req: ApiRequest): string | null {
  const header = req.headers.cookie;
  if (typeof header !== 'string') return null;
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === COOKIE_NAME) return rest.join('=');
  }
  return null;
}

function signature(expiresAt: string): string {
  return createHmac('sha256', sessionKey()).update(expiresAt).digest('base64url');
}

export function hasValidSession(req: ApiRequest): boolean {
  try {
    const token = cookieValue(req);
    if (!token) return false;
    const [expiresAt, provided] = token.split('.');
    const expiry = Number(expiresAt);
    if (!Number.isSafeInteger(expiry) || expiry <= Math.floor(Date.now() / 1000) || !provided) return false;
    const expected = Buffer.from(signature(expiresAt), 'base64url');
    const actual = Buffer.from(provided, 'base64url');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function setSessionCookie(res: ApiResponse): void {
  const expiresAt = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('set-cookie', `${COOKIE_NAME}=${expiresAt}.${signature(expiresAt)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_SECONDS}${secure}`);
}

export function clearSessionCookie(res: ApiResponse): void {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('set-cookie', `${COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`);
}

export function passwordIsValid(candidate: string): boolean {
  const configured = process.env.ATRI_TO_ACCESS_PASSWORD;
  if (!configured) return false;
  const submittedHash = createHash('sha256').update(candidate).digest();
  const configuredHash = createHash('sha256').update(configured).digest();
  return timingSafeEqual(submittedHash, configuredHash);
}

function clientKey(req: ApiRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  const address = typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : '';
  return address || 'unknown';
}

export function isLoginRateLimited(req: ApiRequest): boolean {
  const now = Date.now();
  const key = clientKey(req);
  const record = attempts.get(key);
  if (!record || record.expiresAt <= now) {
    attempts.delete(key);
    return false;
  }
  return record.count >= MAX_ATTEMPTS;
}

export function recordLoginFailure(req: ApiRequest): void {
  const now = Date.now();
  const key = clientKey(req);
  const record = attempts.get(key);
  if (!record || record.expiresAt <= now) attempts.set(key, { count: 1, expiresAt: now + ATTEMPT_WINDOW_MS });
  else record.count += 1;
}

export function clearLoginFailures(req: ApiRequest): void {
  attempts.delete(clientKey(req));
}

export async function authenticatedUser(req: ApiRequest, res: ApiResponse): Promise<{ id: string } | null> {
  if (!hasValidSession(req)) {
    res.statusCode = 401;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'unauthorized' }));
    return null;
  }
  const userId = process.env.ATRI_TO_OWNER_USER_ID;
  if (!userId) {
    res.statusCode = 503;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'access_not_configured' }));
    return null;
  }
  return { id: userId };
}
