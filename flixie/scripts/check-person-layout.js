// Run with playwright-cli run-code --filename=scripts/check-person-layout.js
// after opening the local scripts/preview-person-page-fixture.mjs preview.
async page => {
  const url = 'http://127.0.0.1:4275/people/525';
  if (!page.url().startsWith(url)) throw Error('Open the local person fixture first');
  for (const guest of [true, false]) {
    const open = async (options = '') => {
      await page.goto(url + '?' + (guest ? 'guest=1&' : '') + options);
      await page.waitForFunction(() => window.personFixture?.ready);
      await page.locator('.fx-person-favourite-button[aria-pressed=' + !guest + ']').waitFor();
      await page.evaluate(() => document.fonts.ready);
    };
    await open();
    const dismiss = page.getByRole('button', { name: 'No thanks', exact: true });
    if (await dismiss.isVisible()) await dismiss.click();
    for (const [width, height, root = 16] of [
      [2560, 1080], [1800, 1014], [1440, 900], [1200, 800], [1024, 768], [820, 1180],
      [900, 450], [600, 820], [430, 932], [390, 844], [320, 700], [1100, 750, 32], [320, 700, 32],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(({ guest, root }) => {
        document.documentElement.style.fontSize = root + 'px';
        const box = selector => document.querySelector(selector).getBoundingClientRect();
        const hero = box('.fx-person-hero');
        const grid = box('.fx-person-known-grid');
        const posters = [...document.querySelectorAll('#person-known-for .fx-poster')].map(el => el.getBoundingClientRect());
        const label = (guest ? 'guest' : 'member') + ' at ' + innerWidth + 'px, root ' + root + 'px';
        if (document.documentElement.scrollWidth > innerWidth || posters.length !== 3 ||
            posters.some(p => Math.abs(p.height - 1.5 * p.width) > 1))
          throw Error('Overflow, missing or distorted posters for ' + label);
        if (document.querySelectorAll('#person-known-for .fx-save-film').length !== (guest ? 0 : posters.length))
          throw Error('Unexpected watchlist controls for ' + label);
        if (innerWidth >= 1024 && root === 16) {
          if (grid.left < hero.right || grid.top >= hero.bottom)
            throw Error('Expected highlights beside the biography for ' + label);
          if (innerWidth >= 1200 && (posters.some(p => p.top !== posters[0].top) || Math.abs(posters[2].right - grid.right) > 1))
            throw Error('Expected one full row of posters for ' + label);
        } else if (grid.top < hero.bottom) {
          throw Error('Expected highlights below the biography for ' + label);
        }
        if (root === 16 && (innerWidth === 1024 || innerWidth === 320) &&
            (posters[1].top < posters[0].bottom || box('#person-known-for :is(strong, .fx-film-title)').left < posters[0].right))
          throw Error('Expected compact credit rows for ' + label);
      }, { guest, root });
    }
    await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
    await page.setViewportSize({ width: 1800, height: 1014 });
    await page.getByRole('button', { name: 'Read full biography' }).click();
    await page.getByRole('button', { name: 'Read less' }).click();
    for (const section of ['credits', 'photos', 'known-for']) {
      const jump = page.locator('a[href="#person-' + section + '"]');
      await jump.click();
      await page.locator('a[href="#person-' + section + '"][aria-current=location]').waitFor();
    }
    await open('noHighlights');
    await page.waitForFunction(() => !document.querySelector('#person-known-for'));
    if (await page.locator('a[href="#person-known-for"]').count() ||
        await page.locator('.fx-person-hero').evaluate(el => el.clientWidth < el.parentElement.clientWidth))
      throw Error('Empty highlights should leave no jump link or reserved column');
  }
}
