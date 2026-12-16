import type { Page, Route } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { Geometry } from 'geojson';
import type { Publication } from '../../src/app/types/publication';

const PUBLICATION_GUID = 'test-publication-guid';

const publication: Publication = {
  publication_guid: PUBLICATION_GUID,
  publication_key: '1001',
  title: 'Copper exploration in the Example Creek area',
  issue_identification: 'AR 2024-01',
  originator: 'Jane Smith; John Doe',
  series: {
    series_guid: 'f97d-234a-d76a-2121-22fa',
    title: 'Assessment Report',
    series_category: {
      series_category_guid: 'c988-98df-3372-b9c9',
      title: 'Assessment Report',
    },
  },
  publication_year: '2024',
  abstract:
    'This is a sample publication abstract describing copper exploration in the Example Creek area.',
  place_keyword_1: 'Example Creek',
  place_keyword_2: 'Northern British Columbia',
  theme_keyword_1: 'Copper',
  theme_keyword_2: 'Mineral exploration',
  pdf_link: 'https://example.com/publication.pdf',
  zip_link: 'https://example.com/publication.zip',
  other_link_1: 'https://example.com/project',
  other_link_2: 'https://example.com/report',
  thumbnail_link: 'https://example.com/thumbnail.jpg',
  bcgs_link: 'https://example.com/bcgs',
  geometry: null,
};

const minimalPublication: Publication = {
  publication_guid: PUBLICATION_GUID,
  title: 'Minimal publication',
};

const testGeometry: Geometry = {
  type: 'Polygon',
  coordinates: [
    [
      [-123, 54],
      [-122, 54],
      [-122, 55],
      [-123, 55],
      [-123, 54],
    ],
  ],
};

function publicationUrl(guid = PUBLICATION_GUID): string {
  return `/publications/${guid}`;
}

async function mockPublicationApi(page: Page, response: Publication = publication, status = 200) {
  await page.route('**/api/publications/*', async (route: Route) => {
    await route.fulfill({
      status,
      contentType: 'application/json',
      body: JSON.stringify(response),
    });
  });
}

async function loadPublicationPage(page: Page, response: Publication = publication): Promise<void> {
  await mockPublicationApi(page, response);
  await page.goto(publicationUrl());

  await expect(page.getByRole('heading', { name: 'Publication Summary' })).toBeVisible();
}

test.describe('Publication summary page', () => {
  test('loads publication using the route GUID', async ({ page }) => {
    let requestedUrl = '';

    await page.route('**/api/publications/*', async (route) => {
      requestedUrl = route.request().url();

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(publication),
      });
    });

    await page.goto(publicationUrl());

    // Verify that the API request includes the GUID from the frontend route.
    expect(requestedUrl).toContain(PUBLICATION_GUID);

    await expect(page.getByText(publication.title!, { exact: true })).toBeVisible();
  });

  test('displays publication summary', async ({ page }) => {
    await loadPublicationPage(page);

    await expect(page.getByText(publication.title!, { exact: true })).toBeVisible();
    await expect(page.getByText(publication.issue_identification!)).toBeVisible();
    await expect(page.getByText(publication.originator!)).toBeVisible();
    await expect(page.getByText(publication.series?.series_category?.title!)).toBeVisible();
    await expect(page.getByText(publication.publication_year!, { exact: true })).toBeVisible();
  });

  test('displays loading state while retrieving publication', async ({ page }) => {
    let releaseResponse!: () => void;

    const responsePromise = new Promise<void>((resolve) => {
      releaseResponse = resolve;
    });

    await page.route('**/api/publications/*', async (route) => {
      await responsePromise;

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(publication),
      });
    });

    await page.goto(publicationUrl(), {
      waitUntil: 'domcontentloaded',
    });

    try {
      await expect(page.getByText('Loading...')).toBeVisible();
    } finally {
      // Always release the API request, even if the loading assertion fails.
      releaseResponse();
    }

    await expect(page.getByText(publication.title!, { exact: true })).toBeVisible();
  });

  test('displays error when publication cannot be loaded', async ({ page }) => {
    await mockPublicationApi(page, publication, 404);

    await page.goto(publicationUrl());

    await expect(page.getByText('Unable to load publication.')).toBeVisible();
    await expect(page.getByText(publication.title!, { exact: true })).toHaveCount(0);
  });

  test('navigates to catalogue search when search button is clicked', async ({ page }) => {
    await loadPublicationPage(page);

    await page.getByRole('button', { name: 'Search the catalogue' }).click();

    await expect(page).toHaveURL(/\/search$/);
  });

  test('does not display back button when navigating directly to publication', async ({ page }) => {
    await loadPublicationPage(page);

    const backButton = page.locator('button').filter({
      has: page.locator('mat-icon', { hasText: 'chevron_left' }),
    });

    await expect(backButton).toHaveCount(0);
  });

  // This test needs to navigate to the summary page through the application,
  // rather than using page.goto() twice. Direct browser navigation does not
  // establish the NavigationService history used to display the back button.
  test.skip('returns to previous page when back button is clicked', async ({ page }) => {
    await mockPublicationApi(page);

    await page.goto('/search');

    // TODO: Perform a search and navigate to a publication through an actual
    // search result. Then verify that the back button is displayed and works.
    await page.goto(publicationUrl());

    const backButton = page.locator('button').filter({
      has: page.locator('mat-icon', { hasText: 'chevron_left' }),
    });

    await expect(backButton).toBeVisible();
    await backButton.click();

    await expect(page).toHaveURL(/\/search$/);
  });
});

