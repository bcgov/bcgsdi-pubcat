/*
The tests in this file work against the live backend, and are designed to be 
somewhat general and independent of the data (which could differ between 
dev, test, and prod, for example).

This file intentionally has only a few tests because testing the live backend 
does take more time, and because it's harder to make useful, general tests when
the live data is unknown.  

The focus of these tests is sorting of results in "table view" mode.
*/

import { expect, Page, test } from '@playwright/test';

const PAGE_SIZE = 10;

// An empty query means all publications, rather than relying on a
// particular search term being present in every environment.
const SEARCH_QUERY = {};

function resultsUrl(query = SEARCH_QUERY) {
  return `/results?view=table&query=${encodeURIComponent(JSON.stringify(query))}`;
}

function waitForSearchResponse(page: Page) {
  return page.waitForResponse(
    (response) =>
      response.url().includes('/publications/search') && response.request().method() === 'POST',
  );
}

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

// Extract the values from a particular table column.
async function getColumnValues(page: Page, column: string): Promise<string[]> {
  return page
    .locator(`pubcat-publications-table-view td.mat-column-${column}`)
    .allTextContents()
    .then((values) => values.map((value) => value.trim()));
}

// Check that text values are in ascending or descending order.
// This uses JavaScript's locale-aware comparison. See the note below
// about matching the database collation.
function isSorted(values: string[], direction: 'asc' | 'desc'): boolean {
  return values.every((value, index) => {
    if (index === 0) {
      return true;
    }

    const previous = values[index - 1];
<<<<<<< Updated upstream
    const comparison = previous.localeCompare(value);
=======
>>>>>>> Stashed changes

    return direction === 'asc' ? previous <= value : previous >= value;
  });
}

test.describe('Publication sorting', () => {
  test('sorts publications by title in ascending order', async ({ page }) => {
    await page.goto(resultsUrl());

    const titleHeader = page.getByRole('columnheader', {
      name: /Title/i,
    });

    const responsePromise = waitForSearchResponse(page);

    await titleHeader.click();

    const response = await responsePromise;
    expect(response.ok()).toBeTruthy();

    const params = response.request().postDataJSON();
    const sort = getSortSpecifications(params);

    expect(sort[0]).toEqual({
      field: 'title',
      direction: 'asc',
    });

    const titles = await getColumnValues(page, 'title');

    expect(titles.length).toBeGreaterThan(0);

    console.log('Titles returned:', titles);

    expect(isSorted(titles, 'asc')).toBe(true);
  });

  test('sorts publications by publication year in descending order', async ({ page }) => {
    await page.goto(resultsUrl());

    const yearHeader = page.getByRole('columnheader', {
      name: /Year/i,
    });

    const responsePromise = waitForSearchResponse(page);

    // The Year column has start="desc", so its first click requests
    // descending order.
    await yearHeader.click();

    const response = await responsePromise;
    expect(response.ok()).toBeTruthy();

    const params = response.request().postDataJSON();
    const sort = getSortSpecifications(params);

    expect(sort[0]).toEqual({
      field: 'publication_year',
      direction: 'desc',
    });

    const years = await getColumnValues(page, 'publication_year');

    expect(years.length).toBeGreaterThan(0);

    const numericYears = years.map(Number);

    expect(numericYears.every(Number.isFinite)).toBe(true);
    expect(
      numericYears.every((year, index) => index === 0 || numericYears[index - 1] >= year),
    ).toBe(true);
  });

  test('maintains title ordering across paginated results', async ({ page }) => {
    await page.goto(resultsUrl());

    const titleHeader = page.getByRole('columnheader', {
      name: /Title/i,
    });

    // First, request title ascending.
    const sortResponsePromise = waitForSearchResponse(page);

    await titleHeader.click();

    const sortResponse = await sortResponsePromise;
    expect(sortResponse.ok()).toBeTruthy();

    const sortParams = sortResponse.request().postDataJSON();
    const sort = getSortSpecifications(sortParams);

    expect(sort[0]).toEqual({
      field: 'title',
      direction: 'asc',
    });

    const firstPageTitles = await getColumnValues(page, 'title');

    console.log('First page titles:', firstPageTitles);

    expect(firstPageTitles.length).toBe(PAGE_SIZE);
    expect(isSorted(firstPageTitles, 'asc')).toBe(true);

    // Now request the next page using the same sort.
    const nextPageButton = page.locator('pubcat-paginator button').nth(1);

    const nextPageResponsePromise = waitForSearchResponse(page);

    await nextPageButton.click();

    const nextPageResponse = await nextPageResponsePromise;
    expect(nextPageResponse.ok()).toBeTruthy();

    const nextPageParams = nextPageResponse.request().postDataJSON();
    const nextPageSort = getSortSpecifications(nextPageParams);

    expect(nextPageParams.offset).toBe(PAGE_SIZE);
    expect(nextPageSort[0]).toEqual({
      field: 'title',
      direction: 'asc',
    });

    const secondPageTitles = await getColumnValues(page, 'title');

    expect(secondPageTitles.length).toBeGreaterThan(0);
    expect(isSorted(secondPageTitles, 'asc')).toBe(true);

    // The last title on page one must not come after the first
    // title on page two.
    const lastTitleOnFirstPage = firstPageTitles[firstPageTitles.length - 1];

    const firstTitleOnSecondPage = secondPageTitles[0];

    expect(
      lastTitleOnFirstPage.localeCompare(firstTitleOnSecondPage, undefined, {
        sensitivity: 'base',
      }),
    ).toBeLessThanOrEqual(0);
  });
});
