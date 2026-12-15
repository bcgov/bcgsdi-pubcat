import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { search, getPublication } from "./helpers.js";

describe("GET /api/publications/:publication_guid", () => {
  it("retrieves a publication returned by public search results", async (t) => {
    const searchResponse = await search({
      limit: 1,
      sort: {
        field: "publication_guid",
        direction: "asc",
      },
    });

    assert.equal(searchResponse.status, 200);

    const publication = searchResponse.body.items[0];

    if (!publication) {
      return t.skip("database has no publicly searchable publications");
    }

    const summaryResponse = await getPublication(publication.publication_guid);

    assert.equal(summaryResponse.status, 200);
    assert.equal(
      summaryResponse.body.publication_guid,
      publication.publication_guid,
    );
  });
});
