import { z } from 'zod';
import { publication } from '../generated/prisma/client.js';
import type { FilterClause, SearchFilter } from './search.js';
import { filterOperatorSchema, filterValueSchema, sortDirectionSchema } from './search.js';

// ---------------------------------------------------------------------------
// Service layer types
// ---------------------------------------------------------------------------

export type ApiPublication = publication & {
  geometry: any;
};

// ---------------------------------------------------------------------------
// Search filter types
// ---------------------------------------------------------------------------

// Zod schema is the single source of truth; the TypeScript type is derived from it.
export const publicationFilterableFieldSchema = z.enum([
  'publication_guid',
  'publication_key',
  'title',
  'abstract',
  'publication_year',
  'author',
  'nts_map',
  'map_scale',
  'series', //means title of series
  'series_category', //means title of series_category
  'keyword',
  'issue_id',
  //special fields
  'any',
]);

export type PublicationFilterableField = z.infer<typeof publicationFilterableFieldSchema>;

export type PublicationFilterClause = FilterClause<PublicationFilterableField>;

export type PublicationFilter = SearchFilter<PublicationFilterableField>;

// ---------------------------------------------------------------------------
// Sort types
// ---------------------------------------------------------------------------

export const publicationSortFieldSchema = z.enum([
  'publication_guid',
  'publication_key',
  'title',
  'abstract',
  'publication_year',
  'author',
  'series', //means title of series
  'series_category', //means title of series_category
  'issue_id',
  'create_timestamp',
  'update_timestamp',
]);

export type PublicationSortField = z.infer<typeof publicationSortFieldSchema>;

export const publicationSortSchema = z.xor([
  //single sort expression, OR
  z.object({
    field: publicationSortFieldSchema,
    direction: sortDirectionSchema,
  }),
  //array of sort expressions
  z.array(
    z.object({
      field: publicationSortFieldSchema,
      direction: sortDirectionSchema,
    }),
  ),
]);

export type PublicationSort =
  z.infer<typeof publicationSortSchema> | z.infer<typeof publicationSortSchema>[];

// ---------------------------------------------------------------------------
// Zod schemas
// ---------------------------------------------------------------------------

export const publicationFilterClauseSchema = z.object({
  field: publicationFilterableFieldSchema,
  operator: filterOperatorSchema,
  value: z.union([filterValueSchema, z.array(filterValueSchema)]).optional(),
});

type PublicationFilterInput =
  | z.infer<typeof publicationFilterClauseSchema>
  | { and: PublicationFilterInput[] }
  | { or: PublicationFilterInput[] };

export const publicationFilterSchema: z.ZodType<PublicationFilterInput> = z.lazy(() =>
  z.union([
    publicationFilterClauseSchema,
    z.object({ and: z.array(publicationFilterSchema) }),
    z.object({ or: z.array(publicationFilterSchema) }),
  ]),
);

export const publicationSearchBodySchema = z.object({
  filter: z.union([publicationFilterSchema, z.array(publicationFilterClauseSchema)]).optional(),
  sort: publicationSortSchema.optional(),
  offset: z.number().int().nonnegative().optional(),
  limit: z.number().int().positive().optional(),
});

export const publicationSearchDownloadBodySchema = z.object({
  filter: z.union([publicationFilterSchema, z.array(publicationFilterClauseSchema)]).optional(),
  sort: publicationSortSchema.optional(),
});
