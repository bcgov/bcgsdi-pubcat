import { expect, Page, test } from '@playwright/test';

const DEFAULT_PAGE_SIZE = 50;
const PUBLICATION_COUNT = Math.round(DEFAULT_PAGE_SIZE * 2.5);

const SEARCH_QUERY = {
  filter: {
    field: 'any',
    operator: 'contains',
    value: 'copper',
  },
};

type SortSpecification = {
  field: string;
  direction: 'asc' | 'desc';
};

function getSortSpecifications(params: {
  sort?: SortSpecification | SortSpecification[];
}): SortSpecification[] {
  if (!params.sort) {
    return [];
  }

  return Array.isArray(params.sort) ? params.sort : [params.sort];
}

const publications = Array.from({ length: PUBLICATION_COUNT }, (_, index) => ({
  publication_guid: `00000000-0000-0000-0000-${String(index + 1).padStart(12, '0')}`,
  publication_key: String(index + 1),
  publication_id: `AR-${2024}-${index + 1}`,
  title: `Copper exploration assessment ${index + 1}`,
  abstract: `Assessment report describing copper exploration work ${index + 1}.`,
  issue_identification: `AR-${2024}-${index + 1}`,
  originator: `Author ${index + 1}`,
  series: 'Assessment Report',
  series_category: 'Assessment Reports',
  publication_year: String(2000 + ((index * 7) % 25)),
  place_keyword_1: null,
  place_keyword_2: null,
  place_keyword_3: null,
  place_keyword_4: null,
  place_keyword_5: null,
  theme_keyword_1: null,
  theme_keyword_2: null,
  theme_keyword_3: null,
  theme_keyword_4: null,
  theme_keyword_5: null,
  bcgs_link: null,
  pdf_link: null,
  zip_link: null,
  thumbnail_link: null,
  geometry: null,
}));

function resultsUrl(query = SEARCH_QUERY, view = 'table') {
  return `/results?view=${view}&query=${encodeURIComponent(JSON.stringify(query))}`;
}

async function getPageSizeOptions(page: Page): Promise<number[]> {
  const options = page.getByRole('option');

  await expect(options.first()).toBeVisible();

  return (await options.allInnerTexts()).map(Number);
}

function getUrlQuery(page: Page) {
  const url = new URL(page.url());
  const query = url.searchParams.get('query');

  return query ? JSON.parse(query) : undefined;
}

// Sort the mock publications using the requested sort specifications.
// This simulates the ordering that would be returned by the backend.
function sortPublications(sort: SortSpecification[]) {
  return [...publications].sort((left, right) => {
    for (const specification of sort) {
      const leftValue = String((left as Record<string, unknown>)[specification.field] ?? '');
      const rightValue = String((right as Record<string, unknown>)[specification.field] ?? '');

      let comparison: number;

      if (specification.field === 'publication_year') {
        comparison = Number(leftValue) - Number(rightValue);
      } else {
        comparison = leftValue < rightValue ? -1 : leftValue > rightValue ? 1 : 0;
      }

      if (specification.direction === 'desc') {
        comparison *= -1;
      }

      if (comparison !== 0) {
        return comparison;
      }
    }

    return 0;
  });
}

async function mockSearchApi(page: Page, total = PUBLICATION_COUNT) {
  await page.route('**/publications/search', async (route) => {
    const params = route.request().postDataJSON();

    const offset = params.offset ?? 0;
    const limit = params.limit ?? DEFAULT_PAGE_SIZE;

    const sort = getSortSpecifications(params);
    const sortedPublications = sortPublications(sort);

    const items = sortedPublications.slice(offset, Math.min(offset + limit, total));

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      json: {
        items,
        total,
      },
    });
  });
}

function waitForSearchRequest(page: Page) {
  return page.waitForRequest(
    (request) => request.url().includes('/publications/search') && request.method() === 'POST',
  );
}

// Wait for the initial search request and results to complete.
async function loadResultsPage(page: Page, url = resultsUrl()) {
  const requestPromise = waitForSearchRequest(page);

  await page.goto(url);

  await requestPromise;

  await expect(page.locator('pubcat-publications-table-view')).toBeVisible();
}

