import { createHash } from 'node:crypto';
import { lstat, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.avif': 'image/avif',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

export async function collectFiles(directory) {
  const files = [];
  async function walk(current) {
    for (const name of (await readdir(current)).sort()) {
      if (name.startsWith('.')) continue;
      const absolute = path.join(current, name);
      const info = await lstat(absolute);
      if (info.isSymbolicLink()) throw new Error('В dist найдена символическая ссылка. Публикация остановлена.');
      if (info.isDirectory()) { await walk(absolute); continue; }
      const key = path.relative(directory, absolute).split(path.sep).join('/');
      const contentType = types[path.extname(name).toLowerCase()];
      if (!contentType) throw new Error(`Неожиданный тип файла в dist: ${key}`);
      const body = await readFile(absolute);
      const isCode = /\.(?:html|css|js|json|webmanifest)$/.test(key);
      files.push({ key, body, size: body.length, contentType,
        cacheControl: isCode ? 'no-cache' : 'public, max-age=3600',
        sha256: createHash('sha256').update(body).digest('hex'),
        contentMD5: createHash('md5').update(body).digest('base64'),
        phase: (key === 'index.html' || key.endsWith('/index.html')) ? 2 : isCode ? 1 : 0,
      });
    }
  }
  await walk(directory);
  for (const key of ['index.html', 'style.css', 'app.js', 'games.js']) {
    if (!files.some(file => file.key === key)) throw new Error(`В сборке отсутствует ${key}`);
  }
  return files.sort((a, b) => a.phase - b.phase || a.key.localeCompare(b.key));
}

// Storage is injected so the upload ordering can be tested without cloud access.
export async function publishFiles(files, storage, { force = false, onResult = () => {} } = {}) {
  const stats = { uploaded: 0, skipped: 0 };
  for (const phase of [0, 1, 2]) {
    const queue = files.filter(file => file.phase === phase);
    let next = 0;
    let failed = false;
    const workers = Array.from({ length: Math.min(4, queue.length) }, async () => {
      while (!failed && next < queue.length) {
        const file = queue[next++];
        try {
          const remote = force ? null : await storage.head(file.key);
          const unchanged = remote?.Metadata?.['gamer-sha256'] === file.sha256
            && remote.ContentLength === file.size && remote.ContentType === file.contentType
            && remote.CacheControl === file.cacheControl;
          if (unchanged) { stats.skipped++; onResult('skip', file.key); continue; }
          await storage.put(file);
          stats.uploaded++; onResult('upload', file.key);
        } catch (error) { failed = true; throw error; }
      }
    });
    const settled = await Promise.allSettled(workers);
    const failure = settled.find(result => result.status === 'rejected');
    if (failure) throw failure.reason;
  }
  return stats;
}
