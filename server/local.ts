import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, sep, extname } from 'node:path';
import { aiReview } from '../lib/ai.ts';

const root = fileURLToPath(new URL('../dist/client/', import.meta.url));
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};
export function makeServer(
  options: { port?: number; reviewer?: typeof aiReview } = {},
) {
  const port = options.port ?? 4173;
  let active = false;
  function json(res: ServerResponse, status: number, body: unknown) {
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    });
    res.end(JSON.stringify(body));
  }
  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    const allowedHosts = ['127.0.0.1:' + port, 'localhost:' + port];
    if (!allowedHosts.includes(req.headers.host ?? ''))
      return json(res, 403, { error: 'Unrecognized host.' });
    if (
      req.headers.origin &&
      !allowedHosts.map((h) => 'http://' + h).includes(req.headers.origin)
    )
      return json(res, 403, {
        error: 'Cross-origin requests are not allowed.',
      });
    let url: URL;
    try {
      url = new URL(req.url ?? '/', 'http://127.0.0.1');
    } catch {
      return json(res, 400, { error: 'Invalid request target.' });
    }
    if (url.pathname === '/api/health')
      return json(res, 200, {
        mode: 'local',
        model: process.env.OLLAMA_MODEL ?? 'qwen3:4b',
      });
    if (url.pathname === '/api/review') {
      if (req.method !== 'POST') return json(res, 405, { error: 'Use POST.' });
      const mediaType = req.headers['content-type']
        ?.split(';', 1)[0]
        .trim()
        .toLowerCase();
      if (mediaType !== 'application/json')
        return json(res, 415, { error: 'Use application/json.' });
      if (active)
        return json(res, 429, {
          error: 'Another AI review is running. Please wait.',
        });
      active = true;
      const chunks: Buffer[] = [];
      let bytes = 0;
      try {
        for await (const chunk of req) {
          const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          bytes += buffer.length;
          if (bytes > 500000)
            return json(res, 413, { error: 'Request exceeds 500 KB.' });
          chunks.push(buffer);
        }
        const raw = Buffer.concat(chunks).toString('utf8');
        let input: unknown;
        try {
          input = JSON.parse(raw);
        } catch {
          return json(res, 400, { error: 'Invalid JSON.' });
        }
        const result = await (options.reviewer ?? aiReview)(input, {
          baseUrl: process.env.OLLAMA_BASE_URL,
          model: process.env.OLLAMA_MODEL,
        });
        json(res, 200, result);
      } catch (e) {
        const message = (e as Error).message;
        json(res, 422, {
          error:
            message === 'fetch failed'
              ? 'Cannot reach Ollama. Start Ollama and pull the configured model, then try again.'
              : (e as Error).name === 'TimeoutError'
                ? 'The model timed out. Try fewer sentences or a smaller model.'
                : message,
        });
      } finally {
        active = false;
      }
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD')
      return json(res, 405, { error: 'Method not allowed.' });
    try {
      const decoded = decodeURIComponent(url.pathname);
      if (decoded.includes('\\') || decoded.includes('\0'))
        return json(res, 400, { error: 'Invalid path.' });
      const file = resolve(
        root,
        '.' + (decoded.endsWith('/') ? decoded + 'index.html' : decoded),
      );
      if (!file.startsWith(root.endsWith(sep) ? root : root + sep))
        return json(res, 403, { error: 'Forbidden.' });
      const data = await readFile(file);
      res.writeHead(200, {
        'Content-Type': types[extname(file)] ?? 'application/octet-stream',
      });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch {
      json(res, 404, {
        error: 'Not found. Run npm run build before starting the local server.',
      });
    }
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const port = Number(process.env.PORT ?? 4173);
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error('PORT must be an integer from 1024 to 65535.');
  makeServer({ port }).listen(port, '127.0.0.1', () =>
    console.log('Traceglass local AI: http://127.0.0.1:' + port),
  );
}
