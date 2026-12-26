// 本地联调：不依赖 vercel dev，直接把 api/ 下的处理函数挂到本地 HTTP 服务上。
// 用法：npm run api:dev（需要 .env.local 里有 BLOB_READ_WRITE_TOKEN 与 AUTH_SECRET）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import * as register from '../api/auth/register.js';
import * as login from '../api/auth/login.js';
import * as logout from '../api/auth/logout.js';
import * as me from '../api/auth/me.js';
import * as profiles from '../api/profiles.js';

const root = path.resolve(process.cwd());
const envFile = path.join(root, '.env.local');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) process.env[m[1]] = m[2].replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
  }
}

const routes: Record<string, Record<string, (req: Request) => Promise<Response>>> = {
  '/api/auth/register': register,
  '/api/auth/login': login,
  '/api/auth/logout': logout,
  '/api/auth/me': me,
  '/api/profiles': profiles,
};

const port = Number(process.env.API_PORT || 4188);
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const mod = routes[url.pathname];
    const fn = mod?.[req.method || 'GET'];
    if (!fn) { res.writeHead(404, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: 'not found' })); return; }
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) v.forEach((x) => headers.append(k, x)); else if (v) headers.set(k, v);
    }
    const request = new Request(url.toString(), { method: req.method, headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body });
    const response: Response = await fn(request);
    const out: Record<string, string> = {};
    response.headers.forEach((v, k) => { out[k] = v; });
    res.writeHead(response.status, out);
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (e) {
    console.error(e);
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'internal error: ' + (e as Error).message }));
  }
});
server.listen(port, '127.0.0.1', () => console.log(`dev api on http://127.0.0.1:${port}`));
