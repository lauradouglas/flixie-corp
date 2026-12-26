// Run against scripts/preview-responsive-fixture.mjs only, with optional analytics dismissed.
// playwright-cli run-code --filename=scripts/check-member-home.js
async page => {
  const origin = 'http://127.0.0.1:4203';
  if (new URL(page.url()).origin !== origin) throw Error('Open the local fixture first');
  const go = async path => {
    await page.goto(origin + path);
    await page.waitForFunction(() => window.responsiveFixture?.ready);
    await page.evaluate(() => document.fonts.ready);
  };
  const click = label => page.getByRole('button', {name: label, exact:true}).click();
  const fit = async () => {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) throw Error(`Page overflow ${overflow}px on ${page.url()}`);
  };
  const checkMobileMidnight = async feature => {
    const midnight = await feature.evaluate(card => {
      const date = card.querySelector('.fx-ticket-date');
      const artwork = card.querySelector('.fx-feature-art:not([hidden]) .fx-title-artwork');
      return getComputedStyle(card).backgroundColor === 'rgb(25, 31, 51)' &&
        (!artwork || getComputedStyle(artwork,'::after').backgroundImage.includes('rgb(25, 31, 51)')) &&
        (!date || getComputedStyle(date).backgroundColor === 'rgb(40, 49, 74)');
    });
    if (!midnight) throw Error(`Missing Midnight feature on ${page.url()}`);
  };
  // Upcoming releases put accessible date labels on posters beyond the viewport.
  // Only the shelf should move horizontally, including on a cold mobile load.
  for (const plan of ['&noPlan', '']) {
    await page.setViewportSize({width:402, height:874});
    await go('/app?priority&artwork&guides' + plan);
    const shelf = page.getByRole('group', {name:'Your saved films and TV'});
    await shelf.locator('time').nth(2).waitFor({state:'attached'});
    await fit();
    const scroll = await shelf.evaluate(row => {
      window.scrollTo({left:200, behavior:'instant'});
      row.scrollTo({left:row.clientWidth, behavior:'instant'});
      return {page:window.scrollX, shelf:row.scrollLeft};
    });
    if (scroll.page !== 0 || scroll.shelf <= 0)
      throw Error(`Expected only the watchlist to scroll: ${JSON.stringify(scroll)}`);
    await fit();
  }
  await go('/app?guides&artwork');
  const section = page.locator('.fx-picks-home');
  const cards = section.locator('.fx-guide-link');
  await cards.nth(4).waitFor({state:'attached'});
  for (const width of [1520, 1280, 820, 390, 320]) {
    await page.setViewportSize({width, height: 840});
    await section.scrollIntoViewIfNeeded();
    await fit();
    const counts = await section.evaluate(el => {
      const rail = el.querySelector('.fx-picks-carousel').getBoundingClientRect();
      const cards = [...el.querySelectorAll('.fx-pick-card')].map(card => card.getBoundingClientRect());
      const visible = cards.filter(c => c.right > rail.left + 1 && c.left < rail.right - 1);
      const complete = visible.filter(c => c.left >= rail.left - 1 && c.right <= rail.right + 1);
      return {visible:visible.length, complete:complete.length};
    });
    if (!counts.complete || counts.visible !== counts.complete || (width < 600 && counts.complete !== 1))
      throw Error(`Partial guide at ${width}px: ${JSON.stringify(counts)}`);
  }
  await click('Next Flixie Picks');
  await page.waitForFunction(() => {
    const rail = document.querySelector('.fx-picks-carousel');
    return Math.abs(rail.children[1].getBoundingClientRect().left - rail.getBoundingClientRect().left) < 1;
  });
  const ticket = page.getByRole('article', {name:'Your next Watch Plan'});
  await checkMobileMidnight(ticket);
  await click('View Watch Plan');
  await page.getByRole('heading',{name:'Your Watch Plan'}).waitFor();
  await go('/app/plans?artwork');
  await ticket.locator('.fx-ticket-date').waitFor();
  await checkMobileMidnight(ticket);
  await fit();
  await go('/app?noPlan&artwork');
  const chart = page.getByRole('region',{name:'Trending this week'});
  await chart.waitFor();
  await checkMobileMidnight(chart);
  await click('Feature Alien');
  await chart.locator('h2').getByText('Alien').waitFor();
  await checkMobileMidnight(chart);
  await chart.getByRole('button',{name:'Remove Alien from watchlist'}).click();
  await chart.getByRole('button',{name:'Save Alien to watchlist'}).click();
  await chart.getByRole('button',{name:'Remove Alien from watchlist'}).waitFor();
  for (const title of ['The Odyssey', 'Spider-Man: No Way Home']) {
    await click('Feature ' + title);
    await chart.getByRole('heading', {name:title, exact:true}).waitFor();
  }
  // Measure the last line of text, not the bounding box of the entire heading.
  for (const width of [1640, 390, 320]) {
    await page.setViewportSize({width, height:840});
    const placement = await chart.locator('.fx-spotlight-title').evaluate(row => {
      const text = document.createRange();
      text.selectNodeContents(row.querySelector('h2 a'));
      const lines = [...text.getClientRects()];
      const last = lines.at(-1);
      const button = row.querySelector('button').getBoundingClientRect();
      return {lines:lines.length, gap:button.left-last.right, width:button.width, height:button.height,
        overlapsLine:button.top < last.bottom && button.bottom > last.top};
    });
    if (placement.lines < 2 || Math.abs(placement.gap - 12) > 1 || !placement.overlapsLine ||
        placement.width < 44 || placement.height < 44)
      throw Error(`Watchlist button misplaced at ${width}px: ${JSON.stringify(placement)}`);
    await fit();
  }
  await click('Pick for us tonight');
  await page.getByRole('heading',{name:'What do you fancy?'}).waitFor();
  await go('/app?noPlan&artwork&noTrends');
  await page.getByRole('region',{name:'From your watchlist'}).waitFor();
  await fit();
  await go('/app/explore');
  await page.locator('.fx-explore-guide').waitFor();
  await fit();
  const checkSave = async selector => {
    const button = page.locator(selector).first();
    const pressed = await button.getAttribute('aria-pressed');
    await button.click();
    await page.waitForFunction(([selector,pressed]) => {
      const current = document.querySelector(selector);
      return current && current.getAttribute('aria-pressed') === (pressed === 'true' ? 'false' : 'true');
    }, [selector,pressed]);
  };
  await checkSave('.fx-discovery-save');
  await go('/people/525?member');
  await checkSave('#person-known-for .fx-save-film');
  await fit();
  await page.setViewportSize({width:1440,height:920});
  await go('/app/diary');
  await page.locator('.fx-diary-overview .fx-has-watches').first().click();
  await page.locator('.fx-calendar-selection .fx-diary-entry').first().waitFor();
  await go('/app/friends');
  await click('Maya');
  // Maya has three watches plus a rating and an episode progress update.
  const filtered = page.locator('.fx-friends-feed .fx-activity');
  const maya = filtered.filter({has:page.locator('.fx-profile-link[href="/app/profiles/fictional-maya"]')});
  if (await filtered.count() !== 5 || await maya.count() !== 5 ||
      await maya.filter({hasText:'watched'}).count() !== 3) throw Error('Friend filter failed');
  await go('/app/profile');
  await click('OG member');
  await click('Choose your border');
  await page.locator('.fx-avatar-options button').filter({hasText:'No border'}).click();
  await page.locator('.fx-border-preview .fx-no-border').waitFor();
  await go('/app/profiles/fictional-maya');
  await click('Pick for us tonight');
  await click('Have a laugh');
  await click('Continue');
  const friend = await page.locator('.fx-pick-select select').first().inputValue();
  if (friend !== 'fictional-maya') throw Error('Friend was not carried to picker');
  await click('Find our film');
  await click('Not tonight');
  await click('Make a Watch Plan');
  await page.locator('.fx-plan-compose-film h3').getByText('The Odyssey').waitFor();
  if (await page.locator('.fx-plan-friend-choices input:checked').count() !== 1) throw Error('Invitee missing');
  return 'Watchlist scroll, complete guides, ticket, weekly chart, saved fallback, picker, Explore, diary, friends, badges and plan composer passed';
}
