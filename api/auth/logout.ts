import { json, clearCookie } from '../../server/store.js';

export async function POST(): Promise<Response> {
  return json({ ok: true }, 200, { 'set-cookie': clearCookie() });
}
