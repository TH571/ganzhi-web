// 云同步客户端：账号接口 + 档案合并规则。
// 服务端：Vercel Functions（/api/auth/*、/api/profiles），数据存 Vercel Blob 私有对象。
import type { Profile } from './core/types';

export interface RemoteProfiles {
  profiles: Profile[];
  activeId: string | null;
  updatedAt: number;
}

export class ApiError extends Error {
  status: number;
  data: unknown;
  constructor(status: number, data: unknown, message?: string) {
    super(message || `HTTP ${status}`);
    this.status = status;
    this.data = data;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, null, '网络不可用，请检查网络后重试');
  }
  let data: unknown = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

export const authApi = {
  async me(): Promise<{ email: string }> {
    try {
      const d = await request<{ email?: unknown }>('GET', '/api/auth/me');
      if (!d || typeof d.email !== 'string') throw new ApiError(0, null, 'no-api');
      return { email: d.email };
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) throw e;
      throw new ApiError(0, null, 'unavailable');
    }
  },
  async login(email: string, password: string): Promise<{ email: string }> {
    const d = await request<{ email: string }>('POST', '/api/auth/login', { email, password });
    return { email: d.email };
  },
  async register(email: string, password: string): Promise<{ email: string }> {
    const d = await request<{ email: string }>('POST', '/api/auth/register', { email, password });
    return { email: d.email };
  },
  async logout(): Promise<void> {
    await request('POST', '/api/auth/logout');
  },
};

export const profilesApi = {
  get: (): Promise<RemoteProfiles> => request<RemoteProfiles>('GET', '/api/profiles'),
  put: (profiles: Profile[], activeId: string | null, baseUpdatedAt?: number) =>
    request<{ updatedAt: number; activeId: string | null }>('PUT', '/api/profiles', { profiles, activeId, baseUpdatedAt }),
};

/** 把接口错误翻译成给用户看的话 */
export function apiErrorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.status === 0) return e.message === 'unavailable' ? '同步服务当前不可用，档案已保存在本机' : e.message;
    const d = e.data as { error?: string } | null;
    if (e.status === 401) return '登录已过期，请重新登录';
    if (e.status === 429) return d?.error || '尝试次数过多，请稍后再试';
    if (d?.error && d.error !== 'conflict') return d.error;
    return '请求失败，请稍后再试';
  }
  return '出错了，请稍后再试';
}

const stampOf = (p: Profile): number => p.updatedAt ?? p.createdAt ?? 0;

/** 合并两份档案列表：同 id 取更新时间较新者 */
export function mergeProfiles(local: Profile[], remote: Profile[]): Profile[] {
  const map = new Map<string, Profile>();
  for (const p of local) map.set(p.id, p);
  for (const p of remote) {
    const cur = map.get(p.id);
    if (!cur || stampOf(p) >= stampOf(cur)) map.set(p.id, p);
  }
  return [...map.values()];
}

/** 同步用的内容指纹：判断是否有真实变化，避免无意义的写入 */
export function syncSignature(profiles: Profile[], activeId: string | null): string {
  return JSON.stringify([activeId, profiles.map((p) => [p.id, p.name, p.updatedAt ?? 0, p.birth])]);
}
