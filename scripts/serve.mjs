import http from 'node:http';
import { readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
const root = await realpath(path.resolve(import.meta.dirname, '..'));
const publicFiles = new Set(['index.html', 'style.css', 'app.js', 'games.js']);
const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon'};
function isPublic(relative) {
  const parts = relative.split(path.sep);
  return !parts.some(part => part.startsWith('.')) && (publicFiles.has(relative) || parts[0] === 'assets' || (parts[0] === 'fruktozavriki' && ['index.html','app.js','core.js','data.js','style.css'].includes(parts[1]) && parts.length === 2));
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
    res.writeHead(200, {'Content-Type': types[path.extname(resolved)] || 'application/octet-stream', 'Cache-Control':'no-store'}); res.end(await readFile(resolved));
  } catch { res.writeHead(404); res.end('Not found'); }
});
server.listen(4173, '127.0.0.1', () => console.log('GameR preview: http://127.0.0.1:4173'));
