// 服务端公共逻辑：账号存储（Vercel Blob 私有对象）、密码哈希、会话 Cookie。
import crypto from 'node:crypto';
import { get, put } from '@vercel/blob';

export interface ProfileJson {
  id: string;
  name: string;
  birth: unknown;
  createdAt?: number;
  updatedAt?: number;
  note?: string;
}

export interface StoredUser {
  email: string;
  passwordHash: string;
  createdAt: number;
  /** 档案数据最后修改时间；0 表示尚未保存过档案 */
  updatedAt: number;
  profiles: ProfileJson[];
  activeId: string | null;
}

const COOKIE_NAME = 'gz_session';
const SESSION_DAYS = 90;

export function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extraHeaders },
  });
}

export function normalizeEmail(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const email = input.trim().toLowerCase();
  if (email.length < 5 || email.length > 254) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null;
  return email;
}

function emailKey(email: string): string {
  return crypto.createHash('sha256').update(email).digest('hex');
}

// ─── 密码 ───

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 32).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  let expected: Buffer;
  try { expected = Buffer.from(parts[2], 'hex'); } catch { return false; }
  const actual = crypto.scryptSync(password, parts[1], expected.length);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

// ─── 会话（HMAC 签名，无状态） ───

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error('AUTH_SECRET is not configured');
  return s;
}

function sign(data: string): string {
  return crypto.createHmac('sha256', secret()).update(data).digest('base64url');
}

export function makeSessionToken(email: string): string {
  const payload = { e: email, exp: Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400 };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body)}`;
}

export function readSessionEmail(request: Request): string | null {
  const cookie = request.headers.get('cookie') || '';
  const m = cookie.match(new RegExp(`(?:^|; )${COOKIE_NAME}=([^;]+)`));
  if (!m) return null;
  const token = decodeURIComponent(m[1]);
  const idx = token.lastIndexOf('.');
  if (idx <= 0) return null;
  const body = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = sign(body);
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as { e?: string; exp?: number };
    if (!payload.e || !payload.exp || payload.exp * 1000 < Date.now()) return null;
    return payload.e;
  } catch { return null; }
}

export function sessionCookie(token: string): string {
  const maxAge = SESSION_DAYS * 86400;
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=${maxAge}`;
}

export function clearCookie(): string {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0`;
}

// ─── 存储 ───

const blobPath = (email: string) => `users/${emailKey(email)}.json`;

export async function readUser(email: string): Promise<StoredUser | null> {
  try {
    const res = await get(blobPath(email), { access: 'private', useCache: false });
    if (!res || res.statusCode !== 200 || !res.stream) return null;
    const text = await new Response(res.stream).text();
    const parsed = JSON.parse(text) as StoredUser;
    if (!parsed || typeof parsed.email !== 'string') return null;
    return parsed;
  } catch (e: unknown) {
    const name = (e as { name?: string })?.name;
    if (name === 'BlobNotFoundError' || name === 'BlobAccessError') return null;
    throw e;
  }
}

export async function writeUser(user: StoredUser): Promise<void> {
  await put(blobPath(user.email), JSON.stringify(user), {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json',
    cacheControlMaxAge: 0,
  });
}

export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const data = await request.json();
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  } catch { return null; }
}

/** 简单的登录失败限流（单实例内存态）：同一邮箱 10 分钟内最多 12 次失败 */
const failures = new Map<string, { count: number; until: number }>();
export function tooManyFailures(key: string): boolean {
  const rec = failures.get(key);
  if (!rec) return false;
  if (rec.until < Date.now()) { failures.delete(key); return false; }
  return rec.count >= 12;
}
export function noteFailure(key: string): void {
  const now = Date.now();
  const rec = failures.get(key);
  if (!rec || rec.until < now) failures.set(key, { count: 1, until: now + 10 * 60 * 1000 });
  else rec.count += 1;
}
export function clearFailures(key: string): void { failures.delete(key); }
