import { json, readSessionEmail } from '../../server/store.js';

export async function GET(request: Request): Promise<Response> {
  const email = readSessionEmail(request);
  if (!email) return json({ error: '未登录' }, 401);
  return json({ email });
}
