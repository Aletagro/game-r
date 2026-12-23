import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseEnv } from 'node:util';
import { collectFiles, publishFiles } from './deploy-core.mjs';

const root = path.resolve(import.meta.dirname, '..');
const endpoint = 'https://storage.yandexcloud.net';
const args = new Set(process.argv.slice(2));
const dryRun = args.has('--dry-run');
let client;
try {
  for (const arg of args) if (!['--dry-run', '--force'].includes(arg)) throw new Error(`Неизвестный параметр: ${arg}`);
  let local = {};
  try { local = parseEnv(await readFile(path.join(root, '.env.deploy'), 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw new Error('Не удалось прочитать .env.deploy. Проверьте формат и доступ к файлу.'); }
  const setting = name => process.env[name] || local[name];
  const bucket = setting('YC_BUCKET') || 'game-r';
  if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket)) throw new Error('Некорректное имя бакета YC_BUCKET.');
  const files = await collectFiles(path.join(root, 'dist'));
  const megabytes = (files.reduce((total, file) => total + file.size, 0) / 1024 / 1024).toFixed(1);
  console.log(`Yandex Object Storage · бакет ${bucket} · ${files.length} файлов · ${megabytes} МБ`);
  if (dryRun) {
    for (const file of files) console.log(`  ${file.key} (${file.size} байт)`);
    console.log('\nПробный режим: обращений к облаку и загрузки файлов не было.');
  } else {
    const accessKeyId = setting('YC_ACCESS_KEY_ID');
    const secretAccessKey = setting('YC_SECRET_ACCESS_KEY');
    if (!accessKeyId || !secretAccessKey || /^(your-|replace-|YOUR_|REPLACE_)/i.test(accessKeyId) || /^(your-|replace-|YOUR_|REPLACE_)/i.test(secretAccessKey)) {
      throw new Error('Не настроен доступ к Яндексу. Скопируйте .env.deploy.example в .env.deploy и заполните YC_ACCESS_KEY_ID и YC_SECRET_ACCESS_KEY. Пошаговая инструкция — в README.md.');
    }
    const { S3Client, HeadObjectCommand, PutObjectCommand } = await import('@aws-sdk/client-s3');
    client = new S3Client({ endpoint, region: 'ru-central1', forcePathStyle: true,
      credentials: { accessKeyId, secretAccessKey }, maxAttempts: 3,
      requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
    });
    const storage = {
      async head(key) {
        try { return await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }), { abortSignal: AbortSignal.timeout(60000) }); }
        catch (error) { if (error.$metadata?.httpStatusCode === 404 || ['NotFound', 'NoSuchKey'].includes(error.name)) return null; throw error; }
      },
      async put(file) {
        return client.send(new PutObjectCommand({ Bucket: bucket, Key: file.key, Body: file.body,
          ContentType: file.contentType, CacheControl: file.cacheControl, ContentMD5: file.contentMD5,
          Metadata: { 'gamer-sha256': file.sha256 },
        }), { abortSignal: AbortSignal.timeout(60000) });
      },
    };
    const stats = await publishFiles(files, storage, { force: args.has('--force'), onResult: (type, key) => {
      if (type === 'upload') console.log(`  Загружен: ${key}`);
    } });
    console.log(`\nГотово. Загружено: ${stats.uploaded}. Без изменений: ${stats.skipped}.`);
    console.log(`https://${bucket}.website.yandexcloud.net/`);
  }
} catch (error) {
  // SDK messages may contain request details; print only known codes and our own configuration errors.
  const code = error.name;
  if (['AccessDenied', 'InvalidAccessKeyId', 'SignatureDoesNotMatch', 'InvalidToken', 'ExpiredToken'].includes(code)) {
    console.error('Нет доступа к бакету. Проверьте статический ключ и роль storage.uploader у сервисного аккаунта.');
  } else if (code === 'NoSuchBucket') {
    console.error('Бакет не найден. Проверьте YC_BUCKET в .env.deploy.');
  } else if (['AbortError', 'TimeoutError', 'NetworkingError'].includes(code) || ['ENOTFOUND','ECONNRESET','ETIMEDOUT','ECONNREFUSED'].includes(error.code)) {
    console.error('Не удалось связаться с Яндексом. Проверьте интернет и повторите npm run deploy.');
  } else if (error.name === 'Error' && !error.$metadata && !error.code) {
    console.error(error.message);
  } else {
    console.error('Публикация не завершена. Проверьте соединение и права сервисного аккаунта, затем повторите команду.');
  }
  process.exitCode = 1;
} finally { client?.destroy(); }
