import {
  json, normalizeEmail, hashPassword, readUser, writeUser, makeSessionToken, sessionCookie, readBody,
} from '../../server/store.js';

export async function POST(request: Request): Promise<Response> {
  const body = await readBody(request);
  const email = normalizeEmail(body?.email);
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!email) return json({ error: '请输入有效的邮箱地址' }, 400);
  if (password.length < 6) return json({ error: '密码至少 6 位' }, 400);
  if (password.length > 72) return json({ error: '密码过长（最多 72 位）' }, 400);

  const existing = await readUser(email);
  if (existing) return json({ error: '这个邮箱已注册，请直接登录' }, 409);

  const user = {
    email,
    passwordHash: hashPassword(password),
    createdAt: Date.now(),
    updatedAt: 0,
    profiles: [],
    activeId: null,
  };
  await writeUser(user);
  return json({ email }, 200, { 'set-cookie': sessionCookie(makeSessionToken(email)) });
}
