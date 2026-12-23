import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { collectFiles, publishFiles } from './deploy-core.mjs';

async function fixture(fn) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'gamer-deploy-'));
  try {
    await mkdir(path.join(directory, 'assets'));
    await Promise.all(['index.html', 'style.css', 'app.js', 'games.js', 'assets/logo.png', '.env.deploy'].map(name => writeFile(path.join(directory, name), `fixture:${name}`)));
    await fn(directory, await collectFiles(directory));
  } finally { await rm(directory, { recursive: true, force: true }); }
}
function remote(file) { return { Metadata: {'gamer-sha256': file.sha256}, ContentLength: file.size, ContentType: file.contentType, CacheControl: file.cacheControl }; }

test('credentials are excluded and symlinks cannot escape the deploy directory', async () => {
  await fixture(async (directory, files) => {
    assert.equal(files.length, 5);
    assert.ok(files.every(file => !file.key.includes('.env')));
    assert.equal(files.find(file => file.key === 'assets/logo.png').contentType, 'image/png');
    await symlink(path.join(directory, '.env.deploy'), path.join(directory, 'assets/leak.txt'));
    await assert.rejects(collectFiles(directory), /символическая ссылка/);
  });
});
test('assets finish before scripts; index is published last; unchanged files are skipped', async () => {
  await fixture(async (_directory, files) => {
    const uploaded = [];
    const stats = await publishFiles(files, { head: async key => key === 'style.css' ? remote(files.find(file => file.key === key)) : null,
      put: async file => { uploaded.push(file.key); } });
    assert.deepEqual(stats, { uploaded: 4, skipped: 1 });
    assert.equal(uploaded[0], 'assets/logo.png');
    assert.equal(uploaded.at(-1), 'index.html');
    const untouched = await publishFiles(files, {head: async key => remote(files.find(file => file.key === key)), put: async () => assert.fail('Unexpected upload')});
    assert.deepEqual(untouched, { uploaded: 0, skipped: 5 });
  });
});
test('an upload failure prevents publishing the dependent scripts and homepage', async () => {
  await fixture(async (_directory, files) => {
    const uploaded = [];
    await assert.rejects(publishFiles(files, { head: async () => null, put: async file => { uploaded.push(file.key); throw new Error('simulated network failure'); } }), /simulated network failure/);
    assert.deepEqual(uploaded, ['assets/logo.png']);
  });
});
test('metadata changes and force refresh replace objects even when bytes are unchanged', async () => {
  await fixture(async (_directory, files) => {
    const logo = files.find(file => file.key === 'assets/logo.png');
    const stats = await publishFiles([logo], { head: async () => ({...remote(logo), ContentType:'application/octet-stream'}), put: async () => {} });
    assert.equal(stats.uploaded, 1);
    const forced = await publishFiles(files, { head: async () => assert.fail('Force should not need HEAD'), put: async () => {} }, {force:true});
    assert.equal(forced.uploaded, files.length);
  });
});
