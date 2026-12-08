/*
The tests in this file work against the live backend, and are designed to be
somewhat general and independent of the data (which could differ between
dev, test, and prod, for example).

This file intentionally has only a few tests because testing the live data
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

// Wait for the initial search to finish before interacting with the table.
async function loadResultsPage(page: Page) {
  const initialSearchPromise = waitForSearchResponse(page);

  await page.goto(resultsUrl());

  const response = await initialSearchPromise;
  expect(response.ok()).toBeTruthy();
}

// Wait specifically for the sort request we're expecting.
// This prevents accidentally capturing an unrelated search request.
function waitForSortResponse(page: Page, expected: SortSpecification) {
  return page.waitForResponse((response) => {
    if (
      !response.url().includes('/publications/search') ||
      response.request().method() !== 'POST'
    ) {
      return false;
    }

    const params = response.request().postDataJSON();
    const sort = getSortSpecifications(params);

    return sort.some(
      (spec) => spec.field === expected.field && spec.direction === expected.direction,
    );
  });
}

// Extract the values from a particular table column.
async function getColumnValues(page: Page, column: string): Promise<string[]> {
  return page
    .locator(`pubcat-publications-table-view td.mat-column-${column}`)
    .allTextContents()
    .then((values) => values.map((value) => value.trim()));
}

test.describe('Publication sorting', () => {
  test('sorts publications by title in ascending order', async ({ page }) => {
    await loadResultsPage(page);

    const titleHeader = page.getByRole('columnheader', {
      name: /Title/i,
    });

    const responsePromise = waitForSortResponse(page, {
      field: 'title',
      direction: 'asc',
    });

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
  });

  test('sorts publications by publication year in descending order', async ({ page }) => {
    await loadResultsPage(page);

    const yearHeader = page.getByRole('columnheader', {
      name: /Year/i,
    });

    const responsePromise = waitForSortResponse(page, {
      field: 'publication_year',
      direction: 'desc',
    });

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
    await loadResultsPage(page);

    const titleHeader = page.getByRole('columnheader', {
      name: /Title/i,
    });

    // First, request title ascending.
    const sortResponsePromise = waitForSortResponse(page, {
      field: 'title',
      direction: 'asc',
    });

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

    expect(firstPageTitles.length).toBe(PAGE_SIZE);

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

    // Verify that the two pages don't contain duplicate publications.
    // Titles are used here as the available identifier; if titles are
    // not unique, replace this with publication GUIDs.
    const allTitles = [...firstPageTitles, ...secondPageTitles];

    expect(new Set(allTitles).size).toBe(allTitles.length);
  });
});
