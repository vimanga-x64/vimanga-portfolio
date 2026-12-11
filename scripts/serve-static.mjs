import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';

const root = process.cwd();
const port = Number(process.env.PORT || 4173);

function loadDotEnv() {
  const file = join(root, '.env');
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    const value = match[2].replace(/^(['"])(.*)\1$/, '$2');
    if (!(match[1] in process.env)) process.env[match[1]] = value;
  }
}
loadDotEnv();

const types = {
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.html': 'text/html; charset=utf-8',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.spline': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
};

const MAX_BODY = 32 * 1024;

function readBody(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    request.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('too_large'));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    request.on('error', reject);
  });
}

async function handleChatApi(request, response) {
  const origin = request.headers.origin;
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'content-type';
  }

  if (request.method === 'OPTIONS') {
    response.writeHead(204, headers).end();
    return;
  }
  if (request.method !== 'POST') {
    response.writeHead(405, headers).end(JSON.stringify({ error: 'method_not_allowed' }));
    return;
  }

  try {
    const payload = JSON.parse(await readBody(request));
    const { chatReply } = await import(new URL('../api/chat.mjs', import.meta.url));
    const result = await chatReply({ history: payload?.history, env: process.env });
    response.writeHead(result.status, headers).end(JSON.stringify(result.json));
  } catch (error) {
    const status = error?.message === 'too_large' ? 413 : 400;
    response
      .writeHead(status, headers)
      .end(JSON.stringify({ error: status === 413 ? 'payload_too_large' : 'invalid_json' }));
  }
}

createServer(async (request, response) => {
  // A stray "//" or a bad percent escape must not take the preview server down.
  let requestUrl;
  let requestPath;
  try {
    requestUrl = new URL((request.url || '/').replace(/^\/+/, '/'), 'http://localhost');
    requestPath = decodeURIComponent(requestUrl.pathname);
  } catch {
    response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Bad request');
    return;
  }
  if (process.env.LOG_REQUESTS === '1') process.stdout.write(`${request.method} ${requestPath}\n`);

  if (requestPath === '/api/chat') {
    await handleChatApi(request, response);
    return;
  }

  const relativePath = requestPath === '/' ? 'index.html' : requestPath.replace(/^\/+/, '');
  let filePath = normalize(join(root, relativePath));

  if (!filePath.startsWith(root)) {
    response.writeHead(403).end('Forbidden');
    return;
  }

  try {
    if (statSync(filePath).isDirectory()) {
      if (!requestPath.endsWith('/')) {
        response.writeHead(308, { Location: `${requestUrl.pathname}/${requestUrl.search}` }).end();
        return;
      }
      filePath = join(filePath, 'index.html');
    }
    if (!statSync(filePath).isFile()) throw new Error('Not a file');
    response.writeHead(200, {
      'Content-Type': types[extname(filePath).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    createReadStream(filePath).pipe(response);
  } catch {
    const notFound = join(root, '404.html');
    if (existsSync(notFound)) {
      response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      createReadStream(notFound).pipe(response);
      return;
    }
    response.writeHead(404).end('Not found');
  }
}).listen(port, '127.0.0.1', () => {
  process.stdout.write(`Portfolio preview: http://127.0.0.1:${port}\n`);
  process.stdout.write(
    process.env.GROQ_API_KEY
      ? 'AI chat: Groq key detected\n'
      : process.env.CHAT_MOCK
        ? 'AI chat: mock mode\n'
        : 'AI chat: no GROQ_API_KEY in .env — widget falls back to keyword answers\n'
  );
});
