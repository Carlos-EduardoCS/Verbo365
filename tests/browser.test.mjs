import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { chromium } from 'playwright-core';

const appUrl =
  process.env.VEREDA_TEST_URL || new URL('../outputs/index.html', import.meta.url).href;
let browser;

before(async () => {
  browser = await chromium.launch({ channel: process.env.VEREDA_BROWSER || 'chrome' });
});
after(async () => {
  await browser?.close();
});

async function withPage(options, callback) {
  const context = await browser.newContext({
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    ...options,
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.clock.setFixedTime(new Date('2026-01-16T15:00:00.000Z'));
    await page.goto(appUrl);
    await callback(page);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

const navigation = (page, name) =>
  page.getByRole('navigation').getByRole('link', { name, exact: true });
const chapter = (page, name) => page.getByRole('checkbox', { name, exact: true });
const crossBookDay = (page) => page.getByRole('button', { name: /Gênesis 49–50 e Êxodo 1–2/ });

async function toggleChapter(page, name, expected) {
  const checkbox = chapter(page, name);
  await checkbox.locator('..').click();
  assert.equal(await checkbox.isChecked(), expected);
}

async function expectCelebration(page, passage = 'Gênesis 49–50 e Êxodo 1–2') {
  const overlay = page.locator('.day-celebration');
  await overlay.waitFor({ timeout: 3000 });
  await overlay.getByText('Leitura concluída!', { exact: true }).waitFor();
  await overlay.getByText(passage, { exact: true }).waitFor();
  assert.ok(await overlay.evaluate((element) => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    return left <= 1 && top <= 1 && right >= innerWidth - 1 && bottom >= innerHeight - 1;
  }), 'a celebração deve cobrir a tela inteira');
  return overlay;
}

async function observeReadingCheck(scope) {
  return scope.evaluateHandle((element) => {
    const path = element.querySelector('.reading-checkmark');
    const strike = element.querySelector('.reading-strike');
    const read = () => ({
      trace: parseFloat(path.getAttribute('stroke-dasharray')),
      strike: strike ? Number(strike.style.opacity) : null,
    });
    const frames = [];
    const observer = new MutationObserver(() => frames.push(read()));
    observer.observe(path, { attributes: true, attributeFilter: ['stroke-dasharray'] });
    if (strike) observer.observe(strike, { attributes: true, attributeFilter: ['style'] });
    return { read, frames };
  });
}

async function checkDrewInSteps(page, motion, checked) {
  await page.waitForFunction(
    ({ motion, end }) => {
      const { trace, strike } = motion.read();
      return trace === end && (strike === null || strike === end);
    },
    { motion, end: Number(checked) },
    { timeout: 5000 },
  );
  return motion.evaluate(({ frames }) => frames.some(({ trace }) => trace > 0 && trace < 1));
}

async function switchYear(page, from, to) {
  await page.getByRole('button', { name: `Ano do plano: ${from}` }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('spinbutton', { name: 'Ano', exact: true }).fill(String(to));
  await dialog.getByRole('button', { name: 'Usar este ano' }).click();
  await page.getByRole('button', { name: `Ano do plano: ${to}` }).waitFor();
}

test('capítulos, estados do cronograma, continuação e confirmação de livros', async () => {
  await withPage({ viewport: { width: 1440, height: 900 } }, async (page) => {
    await page.getByRole('heading', { name: 'Gênesis 49–50 e Êxodo 1–2' }).waitFor();
    const font = await page.evaluate(async () => {
      await document.fonts.ready;
      const heading = document.querySelector('#reading-reference');
      return [
        getComputedStyle(heading).fontFamily,
        Array.from(document.fonts).some(
          ({ family, status }) => family === 'Poppins' && status === 'loaded',
        ),
      ];
    });
    assert.match(font[0], /Poppins/);
    assert.equal(font[1], true);
    await page.getByRole('button', { name: 'Concluir leitura de hoje' }).click();
    const dialog = page.getByRole('dialog');
    assert.match(await dialog.innerText(), /4 capítulos serão marcados/);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await chapter(page, 'Gênesis 49').isChecked(), false);

    await chapter(page, 'Gênesis 49').focus();
    await page.keyboard.press('Space');
    await toggleChapter(page, 'Gênesis 50', true);
    await navigation(page, 'Cronograma').click();
    assert.match(await crossBookDay(page).innerText(), /Em andamento/);
    await crossBookDay(page).click();
    await toggleChapter(page, 'Êxodo 1', true);
    assert.match(await crossBookDay(page).innerText(), /Em andamento/);
    assert.equal(await page.locator('.day-celebration').count(), 0);
    await toggleChapter(page, 'Êxodo 2', true);
    const overlay = await expectCelebration(page);
    await page.keyboard.press('Escape');
    await overlay.waitFor({ state: 'detached', timeout: 1400 });
    assert.match(await crossBookDay(page).innerText(), /Concluído/);
    assert.equal(await crossBookDay(page).locator('[data-state="complete"] svg').count(), 1);

    await navigation(page, 'Livros').click();
    const genesis = chapter(page, 'Leitura de Gênesis');
    assert.equal(await genesis.getAttribute('aria-checked'), 'mixed');
    await genesis.click();
    assert.match(await dialog.innerText(), /48 capítulos serão marcados/);
    await dialog.getByRole('button', { name: 'Cancelar' }).click();
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await genesis.getAttribute('aria-checked'), 'mixed');
    await genesis.click();
    await dialog.getByRole('button', { name: 'Concluir livro' }).click();
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await genesis.getAttribute('aria-checked'), 'true');
    assert.match(
      await page.getByRole('button', { name: /Gênesis/ }).innerText(),
      /50 de 50 capítulos/,
    );

    await navigation(page, 'Hoje').click();
    assert.match(await page.getByRole('region', { name: 'Onde parei?' }).innerText(), /Êxodo 3/);
    await page.getByRole('button', { name: 'Continuar em ordem' }).click();
    assert.equal(
      await chapter(page, 'Êxodo 3').evaluate((element) => element === document.activeElement),
      true,
    );
    assert.match(await page.getByRole('button', { name: /Gênesis 1–3/ }).innerText(), /Concluído/);
    await navigation(page, 'Livros').click();
    await genesis.click();
    assert.match(await dialog.innerText(), /50 capítulos serão marcados como pendentes/);
    await dialog.getByRole('button', { name: 'Reabrir livro' }).click();
    await dialog.waitFor({ state: 'detached' });
    assert.equal(await genesis.getAttribute('aria-checked'), 'false');
    await page.getByRole('button', { name: /Gênesis/ }).click();
    await toggleChapter(page, 'Gênesis 1', true);
    assert.equal(await genesis.getAttribute('aria-checked'), 'mixed');
    await toggleChapter(page, 'Gênesis 1', false);
    assert.equal(await genesis.getAttribute('aria-checked'), 'false');
    await toggleChapter(page, 'Gênesis 1', true);

    await navigation(page, 'Hoje').click();
    assert.match(
      await page.getByRole('region', { name: 'Seu progresso' }).innerText(),
      /3\s*\/\s*1\.189/,
    );
    assert.match(await page.getByRole('region', { name: 'Seu progresso' }).innerText(), /0,3\s*%/);
    await page.getByRole('button', { name: 'Retomar de onde parei' }).click();
    assert.equal(
      await chapter(page, 'Gênesis 2').evaluate((element) => element === document.activeElement),
      true,
    );
    assert.match(await crossBookDay(page).innerText(), /Em andamento/);
    await page.getByRole('button', { name: 'Voltar para hoje' }).click();
    assert.equal(await crossBookDay(page).getAttribute('aria-expanded'), 'true');
  });
});

