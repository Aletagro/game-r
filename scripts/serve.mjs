import http from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { bundle } from './bundle.mjs';
const root = await realpath(path.resolve(import.meta.dirname, '..'));
const publicFiles = new Set(['index.html', 'style.css', 'app.js', 'games.js']);
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.woff2':'font/woff2'};
function isPublic(relative) {
  const parts = relative.split(path.sep);
  return !parts.some(part => part.startsWith('.')) && (publicFiles.has(relative) || parts[0] === 'assets' || (parts[0] === 'fruktozavriki' && ['index.html','bundle.js','style.css'].includes(parts[1]) && parts.length === 2) || (parts[0] === 'play' && ['index.html','bundle.js','style.css'].includes(parts[1]) && parts.length === 2));
}
const server = http.createServer(async (req, res) => {
  try {
    const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const resource = name.endsWith('/') ? name + 'index.html' : name;
    const file = path.resolve(root, '.' + resource);
    const relative = path.relative(root, file);
    if (!isPublic(relative)) throw new Error('Not found');
    const resolved = await realpath(file);
    if (!isPublic(path.relative(root, resolved)) || !(await stat(resolved)).isFile()) throw new Error('Not found');
    // Скрипты игр собираем на лету, чтобы правки в модулях были видны сразу.
    const body = path.basename(relative) === 'bundle.js' ? await bundle(path.join(path.dirname(file), 'app.js')) : await readFile(resolved);
    res.writeHead(200, {'Content-Type': types[path.extname(resolved)] || 'application/octet-stream', 'Cache-Control':'no-store'}); res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
});
server.listen(4173, '127.0.0.1', () => console.log('GameR preview: http://127.0.0.1:4173'));
