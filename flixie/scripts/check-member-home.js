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
      const phone = card.querySelector('.fxp-spotlight');
      if (phone) {
        const art = phone.querySelector('.fxp-still:not([hidden]) .fx-title-artwork');
        return getComputedStyle(phone).backgroundColor === 'rgb(30, 32, 49)' &&
          (!art || getComputedStyle(art,'::after').backgroundImage.includes('rgb(30, 32, 49)'));
      }
      const date = card.querySelector('.fx-ticket-date');
      const artwork = card.querySelector('.fx-feature-art:not([hidden]) .fx-title-artwork');
      return getComputedStyle(card).backgroundColor === 'rgb(25, 31, 51)' &&
        (!artwork || getComputedStyle(artwork,'::after').backgroundImage.includes('rgb(25, 31, 51)')) &&
        (!date || getComputedStyle(date).backgroundColor === 'rgb(40, 49, 74)');
    });
    if (!midnight) throw Error(`Missing Midnight feature on ${page.url()}`);
  };
  const checkPhoneSpotlight = async card => {
    const layout = await card.evaluate(el => {
      const rect = selector => el.querySelector(selector).getBoundingClientRect();
      const poster = rect('.fxp-spotlight-info .fx-poster');
      const meta = rect('.fxp-spotlight-meta');
      const summary = el.querySelector('.fxp-spotlight-link p');
      const actions = [...el.querySelectorAll('.fxp-spotlight-actions button')];
      return {
        ratio: poster.width / poster.height,
        offset: meta.bottom - poster.bottom,
        gap: summary && summary.getBoundingClientRect().top - meta.bottom,
        save: actions[0]?.getAttribute('aria-pressed'),
        actions: actions.length === 2 && actions.every(b => b.getBoundingClientRect().height >= 44)
      };
    });
    if (Math.abs(layout.ratio - 2/3) > .01 || Math.abs(layout.offset) > 1 ||
        (layout.gap !== null && Math.abs(layout.gap - 8) > .5) || !layout.actions || !layout.save)
      throw Error('Phone spotlight mismatch: ' + JSON.stringify(layout));
  };
  // Upcoming releases put accessible date labels on posters beyond the viewport.
  // Only the shelf should move horizontally, including on a cold mobile load.
  for (const plan of ['&noPlan', '']) for (const width of [402, 1180]) {
    await page.setViewportSize({width, height:874});
    await go('/app?priority&artwork&guides' + plan);
    const shelf = width===402
      ? page.locator('.fxp-section').filter({hasText:'Your watchlist'}).locator('.fxp-rail')
      : page.getByRole('group', {name:'Your saved films and TV'});
    if(width===402) await shelf.locator('a').nth(3).waitFor({state:'attached'});
    else await shelf.locator('time').nth(2).waitFor({state:'attached'});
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
    await page.locator(width<=680?'.fxp-member':'.fxd-home').waitFor();
    await cards.nth(4).waitFor({state:'attached'});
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
  await checkMobileMidnight(page.getByRole('region',{name:'Trending this week'}));
  await page.locator('.fxp-greeting button').click();
  await page.getByRole('heading',{name:'Your Watch Plan'}).waitFor();
  await go('/app/plans?artwork');
  await ticket.locator('.fx-ticket-date').waitFor();
  await checkMobileMidnight(ticket);
  await fit();
  await go('/app?guest&artwork&desktopDemo');
  const guest = page.locator('.fxp-guest .fxp-feature');
  await guest.locator('.fxp-spotlight').waitFor();
  await checkPhoneSpotlight(guest);
  if (await guest.locator('.fxp-chart-friends').count()) throw Error('Guest chart exposed a member footer');
  await guest.locator('.fxp-dots button').nth(1).click();
  await guest.locator('.fxp-dots button[aria-pressed=true]:nth-child(2)').waitFor();
  await fit();
  await go('/app?noPlan&artwork&spotlight&desktopDemo');
  const chart = page.getByRole('region',{name:'Trending this week'});
  await chart.waitFor();
  await checkMobileMidnight(chart);
  await checkPhoneSpotlight(chart);
  await chart.getByRole('button', {name:/on watchlist/}).click();
  await page.getByRole('dialog', {name:/Friends’ activity on Interstellar/}).waitFor();
  await page.keyboard.press('Escape');
  await chart.getByRole('button',{name:'Feature Alien',exact:true}).click();
  await chart.locator('h2').getByText('Alien').waitFor();
  await checkMobileMidnight(chart);
  await chart.getByRole('button',{name:'Remove Alien from watchlist'}).click();
  await chart.getByRole('button',{name:'Save Alien to watchlist'}).click();
  await chart.getByRole('button',{name:'Remove Alien from watchlist'}).waitFor();
  for (const title of ['The Odyssey', 'Spider-Man: No Way Home']) {
    await chart.getByRole('button',{name:'Feature ' + title,exact:true}).click();
    await chart.getByRole('heading', {name:title, exact:true}).waitFor();
  }
  // On phones the save button is below the synopsis. Desktop keeps it beside the last title line.
  for (const width of [1640, 390, 320]) {
    await page.setViewportSize({width, height:840});
    await page.locator(width<=680?'.fxp-member':'.fxd-home').waitFor();
    await chart.getByRole('heading',{name:'Spider-Man: No Way Home',exact:true}).waitFor();
    if (width <= 680) {
      await checkPhoneSpotlight(chart);
      await fit();
      continue;
    }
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
  await click('Pick together');
  await page.getByRole('heading',{name:'What do you fancy?'}).waitFor();
  await page.setViewportSize({width:1180,height:840});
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
  await page.locator('.fx-diary-calendar .fx-has-watches').first().click();
  await page.locator('.fx-calendar-selection .fx-diary-entry').first().waitFor();
  await click('Weekly & TV');
  await page.getByRole('button', {name:'Next week',exact:true}).click();
  await page.getByRole('button', {name:'Previous week',exact:true}).click();
  await fit();
  await page.setViewportSize({width:390,height:844});
  await go('/app/profile?tools&artwork');
  await page.getByRole('link',{name:'Settings',exact:true}).click();
  await page.getByRole('heading',{name:'Settings',exact:true}).waitFor();
  await page.getByText('Rate films first',{exact:true}).first().waitFor();
  await fit();
  await page.getByRole('link',{name:/Import ratings and watchlist/}).click();
  await page.getByRole('heading',{name:'Import your library'}).waitFor();
  await fit();
  await page.setViewportSize({width:1440,height:920});
  await go('/app/friends');
  await click('Maya');
  const rows = page.locator('.fx-friends-feed .fx-activity');
  if (await rows.count() !== 5 || await rows.filter({has:page.locator('a[href="/app/profiles/fictional-maya"]')}).count() !== 5)
    throw Error('The filter should show all five of Maya’s activities and nobody else’s');
  await rows.getByRole('group',{name:'Reactions'}).first().waitFor();
  await go('/app/profile');
  await click('OG member');
  await click('Choose your border');
  await page.locator('.fx-avatar-options button').filter({hasText:'No border'}).click();
  await page.locator('.fx-border-preview .fx-no-border').waitFor();
  await go('/app/profiles/fictional-maya');
  await click('Pick for us');
  await click('Have a laugh');
  await click('Continue');
  const friend = await page.locator('.fx-pick-select select').first().inputValue();
  if (friend !== 'fictional-maya') throw Error('Friend was not carried to picker');
  await click('Find our film');
  await click('Not tonight');
  await click('Make a Watch Plan');
  await page.locator('.fx-plan-compose-film h3').getByText('The Odyssey').waitFor();
  if (await page.locator('.fx-plan-friend-choices input:checked').count() !== 1) throw Error('Invitee missing');
  return 'Watchlist scroll, complete guides, ticket, weekly chart, saved fallback, picker, Explore, weekly diary, Settings, import, friends, badges and plan composer passed';
}
