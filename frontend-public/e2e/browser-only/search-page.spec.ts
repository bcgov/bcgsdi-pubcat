import { expect, test } from '@playwright/test';
import { getResultsQueryFromUrl } from '../helper/results-query';

test.describe('Search page', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('renders the search form', async ({ page }) => {
    // Main page heading
    await expect(
      page.getByRole('heading', { name: 'Search the Publication Catalogue' }),
    ).toBeVisible();

    // Search sections
    await expect(page.getByRole('heading', { name: 'Quick search' })).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Advanced search' })).toBeVisible();

    // Quick search field
    await expect(page.getByLabel('Search text')).toBeVisible();

    // Advanced search fields
    const advancedFields = [
      'Title',
      'Abstract',
      'Author',
      'Publication year',
      'Keyword',
      'Series category',
      'NTS map',
      'Map scale',
      'Issue ID',
    ];

    for (const label of advancedFields) {
      await expect(page.getByLabel(label)).toBeVisible();
    }

    // Search buttons (one in each search section)
    await expect(page.getByRole('button', { name: 'Search' })).toHaveCount(2);

    // Reset button
    await expect(page.getByRole('button', { name: 'Reset' })).toBeVisible();
  });

  test('Reset is initially disabled', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Reset' })).toBeDisabled();
  });

  test('entering search criteria enables Reset', async ({ page }) => {
    await page.getByLabel('Title').fill('Geological survey');
    await page.getByLabel('Author').fill('Smith');

    await expect(page.getByRole('button', { name: 'Reset' })).toBeEnabled();
  });

  test('Reset clears search criteria', async ({ page }) => {
    const title = page.getByLabel('Title');
    const author = page.getByLabel('Author');
    const searchText = page.getByLabel('Search text');
    const resetButton = page.getByRole('button', { name: 'Reset' });

    await searchText.fill('geology');
    await title.fill('Geological survey');
    await author.fill('Smith');

    await expect(resetButton).toBeEnabled();

    await resetButton.click();

    await expect(searchText).toHaveValue('');
    await expect(title).toHaveValue('');
    await expect(author).toHaveValue('');

    await expect(resetButton).toBeDisabled();
  });

  test('Series dropdown provides the Any option', async ({ page }) => {
    await page.getByLabel('Series category').click();

    const anyOption = page.getByRole('option', { name: '-- Any --' });

    await expect(anyOption).toBeVisible();
    await anyOption.click();
  });

  test('Series dropdown is populated with multiple options', async ({ page }) => {
    const series = page.getByLabel('Series category');

    await series.click();

    const seriesOptions = page.getByRole('option').filter({
      hasNot: page.getByRole('option', { name: '-- Any --' }),
    });

    await expect(async () => {
      const count = await seriesOptions.count();
      expect(count).toBeGreaterThanOrEqual(2);
    }).toPass({ timeout: 10000 });
  });

  test('quick search accepts text and can be submitted with Enter', async ({ page }) => {
    const searchText = page.getByLabel('Search text');

    await searchText.fill('copper');

    await expect(searchText).toHaveValue('copper');

    await searchText.press('Enter');

    // Confirm the route has changed to "/results"
    const url = new URL(page.url());
    expect(url.pathname).toBe('/results');
  });

  test('quick search accepts text and can be submitted with button press', async ({ page }) => {
    const quickSearch = page.locator('.quick-search');
    const quickSearchButton = await quickSearch.getByRole('button', { name: 'Search' });

    const searchText = quickSearch.getByLabel('Search text');

    await searchText.fill('copper');

    await expect(searchText).toHaveValue('copper');

    await quickSearchButton.click();

    // Confirm the route has changed to "/results"
    const url = new URL(page.url());
    expect(url.pathname).toBe('/results');

    // Confirm that the search params were encoded into the query string of the results page
    const query = getResultsQueryFromUrl(page.url());
    expect(query).toEqual({
      filter: {
        field: 'any',
        operator: 'contains',
        value: 'copper',
      },
    });
  });

  test('advanced search', async ({ page }) => {
    const advancedSearch = page.locator('.advanced-search');
    const advancedSearchButton = advancedSearch.getByRole('button', {
      name: 'Search',
    });

    const title = page.getByLabel('Title');
    await title.fill('mining');

    const year = page.getByLabel('Publication year');
    await year.fill('2024');

    const abstract = page.getByLabel('Abstract');
    await abstract.fill('geology');

    const author = page.getByLabel('Author');
    await author.fill('Smith');

    const ntsMap = page.getByLabel('NTS map');
    await ntsMap.fill('92F');

    const mapScale = page.getByLabel('Map scale');
    await mapScale.fill('250000');

    const issueId = page.getByLabel('Issue ID');
    await issueId.fill('P2026-02-09');

    // Select the first available Series option other than "-- Any --".
    const seriesCategory = page.getByRole('combobox', { name: 'Series category' });
    await seriesCategory.click();

    const seriesCategoryOptions = page.getByRole('option').filter({
      hasNotText: '-- Any --',
    });

    // Wait for the asynchronously loaded options.
    await expect(seriesCategoryOptions.first()).toBeVisible();

    const selectedSeriesCategoryLabel = (await seriesCategoryOptions.first().innerText()).trim();
    await seriesCategoryOptions.first().click();

    // Confirm the selected series is displayed.
    await expect(seriesCategory).toContainText(selectedSeriesCategoryLabel);

    // Submit the advanced search.
    await advancedSearchButton.click();

    // Confirm navigation to the results page.
    await expect(page).toHaveURL(/\/results(?:\?|$)/);

    // Inspect the query parameters.
    const query = getResultsQueryFromUrl(page.url());
    const filters = (query.filter as { and: unknown[] }).and;

    // Verify the number of submitted filters.
    expect(filters).toHaveLength(8);

    // Verify each filter exists, regardless of array order.
    expect(filters).toContainEqual({
      field: 'title',
      operator: 'contains',
      value: 'mining',
    });

    expect(filters).toContainEqual({
      field: 'publication_year',
      operator: 'contains',
      value: '2024',
    });

    expect(filters).toContainEqual({
      field: 'abstract',
      operator: 'contains',
      value: 'geology',
    });

    expect(filters).toContainEqual({
      field: 'author',
      operator: 'contains',
      value: 'Smith',
    });

    expect(filters).toContainEqual({
      field: 'nts_map',
      operator: 'contains',
      value: '92F',
    });

    expect(filters).toContainEqual({
      field: 'map_scale',
      operator: 'eq',
      value: 250000,
    });

    expect(filters).toContainEqual({
      field: 'issue_id',
      operator: 'contains',
      value: 'P2026-02-09',
    });

    // Verify a series category filter was included in the query.
    const seriesCategoryFilter = filters.find(
      (filter) => (filter as { field: string }).field === 'series_category',
    ) as { field: string; operator: string; value: unknown } | undefined;

    expect(seriesCategoryFilter).toBeDefined();
    expect(seriesCategoryFilter?.operator).toBe('eq');
    expect(seriesCategoryFilter?.value).toBeTruthy();
  });
});