// Extract the values from a particular table column.
async function getColumnValues(page: Page, column: string): Promise<string[]> {
  return page
    .locator(`pubcat-publications-table-view td.mat-column-${column}`)
    .allTextContents()
    .then((values) => values.map((value) => value.trim()));
}

// Common setup: register the API mock.
// Individual tests control when and where the page is loaded.
test.beforeEach(async ({ page }) => {
  await mockSearchApi(page);
});

test.describe('Search results page', () => {
  test('displays the results page in table view by default', async ({ page }) => {
    await page.goto(resultsUrl());

    await expect(page.getByRole('heading', { name: 'Search results' })).toBeVisible();

    await expect(page.getByRole('button', { name: /Table view/i })).toBeVisible();

    await expect(page.locator('pubcat-publications-table-view')).toBeVisible();

    await expect(page.locator('pubcat-publications-abstract-view')).toHaveCount(0);
  });

  test('displays results in abstract view when requested in the URL', async ({ page }) => {
    await page.goto(resultsUrl(SEARCH_QUERY, 'abstract'));

    await expect(page.locator('pubcat-publications-abstract-view')).toBeVisible();

    await expect(page.locator('pubcat-publications-table-view')).toHaveCount(0);
  });

  test('switches between table and abstract views while preserving the search criteria', async ({
    page,
  }) => {
    await page.goto(resultsUrl());

    await page.getByRole('button', { name: /Abstract View/i }).click();

    await expect(page).toHaveURL(/view=abstract/);
    await expect(page.locator('pubcat-publications-abstract-view')).toBeVisible();

    expect(getUrlQuery(page).filter).toEqual(SEARCH_QUERY.filter);

    await page.getByRole('button', { name: /Table view/i }).click();

    await expect(page).toHaveURL(/view=table/);
    await expect(page.locator('pubcat-publications-table-view')).toBeVisible();

    expect(getUrlQuery(page).filter).toEqual(SEARCH_QUERY.filter);
  });

  test('submits the expected search parameters to the API', async ({ page }) => {
    // Register the listener before navigating so the initial request is captured.
    const requestPromise = waitForSearchRequest(page);

    await page.goto(resultsUrl());

    const request = await requestPromise;
    const params = request.postDataJSON();

    expect(params.filter).toEqual(SEARCH_QUERY.filter);
    expect(params.offset).toBe(0);
    expect(params.limit).toBe(DEFAULT_PAGE_SIZE);
  });

  test('navigates to the search page when modifying the search', async ({ page }) => {
    await page.goto(resultsUrl());

    await page.getByRole('button', { name: /Modify search/i }).click();

    await expect(page).toHaveURL(/\/search$/);
  });

  test('displays the download results button', async ({ page }) => {
    await page.goto(resultsUrl());

    await expect(page.getByRole('button', { name: /Download/i })).toBeVisible();
  });

  test('downloads search results as an Excel file', async ({ page }) => {
    await page.route('**/publications/download', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: Buffer.from([80, 75, 3, 4]),
      });
    });

    await page.goto(resultsUrl());

    const downloadPromise = page.waitForEvent('download');

    await page.getByRole('button', { name: /Download/i }).click();

    const download = await downloadPromise;

    expect(download.suggestedFilename()).toBe('publication-search.xlsx');
  });

  test('displays No matches when the search returns no results', async ({ page }) => {
    // Replace the default mock with one that returns no results.
    await page.unroute('**/publications/search');
    await mockSearchApi(page, 0);

    await page.goto(resultsUrl());

    await expect(page.getByText('No matches')).toBeVisible();
  });

  test('displays No matches when the query parameter is missing', async ({ page }) => {
    await page.goto('/results');

    await expect(page.getByText('No matches')).toBeVisible();
  });

  test('displays No matches when the query parameter is malformed', async ({ page }) => {
    await page.goto('/results?query=not-valid-json');

    await expect(page.getByText('No matches')).toBeVisible();
  });

  test('displays the initial pagination range', async ({ page }) => {
    await page.goto(resultsUrl());

    await expect(page.locator('pubcat-paginator')).toContainText(
      `1 – ${DEFAULT_PAGE_SIZE} of ${PUBLICATION_COUNT}`,
    );
  });

  test('navigates to the next page of results', async ({ page }) => {
    await page.goto(resultsUrl());

    const requestPromise = waitForSearchRequest(page);

    await page.locator('pubcat-paginator button').nth(1).click();

    const request = await requestPromise;
    const params = request.postDataJSON();

    expect(params.offset).toBe(DEFAULT_PAGE_SIZE);
    expect(params.limit).toBe(DEFAULT_PAGE_SIZE);

    await expect(page).toHaveURL(
      new RegExp(`offset.*${DEFAULT_PAGE_SIZE}|%22offset%22%3A${DEFAULT_PAGE_SIZE}`),
    );
  });

  test('navigates to the previous page of results', async ({ page }) => {
    const query = {
      ...SEARCH_QUERY,
      offset: DEFAULT_PAGE_SIZE,
      limit: DEFAULT_PAGE_SIZE,
    };

    await page.goto(resultsUrl(query));

    const requestPromise = waitForSearchRequest(page);

    await page.locator('pubcat-paginator button').first().click();

    const request = await requestPromise;
    const params = request.postDataJSON();

    expect(params.offset).toBe(0);
    expect(params.limit).toBe(DEFAULT_PAGE_SIZE);
  });

  test('changes the page size', async ({ page }) => {
    await page.goto(resultsUrl());

    const paginator = page.locator('pubcat-paginator');
    const pageSizeSelect = paginator.locator('mat-select');

    // Ensure the dropdown is initially closed.
    await expect(page.locator('.mat-mdc-select-panel')).not.toBeVisible();

    const currentPageSize = Number(
      await pageSizeSelect.locator('.mat-mdc-select-value').innerText(),
    );

    // Open dropdown and retrieve available options.
    await pageSizeSelect.click();

    const pageSizeOptions = await getPageSizeOptions(page);
    const changedPageSize = pageSizeOptions.find((size) => size !== currentPageSize);

    expect(changedPageSize).toBeDefined();

    // Select a different page size.
    await page.getByRole('option', { name: String(changedPageSize), exact: true }).click();

    // Verify the paginator reflects the new page size.
    const expectedLastItem = Math.min(changedPageSize!, PUBLICATION_COUNT);

    await expect(paginator).toContainText(`1 – ${expectedLastItem} of ${PUBLICATION_COUNT}`);
  });

  test('preserves the search criteria when navigating between pages', async ({ page }) => {
    await page.goto(resultsUrl());

    const requestPromise = waitForSearchRequest(page);

    await page.locator('pubcat-paginator button').nth(1).click();

    const request = await requestPromise;
    const params = request.postDataJSON();

    expect(params.filter).toEqual(SEARCH_QUERY.filter);
    expect(params.offset).toBe(DEFAULT_PAGE_SIZE);
  });

  test('returns to the search page when Back is clicked on the first page', async ({ page }) => {
    await page.goto(resultsUrl());

    await page.locator('pubcat-search-results button').first().click();

    await expect(page).toHaveURL(/\/search$/);
  });

  test('returns to the previous results page when Back is clicked on a subsequent page', async ({
    page,
  }) => {
    const query = {
      ...SEARCH_QUERY,
      offset: DEFAULT_PAGE_SIZE,
      limit: DEFAULT_PAGE_SIZE,
    };

    await page.goto(resultsUrl(query));

    const requestPromise = waitForSearchRequest(page);

    await page.locator('pubcat-search-results button').first().click();

    const request = await requestPromise;
    const params = request.postDataJSON();

    expect(params.offset).toBe(0);
    expect(params.limit).toBe(DEFAULT_PAGE_SIZE);
  });

  test('displays This page is empty when a subsequent page has no results', async ({ page }) => {
    const query = {
      ...SEARCH_QUERY,
      offset: DEFAULT_PAGE_SIZE,
      limit: DEFAULT_PAGE_SIZE,
    };

    // There are 10 total results, so the page starting at offset 10 is empty.
    await page.unroute('**/publications/search');
    await mockSearchApi(page, DEFAULT_PAGE_SIZE);

    await page.goto(resultsUrl(query));

    await expect(page.getByText('This page is empty')).toBeVisible();
  });

  test('displays the publications returned by the API', async ({ page }) => {
    await page.goto(resultsUrl());

    const table = page.locator('pubcat-publications-table-view');

    await expect(table).toContainText('Copper exploration assessment 1');
    await expect(table).toContainText('Author 1');
    await expect(table).toContainText('AR-2024-1');
  });
});