test.describe('Publication card', () => {
  test('displays all available publication metadata', async ({ page }) => {
    await loadPublicationPage(page);

    await expect(page.getByText('Issue ID:')).toBeVisible();
    await expect(page.getByText(publication.issue_identification!)).toBeVisible();

    await expect(page.getByText('Title:')).toBeVisible();
    await expect(page.getByText(publication.title!, { exact: true })).toBeVisible();

    await expect(page.getByText('Author(s):')).toBeVisible();
    await expect(page.getByText(publication.originator!)).toBeVisible();

    await expect(page.getByText('Series Category:')).toBeVisible();
    await expect(page.getByText(publication?.series?.series_category?.title!)).toBeVisible();

    await expect(page.getByText('Publication Year:')).toBeVisible();
    await expect(page.getByText(publication.publication_year!, { exact: true })).toBeVisible();
  });

  test('omits metadata fields when values are missing', async ({ page }) => {
    await loadPublicationPage(page, minimalPublication);

    await expect(page.getByText('Title:')).toBeVisible();
    await expect(page.getByText(minimalPublication.title!)).toBeVisible();

    await expect(page.getByText('Issue ID:')).toHaveCount(0);
    await expect(page.getByText('Author(s):')).toHaveCount(0);
    await expect(page.getByText('Series Category:')).toHaveCount(0);
    await expect(page.getByText('Publication Year:')).toHaveCount(0);
  });

  test('displays place and theme keywords', async ({ page }) => {
    await loadPublicationPage(page);

    await expect(page.getByText('Place Keywords:')).toBeVisible();
    await expect(page.getByText('Theme Keywords:')).toBeVisible();

    await expect(page.getByText('Example Creek', { exact: true })).toBeVisible();
    await expect(page.getByText('Northern British Columbia', { exact: true })).toBeVisible();

    await expect(page.getByText('Copper', { exact: true })).toBeVisible();
    await expect(page.getByText('Mineral exploration', { exact: true })).toBeVisible();
  });

  test('omits empty keyword groups', async ({ page }) => {
    const publicationWithoutKeywords: Publication = {
      ...publication,
      place_keyword_1: null,
      place_keyword_2: null,
      theme_keyword_1: null,
      theme_keyword_2: null,
    };

    await loadPublicationPage(page, publicationWithoutKeywords);

    await expect(page.getByText('Place Keywords:')).toHaveCount(0);
    await expect(page.getByText('Theme Keywords:')).toHaveCount(0);
  });

  test('displays PDF and ZIP download links', async ({ page }) => {
    await loadPublicationPage(page);

    const pdfLink = page.getByRole('link', { name: 'PDF' });
    const zipLink = page.getByRole('link', { name: 'ZIP' });

    await expect(pdfLink).toHaveAttribute('href', publication.pdf_link!);
    await expect(zipLink).toHaveAttribute('href', publication.zip_link!);
    await expect(pdfLink).toHaveAttribute('target', '_blank');
    await expect(zipLink).toHaveAttribute('target', '_blank');
  });

  test('displays only the available download link', async ({ page }) => {
    const publicationWithPdfOnly: Publication = {
      ...publication,
      zip_link: null,
    };

    await loadPublicationPage(page, publicationWithPdfOnly);

    await expect(page.getByRole('link', { name: 'PDF' })).toHaveAttribute(
      'href',
      publication.pdf_link!,
    );
    await expect(page.getByRole('link', { name: 'ZIP' })).toHaveCount(0);
  });

  test('displays additional publication links', async ({ page }) => {
    await loadPublicationPage(page);

    const projectLink = page.getByRole('link', {
      name: publication.other_link_1!,
    });
    const reportLink = page.getByRole('link', {
      name: publication.other_link_2!,
    });

    await expect(projectLink).toHaveAttribute('href', publication.other_link_1!);
    await expect(reportLink).toHaveAttribute('href', publication.other_link_2!);
    await expect(projectLink).toHaveAttribute('target', '_blank');
    await expect(reportLink).toHaveAttribute('target', '_blank');
  });

  test('displays abstract and thumbnail', async ({ page }) => {
    await loadPublicationPage(page);

    await expect(page.getByText(publication.abstract!)).toBeVisible();

    const thumbnail = page.getByRole('img', { name: 'Thumbnail' });

    await expect(thumbnail).toHaveAttribute('src', publication.thumbnail_link!);
  });

  test('displays abstract without thumbnail when thumbnail is unavailable', async ({ page }) => {
    const publicationWithoutThumbnail: Publication = {
      ...publication,
      thumbnail_link: null,
    };

    await loadPublicationPage(page, publicationWithoutThumbnail);

    await expect(page.getByText(publication.abstract!)).toBeVisible();
    await expect(page.getByRole('img', { name: 'Thumbnail' })).toHaveCount(0);
  });

  test('displays footprint map when geometry is available', async ({ page }) => {
    const publicationWithGeometry: Publication = {
      ...publication,
      geometry: testGeometry,
    };

    await loadPublicationPage(page, publicationWithGeometry);

    await expect(page.getByText('Footprint')).toBeVisible();
    await expect(page.locator('pubcat-basic-map')).toBeVisible();
  });

  test('does not display footprint map when geometry is unavailable', async ({ page }) => {
    await loadPublicationPage(page, minimalPublication);

    await expect(page.getByText('Footprint')).toHaveCount(0);
    await expect(page.locator('pubcat-basic-map')).toHaveCount(0);
  });
});
