// Local server for development: serves public/ and runs api/*.js the way Vercel does.
// node --env-file=.env.local dev.mjs [folder] [port]
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(process.argv[2] ?? path.join(here, 'public'));
const port = Number(process.argv[3] ?? 3210);
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', webmanifest: 'application/manifest+json', woff2: 'font/woff2', png: 'image/png' };
const config = JSON.parse(await fs.readFile(path.join(here, 'vercel.json'), 'utf8').catch(() => '{}'));
const headers = Object.fromEntries((config.headers ?? []).filter((h) => h.source === '/(.*)').flatMap((h) => h.headers.map((x) => [x.key, x.value])));

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const send = (status, body, extra = {}) => { res.writeHead(status, { ...headers, 'Cache-Control': 'no-cache', ...extra }); res.end(body); };
  try {
    const api = url.pathname.match(/^\/api\/([a-z]+)$/);
    if (api) {
      const mod = await import(pathToFileURL(path.join(here, 'api', api[1] + '.js')));
      const handler = mod[req.method];
      if (!handler) return send(405, 'Method not allowed');
      const body = ['GET', 'HEAD'].includes(req.method) ? undefined : Readable.toWeb(req);
      const r = await handler(new Request(url, { method: req.method, headers: req.headers, body, duplex: 'half' }));
      const h = Object.fromEntries(r.headers);
      if (r.headers.getSetCookie().length) h['set-cookie'] = r.headers.getSetCookie();
      return send(r.status, Buffer.from(await r.arrayBuffer()), h);
    }
    const file = path.join(root, url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname));
    if (!file.startsWith(root + path.sep)) return send(403, '');
    send(200, await fs.readFile(file), { 'Content-Type': TYPES[path.extname(file).slice(1)] ?? 'application/octet-stream' });
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ERR_MODULE_NOT_FOUND') return send(404, 'Not found');
    console.error(e); send(500, 'Error');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
