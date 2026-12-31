// Run only with scripts/preview-responsive-fixture.mjs and optional analytics dismissed.
// playwright-cli run-code --filename=scripts/check-desktop-browse.js
async (page) => {
  const origin = 'http://127.0.0.1:4203';
  if (new URL(page.url()).origin !== origin) throw Error('Open the local responsive fixture first');
  page.setDefaultTimeout(3500);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  const go = async (path) => {
    await page.goto(origin + path + '?desktopDemo&artwork');
    await page.waitForFunction(() => window.responsiveFixture?.ready);
    await page.evaluate(() => document.fonts.ready);
  };
  const click = async (selector) => page.locator(selector).first().click();
  const check = (ok, msg) => {
    if (!ok) throw Error(msg);
  };
  const visible = async (selector) => page.locator(selector).first().waitFor({ state: 'visible' });
  await go('/app');
  const title = await page.locator('.fxd-feature h3').textContent();
  await click('.fxd-feature .fxd-arrows button:last-child');
  check(title !== (await page.locator('.fxd-feature h3').textContent()), 'For you did not advance');
  await click('.fxp-votes button[aria-label]');
  await click('.fxp-emoji button');
  await visible('.fxp-votes button[aria-pressed=true]');
  await click('.fxp-votes button[aria-pressed=true]');
  await visible('.fxd-top-film .fx-spotlight-save');
  await click('.fx-main-links a[href="/app/search"]');
  const query = page.locator('.fxd-search input[type=search]');
  for (const [search, link] of [
    ['Past Lives', '/movies/'],
    ['Newsroom', '/shows/'],
    ['Nolan', '/people/'],
    ['The Odyssey', '/movies/'],
  ]) {
    await query.fill(search);
    await query.press('Enter');
    if (search === 'Nolan') {
      await visible('.fx-search-credits');
      check((await page.locator('.fx-search-credits a').count()) === 4, 'Credits missing');
      await click('.fx-search-credits button[aria-pressed=false]');
      await visible('.fx-search-credits button[aria-label="Remove The Dark Knight from watchlist"]');
    }
    await click('.fx-search-matches a[href^="' + link + '"]');
    await page.waitForURL('**' + link + '*');
    await page.goBack();
    await visible('.fxd-search');
    await click('.fx-main-links a[href="/app/search"]');
    await visible('.fxp-recent');
  }
  check((await page.locator('.fxp-recent .fxp-row').count()) === 4, 'Recents missing');
  await click('.fxp-recent button');
  check(!(await page.locator('.fxp-recent').count()), 'Recents not cleared');
  await click('.fx-main-links a[href="/app/watchlist"]');
  await click('.fxd-shelf .fxd-arrows button:last-child');
  await page.waitForFunction(() => document.querySelector('.fxd-shelf .fxd-posters').scrollLeft > 0);
  await click('.fxd-shelf .fx-text-button');
  await visible('.fxd-posters[data-expanded=true]');
  await click('.fxp-types button:nth-child(3)');
  await visible('.fxd-list-rows a[href^="/shows/"]');
  check(!(await page.locator('.fxd-list-rows a[href^="/movies/"]').count()), 'Shows includes films');
  await click('.fxp-types button:first-child');
  await click('.fx-watchlist-filter-toggle');
  await visible('.fx-watchlist-filter-panel select');
  await page.locator('.fx-watchlist-search input').fill('Past Lives');
  await visible('.fxd-list-rows .fx-film');
  check((await page.locator('.fxd-list-rows .fx-film').count()) === 1, 'Unexpected filtered results');
  await click('.fxp-types .fx-primary');
  await visible('.fxp-choice');
  check(
    (await page.locator('.fxp-choice h2').textContent()) === 'Past Lives',
    'Pick escaped the selected titles',
  );
  await page.keyboard.press('Escape');
  await click('.fxd-tabs button:nth-child(2)');
  await visible('.fxp-pairs');
  await click('.fxd-tabs button:nth-child(3)');
  await visible('.fxd-tabs button:last-child[aria-pressed=true]');
  await visible('.fx-watched-row a[href^="/movies/"]');
  await click('.fx-watched-types button:last-child');
  await visible('.fx-watched-row a[href^="/shows/"]');
  await click('.fxd-profile summary');
  await click('.fxd-profile a[href="/app/search"]');
  await visible('.fxd-search');
  await go('/');
  await click('.fxd-feature .fx-primary');
  await visible('dialog[open]');
  return 'Home picks, reactions, Search results, saves, recents, Watch soon, tabs, filters, picking and guest sign-in passed';
}
