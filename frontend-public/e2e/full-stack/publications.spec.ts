import { expect, test, type Page } from '@playwright/test';

const SEARCH_API_PATH = '/api/publications/search';
const PAGE_SIZE = 10;

type Publication = {
  publication_guid?: string;
  title?: string;
  publication_year?: string;
};

type SearchResponse<T> = {
  items: T[];
  offset: number;
  limit: number;
  total: number;
};

async function discoverPublications(
  page: Page,
  limit = PAGE_SIZE,
): Promise<SearchResponse<Publication>> {
  // Navigate first so that we can derive the environment's API origin.
  if (!page.url() || page.url() === 'about:blank') {
    await page.goto('/');
  }

  const origin = new URL(page.url()).origin;

  const response = await page.request.post(`${origin}${SEARCH_API_PATH}`, {
    data: {
      offset: 0,
      limit,
    },
  });

  expect(response.ok(), `Publication discovery request failed: ${response.status()}`).toBeTruthy();

  const result = (await response.json()) as SearchResponse<Publication>;

  expect(result).toHaveProperty('items');
  expect(result).toHaveProperty('offset');
  expect(result).toHaveProperty('limit');
  expect(result).toHaveProperty('total');
  expect(Array.isArray(result.items)).toBe(true);

  return result;
}

function getResultsQueryFromUrl(url: string): {
  filter?: {
    field?: string;
    operator?: string;
    value?: unknown;
    and?: Array<{
      field: string;
      operator: string;
      value: unknown;
    }>;
  };
} {
  const queryString = new URL(url).searchParams.get('query');

  if (!queryString) {
    throw new Error('Results URL does not contain a query parameter');
  }

  return JSON.parse(queryString);
}

async function submitQuickSearch(page: Page, searchTerm: string): Promise<void> {
  await page.goto('/');

  await page.getByLabel('Search text').fill(searchTerm);

  await Promise.all([
    page.waitForURL(/\/results(?:\?|$)/),
    page.locator('.quick-search').getByRole('button', { name: 'Search' }).click(),
  ]);
}

test.describe('Full-stack publication workflows', () => {
  test('searches for and opens a publication', async ({ page }) => {
    // Discover a real publication from the environment.
    const discovery = await discoverPublications(page);

    expect(discovery.total).toBeGreaterThan(0);
    expect(discovery.items.length).toBeGreaterThan(0);

    const candidate = discovery.items.find(
      (publication) => publication.publication_guid && publication.title?.trim(),
    );

    expect(candidate).toBeDefined();

    const title = candidate!.title!.trim();
    const guid = candidate!.publication_guid!;

    // Search for the complete title using the actual search form.
    await submitQuickSearch(page, title);

    // Verify that the UI constructed the expected search query.
    const query = getResultsQueryFromUrl(page.url());

    expect(query.filter).toEqual({
      field: 'any',
      operator: 'contains',
      value: title,
    });

    // Find the discovered publication in the actual search results.
    const matchingRow = page
      .locator('pubcat-publications-table-view tr[mat-row]')
      .filter({ hasText: title });

    await expect(matchingRow).toBeVisible();

    // Open its summary page.
    await matchingRow.click();

    await expect(page).toHaveURL(new RegExp(`/publications/${guid}$`));

    await expect(page.getByRole('heading', { name: 'Publication Summary' })).toBeVisible();

    // Confirm that the summary displays the publication we selected.
    const publicationCard = page.locator('pubcat-publication-card');

    await expect(publicationCard).toBeVisible();
    await expect(publicationCard).toContainText(title);
  });

  test('filters publications by a discovered publication year', async ({ page }) => {
    // Find a real publication with a populated year.
    const discovery = await discoverPublications(page, 50);

    const candidate = discovery.items.find((publication) => publication.publication_year?.trim());

    test.skip(!candidate, 'No publication with a populated year was found');

    const year = candidate!.publication_year!.trim();

    // Perform the search using the actual advanced search form.
    await page.goto('/');

    await page.getByLabel('Publication year').fill(year);

    await Promise.all([
      page.waitForURL(/\/results(?:\?|$)/),
      page.locator('.advanced-search').getByRole('button', { name: 'Search' }).click(),
    ]);

    // Verify that the expected filter was submitted.
    const query = getResultsQueryFromUrl(page.url());

    expect(query.filter).toEqual({
      and: [
        {
          field: 'publication_year',
          operator: 'contains',
          value: year,
        },
      ],
    });

    // Verify the actual values displayed in the results table.
    const table = page.locator('pubcat-publications-table-view');
    await expect(table).toBeVisible();

    const yearCells = table.locator('td.mat-column-publication_year');

    await expect(yearCells.first()).toBeVisible();

    const displayedYears = await yearCells.allTextContents();

    expect(displayedYears.length).toBeGreaterThan(0);

    for (const displayedYear of displayedYears) {
      expect(displayedYear.trim()).toContain(year);
    }
  });

  test('shows an error for a nonexistent publication GUID', async ({ page }) => {
    // A fixed UUID sentinel that should not correspond to a real record.
    const nonexistentGuid = '00000000-0000-0000-0000-000000000000';

    await page.goto(`/publications/${nonexistentGuid}`);

    await expect(page.getByText('Unable to load publication.')).toBeVisible();
  });
});
