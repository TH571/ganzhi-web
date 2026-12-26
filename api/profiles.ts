import {
  json, readSessionEmail, readUser, writeUser, readBody, type ProfileJson,
} from '../server/store.js';

const MAX_PROFILES = 50;
const MAX_BYTES = 200_000;

function isValidProfiles(value: unknown): value is ProfileJson[] {
  if (!Array.isArray(value) || value.length > MAX_PROFILES) return false;
  return value.every((p) => {
    if (!p || typeof p !== 'object') return false;
    const o = p as Record<string, unknown>;
    return typeof o.id === 'string' && o.id.length > 0 && o.id.length <= 80
      && typeof o.name === 'string' && o.name.length <= 80
      && o.birth && typeof o.birth === 'object';
  });
}

export async function GET(request: Request): Promise<Response> {
  const email = readSessionEmail(request);
  if (!email) return json({ error: '未登录' }, 401);
  const user = await readUser(email);
  if (!user) return json({ error: '未登录' }, 401);
  return json({ profiles: user.profiles, activeId: user.activeId, updatedAt: user.updatedAt });
}

export async function PUT(request: Request): Promise<Response> {
  const email = readSessionEmail(request);
  if (!email) return json({ error: '未登录' }, 401);
  const user = await readUser(email);
  if (!user) return json({ error: '未登录' }, 401);

  const body = await readBody(request);
  if (!body || !isValidProfiles(body.profiles)) return json({ error: '档案格式不正确' }, 400);
  const activeId = typeof body.activeId === 'string' ? body.activeId : null;
  const serialized = JSON.stringify(body.profiles);
  if (serialized.length > MAX_BYTES) return json({ error: '档案数据过大' }, 413);

  // 乐观并发：客户端基于旧版本写入时，返回服务端当前状态让客户端合并后重试
  if (typeof body.baseUpdatedAt === 'number' && body.baseUpdatedAt !== user.updatedAt) {
    return json({ error: 'conflict', profiles: user.profiles, activeId: user.activeId, updatedAt: user.updatedAt }, 409);
  }

  const updatedAt = Math.max(Date.now(), user.updatedAt + 1);
  const next = { ...user, profiles: body.profiles as ProfileJson[], activeId, updatedAt };
  await writeUser(next);
  return json({ updatedAt, activeId });
}
