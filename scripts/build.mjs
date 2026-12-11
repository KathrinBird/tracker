import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
const source = path.join(root, 'public'),
  dist = path.join(root, 'dist');
async function walk(dir, prefix = '') {
  const list = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const name = prefix + entry.name;
    if (entry.isDirectory()) list.push(...(await walk(path.join(dir, entry.name), name + '/')));
    else list.push(name);
  }
  return list.sort();
}
const files = await walk(source);
const worker = await readFile(new URL('./worker.template', import.meta.url), 'utf8');
const hash = createHash('sha256').update(worker);
for (const name of files) hash.update(name).update(await readFile(path.join(source, name)));
await mkdir(dist, { recursive: true });
await cp(source, dist, { recursive: true });
const version = hash.digest('hex').slice(0, 16);
await writeFile(
  path.join(dist, 'sw.js'),
  worker.replace('__HASH__', version).replace('__FILES__', JSON.stringify(files.map((f) => '/' + f))),
);
console.log('Збірка ' + version + ' · ' + files.length + ' локальних ресурсів → dist/');
