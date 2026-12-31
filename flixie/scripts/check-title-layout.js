// Run with playwright-cli run-code --filename=scripts/check-title-layout.js
// after opening scripts/preview-cinematic-title-fixture.mjs with a current website build.
async page => {
  const origin = 'http://127.0.0.1:4207';
  if (new URL(page.url()).origin !== origin) throw Error('Open the local cinematic title fixture first');
  for (const path of ['/movies/1003596', '/shows/76331']) {
    await page.goto(origin + path + '?member&rated');
    await page.locator('.fx-app-layout .fx-synopsis').waitFor();
    await page.locator('.fx-trailer-play').waitFor();
    await page.locator('.fx-rating-number').waitFor();
    await page.evaluate(() => document.fonts.ready);
    for (const [width, height] of [[1800, 1014], [1024, 768], [390, 844], [320, 660]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => {
        const box = selector => document.querySelector(selector).getBoundingClientRect();
        const links = box('.fx-cinematic-section-links');
        const label = location.pathname + ' at ' + innerWidth + 'px';
        const phone = innerWidth <= 680;
        const aligned = ['.fx-synopsis', '.fx-detail-actions, .fx-film-controls'];
        if (!phone) aligned.push('.fx-breadcrumb', '.fx-film-detail h1');
        for (const selector of aligned) {
          if (Math.abs(box(selector).left - links.left) > 1)
            throw Error(selector + ' is offset from the section links on ' + label);
        }
        const poster = box('.fx-film-detail > .fx-poster');
        if (Math.abs(poster.height - 1.5 * poster.width) > 1)
          throw Error('Expected a complete portrait poster on ' + label);
        if (!phone) {
          if (Math.abs(poster.right - links.right) > 1) throw Error('Expected a poster on the right on ' + label);
          return;
        }
        const show = location.pathname.startsWith('/shows/');
        const heading = box('.fx-film-detail h1');
        const facts = box('.fx-title-metadata > .fx-muted');
        const score = box('.fx-rating-number');
        const trailer = box('.fx-trailer-play');
        const stacked = show && innerWidth < 330;
        if (Math.abs(poster.left - (show ? 0 : 16)) > 1 ||
            (stacked ? heading.top < poster.bottom : heading.left < poster.right) ||
            Math.abs(facts.left - heading.left) > 1 || Math.abs(score.left - heading.left) > 1)
          throw Error('Expected the title, facts and rating beside the left poster on ' + label);
        if (heading.bottom > Math.min(facts.top, score.top) ||
            (show ? score.bottom > facts.top : facts.bottom > score.top) ||
            (!stacked && Math.max(score.bottom, facts.bottom) > poster.bottom + 1))
          throw Error('Unexpected title or rating order on ' + label);
        if (trailer.left < innerWidth / 2 || trailer.bottom > poster.top || trailer.height < 44 ||
            box('.fx-title-rating-info').width < 44 || document.documentElement.scrollWidth > innerWidth)
          throw Error('Expected usable trailer and rating controls on ' + label);
      });
    }
  }
}
