// Open /app from preview-responsive-fixture.mjs, then run
// playwright-cli run-code --filename=scripts/check-dashboard-sidebar.js
async page => {
  const sidebar = page.locator('.fx-sidebar');
  const log = sidebar.getByRole('button', { name: 'Log a watch' });
  const analytics = sidebar.locator('.fx-analytics-sidebar');

  async function resize(width, height, font = 16) {
    await page.setViewportSize({ width, height });
    await page.evaluate(size => { document.documentElement.style.fontSize = size + 'px'; }, font);
    // Allow the measured member header to update after reflow.
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  }

  async function checkVisible(controls) {
    // A button can be inside the viewport but clipped by a scrolling ancestor.
    const clipped = await controls.evaluateAll(elements => elements.filter(element => {
      const { left, right, top, bottom } = element.getBoundingClientRect();
      const x = (left + right) / 2;
      return ![top + 1, bottom - 1].every(y => element.contains(document.elementFromPoint(x, y)));
    }).map(element => element.innerText));
    if (clipped.length) {
      const { width, height } = page.viewportSize();
      throw Error(`Clipped sidebar controls at ${width}×${height}: ${clipped.join(', ')}`);
    }
  }

  await log.waitFor({ state: 'attached' });
  await analytics.waitFor({ state: 'attached' });
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [[1512, 829], [1366, 768], [1280, 800], [1024, 650], [820, 1180], [1440, 1000]]) {
    await resize(width, height);
    await checkVisible(sidebar.locator('a, button'));
  }

  // On short screens and at 200% text, every control must still scroll fully into view.
  for (const [width, height, font] of [[1024, 480, 16], [820, 501, 16], [1100, 750, 32]]) {
    await resize(width, height, font);
    const controls = await sidebar.locator('a, button').all();
    await controls[0].focus();
    await checkVisible(log);
    for (const [index, control] of controls.entries()) {
      if (index) await page.keyboard.press('Tab');
      if (!await control.evaluate(element => element === document.activeElement)) {
        throw Error(`Tab skipped ${await control.innerText()}`);
      }
      await checkVisible(control);
      await checkVisible(analytics);
    }
  }

  await resize(1512, 829);
  await checkVisible(log);
  await log.click();
  await page.waitForURL('**/app/search');
  await page.getByRole('heading', { name: 'Search films, shows & people' }).waitFor();
}