test.describe('Publication sorting', () => {
  test('sorts publications by title in ascending order', async ({ page }) => {
    await loadResultsPage(page);

    const titleHeader = page.getByRole('columnheader', {
      name: /Title/i,
    });

    const requestPromise = waitForSearchRequest(page);

    await titleHeader.click();

    const request = await requestPromise;
    const params = request.postDataJSON();
    const sort = getSortSpecifications(params);

    expect(sort[0]).toEqual({
      field: 'title',
      direction: 'asc',
    });

    // Verify that the displayed results match the expected sorted order.
    const expectedTitles = publications.map((publication) => publication.title).sort();

    await expect
      .poll(() => getColumnValues(page, 'title'))
      .toEqual(expectedTitles.slice(0, DEFAULT_PAGE_SIZE));
  });

  test('sorts publications by publication year in descending order', async ({ page }) => {
    await loadResultsPage(page);

    const yearHeader = page.getByRole('columnheader', {
      name: /Year/i,
    });

    const requestPromise = waitForSearchRequest(page);

    // The Year column has start="desc", so its first click requests
    // descending order.
    await yearHeader.click();

    const request = await requestPromise;
    const params = request.postDataJSON();
    const sort = getSortSpecifications(params);

    expect(sort[0]).toEqual({
      field: 'publication_year',
      direction: 'desc',
    });

    const expectedYears = publications
      .map((publication) => Number(publication.publication_year))
      .sort((a, b) => b - a)
      .slice(0, DEFAULT_PAGE_SIZE)
      .map(String);

    await expect.poll(() => getColumnValues(page, 'publication_year')).toEqual(expectedYears);
  });

  test('maintains title ordering across paginated results', async ({ page }) => {
    await loadResultsPage(page);

    const titleHeader = page.getByRole('columnheader', {
      name: /Title/i,
    });

    // First, request title ascending.
    const sortRequestPromise = waitForSearchRequest(page);

    await titleHeader.click();

    const sortRequest = await sortRequestPromise;
    const sortParams = sortRequest.postDataJSON();
    const sort = getSortSpecifications(sortParams);

    expect(sort[0]).toEqual({
      field: 'title',
      direction: 'asc',
    });

    const expectedTitles = publications
      .map((publication) => publication.title)
      .sort((a, b) => a.localeCompare(b));

    await expect
      .poll(() => getColumnValues(page, 'title'))
      .toEqual(expectedTitles.slice(0, DEFAULT_PAGE_SIZE));

    // Now request the next page using the same sort.
    const nextPageRequestPromise = waitForSearchRequest(page);

    await page.locator('pubcat-paginator button').nth(1).click();

    const nextPageRequest = await nextPageRequestPromise;
    const nextPageParams = nextPageRequest.postDataJSON();
    const nextPageSort = getSortSpecifications(nextPageParams);

    expect(nextPageParams.offset).toBe(DEFAULT_PAGE_SIZE);

    expect(nextPageSort[0]).toEqual({
      field: 'title',
      direction: 'asc',
    });

    await expect
      .poll(() => getColumnValues(page, 'title'))
      .toEqual(expectedTitles.slice(DEFAULT_PAGE_SIZE, DEFAULT_PAGE_SIZE * 2));

    // Verify ordering across the page boundary.
    const firstPageTitles = expectedTitles.slice(0, DEFAULT_PAGE_SIZE);
    const secondPageTitles = expectedTitles.slice(DEFAULT_PAGE_SIZE, DEFAULT_PAGE_SIZE * 2);

    expect(firstPageTitles.at(-1)!.localeCompare(secondPageTitles[0])).toBeLessThanOrEqual(0);
  });
});
