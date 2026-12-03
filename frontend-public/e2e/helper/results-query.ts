export function getResultsQueryFromUrl(url: string): Record<string, unknown> {
  const parsedUrl = new URL(url);

  const queryString = parsedUrl.searchParams.get('query');

  if (!queryString) {
    throw new Error('Results URL does not contain a query parameter');
  }

  try {
    return JSON.parse(queryString) as Record<string, unknown>;
  } catch {
    throw new Error(`Results query is not valid JSON: ${queryString}`);
  }
}
