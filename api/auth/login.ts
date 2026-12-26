import {
  json, normalizeEmail, verifyPassword, readUser, makeSessionToken, sessionCookie, readBody,
  tooManyFailures, noteFailure, clearFailures,
} from '../../server/store.js';

export async function POST(request: Request): Promise<Response> {
  const body = await readBody(request);
  const email = normalizeEmail(body?.email);
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!email || !password) return json({ error: '请输入邮箱和密码' }, 400);
  if (tooManyFailures(email)) return json({ error: '尝试次数过多，请 10 分钟后再试' }, 429);

  const user = await readUser(email);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    noteFailure(email);
    return json({ error: '邮箱或密码不正确' }, 401);
  }
  clearFailures(email);
  return json({ email }, 200, { 'set-cookie': sessionCookie(makeSessionToken(email)) });
}