test('a aba PDF baixa o plano completo do ano selecionado', async () => {
  await withPage(
    {
      acceptDownloads: true,
      viewport: { width: 375, height: 820 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    },
    async (page) => {
      if (appUrl.startsWith('file:')) await page.context().setOffline(true);
      const pdfTab = navigation(page, 'PDF');
      const target = await pdfTab.boundingBox();
      assert.ok(target.width >= 44 && target.height >= 44);
      await pdfTab.tap();
      await page.getByRole('heading', { name: 'PDF', exact: true }).waitFor();
      assert.equal(await pdfTab.getAttribute('aria-current'), 'page');
      const downloadButton = page.getByRole('button', { name: 'Baixar plano em PDF', exact: true });

      for (const year of [2026, 2028]) {
        if (year !== 2026) await switchYear(page, 2026, year);
        const [download] = await Promise.all([
          page.waitForEvent('download', { timeout: 10000 }),
          downloadButton.tap(),
        ]);
        assert.equal(download.suggestedFilename(), `verbo365-plano-${year}.pdf`);
        const saved = await PDFDocument.load(await readFile(await download.path()));
        assert.equal(saved.getTitle(), `Verbo365 - Plano anual de leitura de ${year}`);
        assert.equal(saved.getPageCount(), 12);
      }
    },
  );
});

test('anos guardam o progresso separadamente, inclusive ao recarregar', async () => {
  await withPage({}, async (page) => {
    await toggleChapter(page, 'Gênesis 49', true);
    await switchYear(page, 2026, 2028);
    assert.match(
      await page.getByRole('region', { name: 'Seu progresso' }).innerText(),
      /0\s*\/\s*1\.189/,
    );
    await navigation(page, 'Cronograma').click();
    await page.getByRole('combobox', { name: 'Mês do cronograma' }).selectOption('1');
    await page.getByRole('button', { name: /29.*ter/i }).waitFor();
    await page.getByRole('button', { name: /29.*ter/i }).click();
    await page.getByRole('button', { name: 'Concluir leitura deste dia' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Concluir leitura', exact: true })
      .click();
    assert.match(await page.getByRole('button', { name: /29.*ter/i }).innerText(), /Concluído/);
    await page.locator('.day-celebration').click({ timeout: 3000 });
    await page.locator('.day-celebration').waitFor({ state: 'detached' });

    await switchYear(page, 2028, 2026);
    await navigation(page, 'Hoje').click();
    assert.equal(await chapter(page, 'Gênesis 49').isChecked(), true);
    await page.reload();
    assert.equal(await chapter(page, 'Gênesis 49').isChecked(), true);
    await switchYear(page, 2026, 2028);
    await navigation(page, 'Cronograma').click();
    await page.getByRole('combobox', { name: 'Mês do cronograma' }).selectOption('1');
    assert.match(await page.getByRole('button', { name: /29.*ter/i }).innerText(), /Concluído/);
    await page.getByRole('button', { name: 'Voltar para hoje' }).click();
    await page.getByRole('button', { name: 'Ano do plano: 2026' }).waitFor();
    assert.equal(await crossBookDay(page).getAttribute('aria-expanded'), 'true');
  });
});

for (const reducedMotion of ['no-preference', 'reduce']) {
  test(`check de livro com movimento ${reducedMotion === 'reduce' ? 'reduzido' : 'ativo'}`, async () => {
    await withPage({ reducedMotion }, async (page) => {
      await navigation(page, 'Livros').click();
      const genesis = chapter(page, 'Leitura de Gênesis');
      const motion = await observeReadingCheck(genesis.locator('..'));

      await genesis.click();
      assert.deepEqual(await motion.evaluate(({ read }) => read()), { trace: 0, strike: 0 });
      await page.getByRole('dialog').getByRole('button', { name: 'Concluir livro' }).click();
      assert.equal(await checkDrewInSteps(page, motion, true), reducedMotion === 'no-preference');

      await motion.evaluate(({ frames }) => {
        frames.length = 0;
      });
      await genesis.click();
      await page.getByRole('dialog').getByRole('button', { name: 'Reabrir livro' }).click();
      assert.equal(await checkDrewInSteps(page, motion, false), reducedMotion === 'no-preference');
      assert.equal(await genesis.getAttribute('aria-checked'), 'false');
    });
  });
}

test('checks de capítulos e conclusão do dia animam nas três telas', async () => {
  await withPage({ reducedMotion: 'no-preference' }, async (page) => {
    const today = await observeReadingCheck(chapter(page, 'Gênesis 49').locator('..'));
    await toggleChapter(page, 'Gênesis 49', true);
    assert.equal(await checkDrewInSteps(page, today, true), true, 'capítulo em Hoje');

    await navigation(page, 'Cronograma').click();
    const day = crossBookDay(page);
    await day.click();
    await toggleChapter(page, 'Gênesis 50', true);
    await toggleChapter(page, 'Êxodo 1', true);
    assert.match(await day.innerText(), /Em andamento/);
    const lastChapter = await observeReadingCheck(chapter(page, 'Êxodo 2').locator('..'));
    const dayStatus = await observeReadingCheck(day.locator('.day-status'));
    await toggleChapter(page, 'Êxodo 2', true);
    assert.equal(await checkDrewInSteps(page, lastChapter, true), true, 'capítulo em Cronograma');
    assert.equal(
      await checkDrewInSteps(page, dayStatus, true),
      true,
      'indicador de conclusão do dia',
    );
    assert.match(await day.innerText(), /Concluído/);

    await navigation(page, 'Livros').click();
    await page
      .getByRole('region', { name: 'Antigo Testamento' })
      .getByRole('button', { name: /Gênesis/ })
      .click();
    const compactChapter = await observeReadingCheck(chapter(page, 'Gênesis 1').locator('..'));
    await toggleChapter(page, 'Gênesis 1', true);
    assert.equal(await checkDrewInSteps(page, compactChapter, true), true, 'capítulo em Livros');
    await compactChapter.evaluate(({ frames }) => {
      frames.length = 0;
    });
    await toggleChapter(page, 'Gênesis 1', false);
    assert.equal(
      await checkDrewInSteps(page, compactChapter, false),
      true,
      'capítulo desmarcado em Livros',
    );
  });
});

async function checkCompletionFeedback(page, completeReading, shouldAnimate) {
  const feedback = await page.locator('.complete-button-feedback').evaluateHandle((element) => {
    const button = element.closest('button');
    const sample = { frames: [], settled: false };
    let startedAt;

    function recordFrame(now) {
      if (button.getAttribute('aria-disabled') === 'true') {
        startedAt ??= now;
        const { opacity, transform } = getComputedStyle(element);
        sample.frames.push({
          opacity: Number(opacity),
          moved: transform !== 'none' && !new DOMMatrixReadOnly(transform).isIdentity,
        });
        sample.settled = now - startedAt >= 500;
      }
      if (!sample.settled) requestAnimationFrame(recordFrame);
    }

    requestAnimationFrame(recordFrame);
    return sample;
  });

  await completeReading();
  const finished = page.getByRole('button', { name: 'Leitura concluída', exact: true });
  assert.equal(await finished.isDisabled(), true);
  await page.waitForFunction((sample) => sample.settled, feedback, { timeout: 5000 });
  const { frames } = await feedback.jsonValue();
  assert.equal(
    frames.some(({ opacity, moved }) => opacity < 0.99 || moved),
    shouldAnimate,
  );
  assert.deepEqual(frames.at(-1), { opacity: 1, moved: false });
}

for (const reducedMotion of ['no-preference', 'reduce']) {
  test(`feedback de conclusão do dia com movimento ${reducedMotion === 'reduce' ? 'reduzido' : 'ativo'}`, async () => {
    await withPage({ reducedMotion }, async (page) => {
      await page.getByRole('button', { name: 'Concluir leitura de hoje' }).click();
      const confirm = page
        .getByRole('dialog')
        .getByRole('button', { name: 'Concluir leitura', exact: true });
      await checkCompletionFeedback(page, () => confirm.click(), reducedMotion === 'no-preference');
      const overlay = await expectCelebration(page);
      if (reducedMotion === 'reduce') {
        assert.equal(await overlay.evaluate((element) => element.getAnimations({ subtree: true }).length), 0);
      }
      await overlay.waitFor({ state: 'detached', timeout: 4000 });

      if (reducedMotion === 'no-preference') {
        await navigation(page, 'Cronograma').click();
        const day = crossBookDay(page);
        await day.click();
        await toggleChapter(page, 'Êxodo 2', false);
        await checkCompletionFeedback(page, () => toggleChapter(page, 'Êxodo 2', true), true);
        await expectCelebration(page);
        assert.match(await day.innerText(), /Concluído/);
      }
    });
  });
}

test('Hoje só celebra o último capítulo, aceita toque e não repete ao recarregar', async () => {
  await withPage(
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    async (page) => {
      for (const name of ['Gênesis 49', 'Gênesis 50', 'Êxodo 1']) {
        await toggleChapter(page, name, true);
        assert.equal(await page.locator('.day-celebration').count(), 0);
      }
      await chapter(page, 'Êxodo 2').locator('..').tap();
      const overlay = await expectCelebration(page);
      await overlay.tap();
      await overlay.waitFor({ state: 'detached', timeout: 1400 });
      await page.reload();
      await page.getByRole('button', { name: 'Leitura concluída', exact: true }).waitFor();
      assert.equal(await overlay.count(), 0);
      await toggleChapter(page, 'Êxodo 2', false);
      assert.equal(await overlay.count(), 0);
    },
  );
});

test('o diálogo anima a entrada e permanece montado durante a saída', async () => {
  await withPage({ reducedMotion: 'no-preference' }, async (page) => {
    const trigger = page.getByRole('button', { name: 'Concluir leitura de hoje' });
    await page.locator('.startup-intro').waitFor({ state: 'hidden' });
    const motion = await page.evaluateHandle(() => {
      const sample = { entered: false, open: false, closing: false, exited: false };
      function observe() {
        const dialog = document.querySelector('dialog[open]');
        if (dialog) {
          const opacity = Number(getComputedStyle(dialog).opacity);
          if (dialog.dataset.closing === 'true') {
            sample.closing = true;
            if (opacity > 0 && opacity < 1) sample.exited = true;
          } else {
            if (opacity > 0 && opacity < 1) sample.entered = true;
            if (opacity === 1) sample.open = true;
          }
        }
        if (dialog || !sample.open) requestAnimationFrame(observe);
      }
      requestAnimationFrame(observe);
      return sample;
    });
    await trigger.click();
    await page.waitForFunction((sample) => sample.open, motion, { timeout: 4000 });
    await page.keyboard.press('Escape');
    await page.locator('dialog').waitFor({ state: 'detached', timeout: 2000 });
    assert.deepEqual(await motion.jsonValue(), {
      entered: true, open: true, closing: true, exited: true,
    });
    assert.ok(await trigger.evaluate((button) => button === document.activeElement));
    assert.equal(await page.locator('.day-celebration').count(), 0);
  });
});

test('logo animado na abertura e transição a cada troca de página', async () => {
  await withPage(
    {
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'no-preference',
    },
    async (page) => {
      await page.addInitScript(() => {
        window.veredaAnimations = [];
        document.addEventListener('animationstart', ({ animationName, target }) => {
          window.veredaAnimations.push({
            name: animationName,
            opening: Boolean(target.closest('.startup-intro')),
          });
        });
      });
      await page.reload();
      await page.waitForFunction(() =>
        window.veredaAnimations.some(
          ({ name, opening }) => name === 'vereda-book-trace' && opening,
        ),
      );
      const intro = page.locator('.startup-intro');
      assert.equal(
        await intro.evaluate((element) => getComputedStyle(element).animationDuration),
        '3.5s',
      );
      await intro.waitFor({ state: 'hidden' });

      for (const name of ['Cronograma', 'Livros', 'Hoje']) {
        const before = await page.evaluate(
          () => window.veredaAnimations.filter(({ name }) => name === 'vereda-page-enter').length,
        );
        await navigation(page, name).tap();
        await page.getByRole('heading', { name, exact: true }).waitFor();
        assert.equal(
          await page
            .getByRole('main')
            .evaluate((element) => getComputedStyle(element).animationDuration),
          '1s',
        );
        await page.waitForFunction(
          (count) =>
            window.veredaAnimations.filter(({ name }) => name === 'vereda-page-enter').length >
            count,
          before,
        );
      }

      const action = await page
        .getByRole('button', { name: 'Concluir leitura de hoje' })
        .boundingBox();
      const nav = await navigation(page, 'Hoje').boundingBox();
      assert.ok(action.height >= 44 && action.y + action.height <= nav.y);
      const openings = await page.evaluate(
        () => window.veredaAnimations.filter(({ name }) => name === 'vereda-intro').length,
      );
      assert.equal(openings, 1);

      await page.goBack();
      await page.getByRole('heading', { name: 'Livros', exact: true }).waitFor();
      assert.equal(await navigation(page, 'Livros').getAttribute('aria-current'), 'page');
    },
  );
});

for (const { width, height, isMobile } of [
  { width: 320, height: 820, isMobile: true },
  { width: 375, height: 820, isMobile: true },
  { width: 414, height: 820, isMobile: true },
  { width: 768, height: 820, isMobile: false },
  { width: 844, height: 390, isMobile: true },
]) {
  test(`navegação responsiva e alvos de toque em ${width} × ${height}`, async () => {
    await withPage(
      { viewport: { width, height }, isMobile, hasTouch: true, reducedMotion: 'reduce' },
      async (page) => {
        const link = navigation(page, 'Cronograma');
        assert.equal(await page.locator('.startup-intro').isVisible(), false);
        assert.equal(
          await page.getByRole('main').evaluate((main) => getComputedStyle(main).animationName),
          'none',
        );
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        const box = await link.boundingBox();
        assert.ok(box.width >= 44 && box.height >= 44);
        if (isMobile) {
          assert.ok(box.y + box.height >= height - 12);
          const action = await page
            .getByRole('button', { name: 'Concluir leitura de hoje' })
            .boundingBox();
          assert.ok(action.height >= 44 && action.y + action.height <= box.y);
        }
        await link.tap();
        const select = page.getByRole('combobox', { name: 'Mês do cronograma' });
        await select.selectOption('11');
        await page.getByText('Apocalipse 19–22', { exact: true }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Próximo mês' }).isDisabled(), true);
        await navigation(page, 'Livros').tap();
        await page.getByRole('heading', { name: 'Novo Testamento' }).waitFor();
        await page.getByRole('button', { name: /Gênesis/ }).tap();
        await chapter(page, 'Gênesis 1').locator('..').tap();
        assert.equal(await chapter(page, 'Gênesis 1').isChecked(), true);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        await navigation(page, 'Hoje').tap();
        await page.getByRole('button', { name: 'Concluir leitura de hoje' }).tap();
        await page
          .getByRole('dialog')
          .getByRole('button', { name: 'Concluir leitura', exact: true })
          .tap();
        assert.equal(
          await page.getByRole('button', { name: 'Leitura concluída' }).isDisabled(),
          true,
        );
      },
    );
  });
}
