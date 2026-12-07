import assert from 'node:assert/strict';

const ballard = 'A quiet room to make your own.';
const capitolHill = 'A furnished room on Capitol Hill.';

export async function searchHomes(page, site, caption) {
  await page.goto(site + '/listings');
  await page.getByRole('heading', { name: 'Find a home' }).waitFor();
  await caption(page, 'Search the sample listings for a private room in Seattle.');
  const filters = page.getByRole('search', { name: 'Filter homes' });
  await filters.getByLabel('Location').fill('Seattle');
  await filters.getByLabel('Housing type').selectOption('Private room');
  const budget = filters.getByLabel('Maximum total / month');
  await budget.fill('1200');
  await page.getByRole('heading', { name: 'No homes match these filters' }).waitFor();
  await caption(page, 'No private rooms fit a $1,200 monthly limit. Try $1,300.');
  await budget.fill('1300');
  await page.getByText('1 home found', { exact: true }).waitFor();
  const match = page.getByRole('article').filter({ has: page.getByRole('heading', { name: ballard }) });
  await match.getByText('Estimated $1,265 total with utilities', { exact: true }).waitFor();
  await match.scrollIntoViewIfNeeded();
  await caption(page, 'The Ballard room fits the budget at an estimated $1,265 per month.', 2300);
  await match.getByRole('link', { name: ballard, exact: true }).click();
  await page.getByRole('heading', { level: 1, name: ballard }).waitFor();
  const costs = page.getByRole('region', { name: 'The full cost' });
  await costs.scrollIntoViewIfNeeded();
  for (const [term, amount] of [['Base rent','$1,180'], ['Required monthly fees','$0'], ['Estimated utilities','$85'],
    ['Estimated monthly total','$1,265'], ['Move-in deposit','$400']]) {
    assert.equal(await costs.getByText(term, { exact: true }).evaluate(dt => dt.nextElementSibling.textContent), amount);
  }
  await caption(page, 'Rent and utilities total $1,265 per month. The $400 deposit is due once.', 3200);
}

export async function shortlist(page, site, caption, login) {
  await page.goto(site + '/saved');
  await login(page);
  await page.getByRole('heading', { name: 'Save homes to build your shortlist' }).waitFor();
  await caption(page, 'Start with an empty shortlist and browse the sample listings.');
  await page.getByRole('link', { name: 'Browse homes', exact: true }).first().click();
  const saved = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: /^Saved/ });
  await saved.waitFor();
  await caption(page, 'Save two sample homes to compare them in this browser tab.');
  for (const title of [ballard, capitolHill]) {
    await page.getByRole('button', { name: 'Save ' + title, exact: true }).click();
    const selected = page.getByRole('button', { name: 'Unsave ' + title, exact: true });
    await selected.waitFor();
    assert.equal(await selected.getAttribute('aria-pressed'), 'true');
  }
  await saved.click();
  await page.getByRole('heading', { name: 'Saved homes' }).waitFor();
  await page.getByText('2 homes saved', { exact: true }).waitFor();
  await caption(page, 'Both homes appear in Saved homes. Reload to check the shortlist.', 2200);
  await page.reload();
  for (const title of [ballard, capitolHill]) await page.getByRole('heading', { name: title }).waitFor();
  await caption(page, 'Both homes are still here. Remove the Capitol Hill sublet.');
  await page.getByRole('button', { name: 'Unsave ' + capitolHill, exact: true }).click();
  await page.getByText('1 home saved', { exact: true }).waitFor();
  await page.reload();
  await page.getByText('1 home saved', { exact: true }).waitFor();
  await page.getByRole('heading', { name: ballard }).waitFor();
  assert.equal(await page.getByRole('article').count(), 1);
  await caption(page, 'Only the Ballard room remains on the shortlist.', 3000);
}
