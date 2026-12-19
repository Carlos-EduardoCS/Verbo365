import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const server = createServer(async (request, response) => {
  const path = request.url === '/' ? 'index.html' : request.url.slice(1);
  const type = {
    'index.html': 'text/html; charset=utf-8',
    'sw.js': 'text/javascript',
    'manifest.webmanifest': 'application/manifest+json',
    'icon-180.png': 'image/png',
    'icon-192.png': 'image/png',
    'icon-512.png': 'image/png',
  }[path];
  if (!type) return response.writeHead(404).end();
  response.setHeader('Content-Type', type);
  response.end(await readFile(new URL('../outputs/' + path, import.meta.url)));
});

let browser, url;
before(async () => {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  url = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({ channel: process.env.VEREDA_BROWSER || 'chrome' });
});
after(async () => {
  await browser?.close();
  server.close();
});

test('instalação, tela de visitante e acesso offline', { timeout: 22000 }, async () => {
  const page = await browser.newPage({ viewport: { width: 320, height: 760 }, reducedMotion: 'reduce' });
  page.setDefaultTimeout(5000);
  await page.goto(url);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  const manifest = await page.evaluate(async () => (await fetch('/manifest.webmanifest')).json());
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.short_name, 'Verbo365');
  await page.getByRole('button', { name: 'Instalar aplicativo' }).click();
  if (await page.getByRole('dialog').count()) await page.getByText('Entendi').click();
  await page.getByRole('link', { name: 'Feed' }).click();
  await page.getByText('Entrar para participar').waitFor();
  await page.context().setOffline(true);
  await page.reload();
  await page.getByText('Entrar para participar').waitFor();
  await page.getByRole('link', { name: 'Livros' }).click();
  await page.getByText('Gênesis', { exact: true }).first().waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  await page.close();
});

test('conta simulada sincroniza capítulos e publica ou remove uma reflexão', { timeout: 25000 }, async () => {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(6500);
  const id = '00000000-1111-4444-a111-555555555555';
  const read = new Set();
  const posts = [];
  await page.addInitScript((id) => {
    localStorage.setItem('sb-gziuxgxtaxwrvfyprjlb-auth-token', JSON.stringify({
      access_token: 'local-test', refresh_token: 'local', expires_at: Math.floor(Date.now() / 1000) + 7200,
      user: { id, email: 'teste@example.invalid', email_confirmed_at: new Date().toISOString() },
    }));
  }, id);
  await page.route('https://*.supabase.co/**', async (route) => {
    const request = route.request();
    const endpoint = new URL(request.url()).pathname;
    let json = [];
    if (endpoint.endsWith('/year_progress')) json = [...read];
    if (endpoint.endsWith('/read_chapters') && request.method() === 'POST') {
      for (const row of request.postDataJSON()) read.add(row.chapter);
    }
    if (endpoint.endsWith('/reflections')) {
      if (request.method() === 'POST') posts.push({ ...request.postDataJSON(), id: 'one', created_at: new Date().toISOString() });
      if (request.method() === 'DELETE') posts.pop();
      json = posts;
    }
    await route.fulfill({ json });
  });
  await page.goto(url);
  await page.getByText('Salvo na sua conta').waitFor();
  await page.getByRole('checkbox').first().locator('..').click();
  await page.getByText('Salvo na sua conta').waitFor();
  assert.equal(read.size, 1);
  await page.reload();
  await page.getByText('Salvo na sua conta').waitFor();
  assert.ok(await page.getByRole('checkbox').first().isChecked());
  await page.getByRole('link', { name: 'Feed' }).click();
  await page.getByLabel('Nome público').fill('Lia');
  await page.getByLabel('Sua reflexão').fill('Minha reflexão de hoje.');
  await page.getByRole('button', { name: 'Publicar', exact: true }).click();
  await page.locator('article').getByText('Minha reflexão de hoje.').waitFor();
  const remove = page.getByRole('button', { name: 'Excluir reflexão' });
  const dialog = page.getByRole('dialog');
  await remove.click();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(posts.length, 1);
  assert.ok(await page.locator('article').getByText('Minha reflexão de hoje.').isVisible());
  await remove.click();
  await dialog.getByRole('button', { name: 'Excluir', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  await page.getByText('Reflexão excluída.').waitFor();
  assert.equal(posts.length, 0);
  await page.close();
});
