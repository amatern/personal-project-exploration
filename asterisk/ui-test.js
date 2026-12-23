// Plays a whole puzzle in a real browser, using the engine only to know the answers.
const { chromium } = require('playwright');
const A = require('./engine.js');
const path = require('path');
const shots = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  for (const [w, h, scheme, tag] of [[1100, 900, 'light', 'desk'], [390, 800, 'dark', 'phone']]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, colorScheme: scheme });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => m.type() === 'error' && errors.push(m.text()));
    await page.goto('file://' + path.resolve('index.html'));
    await page.waitForSelector('#game', { state: 'visible' });
    const p = A.generate(7, 1);
    // half solved, with a notebook, for the picture
    let k = 0;
    for (const [i, e] of p.entries.entries()) {
      if (e.loan || k++ >= 4) continue;
      await page.fill('#g-' + i, e.proto);
      await page.press('#g-' + i, 'Enter');
    }
    await page.fill('#notes-0', 'p > f\nq > ');
    await page.screenshot({ path: `${shots}/${tag}.png` });
    // wrong answers and a false flag say something
    const last = p.entries.map((e, i) => i).filter(i => !p.entries[i].loan).pop();
    await page.fill('#g-' + last, 'zzz'); await page.press('#g-' + last, 'Enter');
    console.log(await page.textContent('#verdict-' + last));
    await page.click('#flag-' + last);
    console.log(await page.textContent('#verdict-' + last));
    for (const [i, e] of p.entries.entries()) {
      if (e.loan) { await page.click('#flag-' + i); continue; }
      if (await page.locator('#g-' + i).getAttribute('readonly') !== null) continue;
      await page.fill('#g-' + i, e.proto); await page.press('#g-' + i, 'Enter');
    }
    console.log(await page.textContent('#progress'));
    await page.click('#home-' + p.other.id); console.log(await page.textContent('#home-msg'));
    await page.click('#home-' + p.home.id);
    await page.locator('#finale').screenshot({ path: `${shots}/${tag}-end.png` });
    // progress survives a reload
    await page.reload(); await page.waitForSelector('#game', { state: 'visible' });
    console.log('after reload finale visible:', await page.isVisible('#epilogue'));
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    console.log(tag, 'sideways overflow', over, 'errors', errors);
    await page.close();
  }
  await browser.close();
})();
