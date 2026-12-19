import { copyFile, mkdir, readdir } from 'node:fs/promises';

const destination = 'work/site';
await mkdir(destination, { recursive: true });
const files = ['index.html', 'manifest.webmanifest', 'sw.js', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
for (const file of files) {
  await copyFile('outputs/' + file, destination + '/' + file);
}
for (const file of await readdir(destination)) {
  if (!['.vercel', '.gitignore', '.env.local', '.vercelignore'].includes(file) && !files.includes(file)) {
    throw new Error('Confira o arquivo inesperado em work/site/ antes de publicar: ' + file);
  }
}
