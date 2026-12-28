import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = await realpath(fileURLToPath(new URL('.', import.meta.url)));
const port = Number(process.env.PORT || 8000);
// Local preview deliberately serves only the frontend, not README, tests,
// chat exports, VCS metadata or arbitrary project files.
const allowed = new Set([
  '/index.html', '/css/styles.css',
  '/js/main.js', '/js/renderer.js', '/js/engine.js', '/js/parser.js',
  '/js/validator.js', '/js/decoder.js', '/js/mappings.js',
  '/assets/plex-regular.ttf', '/assets/plex-bold.ttf', '/assets/dm-mono.ttf',
  '/assets/ibm-plex-sans-OFL.txt', '/assets/dm-mono-OFL.txt'
]);
const mime = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8'
};
const securityHeaders = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
};
function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...securityHeaders, 'Content-Type': 'text/plain; charset=utf-8', ...headers }).end(body);
}
const server = createServer(async (req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      send(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' }); return;
    }
    // Check Host to avoid serving content to arbitrary DNS-rebinding origins.
    const activePort = server.address().port;
    const expectedHost = new Set(['127.0.0.1:' + activePort, 'localhost:' + activePort]);
    if (activePort === 80) { expectedHost.add('127.0.0.1'); expectedHost.add('localhost'); }
    if (!expectedHost.has(req.headers.host)) {
      send(res, 403, 'Forbidden host'); return;
    }
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const requested = pathname === '/' ? '/index.html' : pathname;
    if (!allowed.has(requested)) { send(res, 404, 'Not found'); return; }
    const target = await realpath(resolve(root, '.' + requested));
    if (!target.startsWith(root + sep)) { send(res, 403, 'Forbidden'); return; }
    const data = await readFile(target);
    send(res, 200, req.method === 'HEAD' ? undefined : data, {
      'Content-Type': mime[extname(target)] || 'application/octet-stream',
      'Content-Length': String(data.length)
    });
  } catch {
    send(res, 404, 'Not found');
  }
}).listen(port, '127.0.0.1', function () {
  console.log('CIN Checker running at http://127.0.0.1:' + this.address().port + ' (local only)');
});
