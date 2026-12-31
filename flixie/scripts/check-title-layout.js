// Run with playwright-cli run-code --filename=scripts/check-title-layout.js
// after opening scripts/preview-cinematic-title-fixture.mjs with a current website build.
async page => {
  const origin = 'http://127.0.0.1:4207';
  if (new URL(page.url()).origin !== origin) throw Error('Open the local cinematic title fixture first');
  for (const path of ['/movies/1003596', '/shows/76331']) {
    await page.goto(origin + path + '?member&rated');
    await page.locator('.fx-app-layout .fx-synopsis').waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [[1800, 1014], [1024, 768], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => {
        const box = selector => document.querySelector(selector).getBoundingClientRect();
        const links = box('.fx-cinematic-section-links');
        const label = location.pathname + ' at ' + innerWidth + 'px';
        for (const selector of ['.fx-breadcrumb', '.fx-film-detail h1', '.fx-synopsis', '.fx-detail-actions, .fx-film-controls']) {
          if (Math.abs(box(selector).left - links.left) > 1)
            throw Error(selector + ' is offset from the section links on ' + label);
        }
        const poster = box('.fx-film-detail > .fx-poster');
        if (Math.abs(poster.right - links.right) > 1 || Math.abs(poster.height - 1.5 * poster.width) > 1)
          throw Error('Expected a complete portrait poster on the right on ' + label);
      });
    }
  }
}
