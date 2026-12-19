import { writeFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BookOpen } from 'lucide-react';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: process.env.VEREDA_BROWSER || 'chrome' });
try {
  const page = await browser.newPage();
  const logo = renderToStaticMarkup(createElement(BookOpen, {
    color: '#fbfaf3', size: 290, strokeWidth: 1.65,
  }));
  await page.setContent('<style>body{margin:0;background:#193e31;display:grid;place-items:center;height:100vh}</style>' + logo);
  for (const size of [180, 192, 512]) {
    await page.setViewportSize({ width: size, height: size });
    await page.locator('svg').evaluate((svg, pixels) => {
      svg.style.width = svg.style.height = pixels + 'px';
    }, size * 0.58);
    await writeFile('public/icon-' + size + '.png', await page.screenshot());
  }
} finally {
  await browser.close();
}
